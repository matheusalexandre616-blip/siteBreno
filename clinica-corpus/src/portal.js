// ============================================================================
// CORPUS CONNECT · API e banco do sistema de gestão da Clínica Corpus
//
// Arquitetura: o Worker do site (src/worker.js) encaminha /clinica/api/portal/* para um único
// Durable Object (PortalDB) com SQLite próprio. Toda regra de acesso é aplicada AQUI, no servidor:
// a interface nunca é a barreira de segurança.
//
// Papéis: paciente, profissional, admin (ver portal-schema.js). Negado por padrão.
//  - Paciente: só a própria conta (o id vem da sessão, nunca da URL).
//  - Profissional: só a própria agenda e pacientes com vínculo (atendimento registrado), agendamento
//    com ele ou compartilhamento formal. Só lê os próprios registros clínicos (+ os compartilhados).
//  - Admin: cadastros, contas, agenda, indicadores, auditoria. NÃO lê conteúdo clínico nem saúde.
// Segurança: senha PBKDF2-SHA256 600k; sessão em cookie __Host- HttpOnly Secure SameSite=Strict com
// expiração por inatividade; anti-CSRF (cabeçalho X-Corpus + Origin); limite de tentativas; SQL só com
// parâmetros; nenhum dado pessoal em URL ou log; auditoria de cada operação sensível.
// ============================================================================

import { DurableObject } from "cloudflare:workers";
import { PROFISSIONAIS, SERVICOS } from "../../public/clinica/js/clinica.js";
import { candidatos, instante } from "../../public/clinica/js/slots.js";
import { MODELOS, CATEGORIAS_DOC } from "../../public/clinica/portal/modelos.js";
import { SCHEMA, ROLES, PERMISSOES_PROF, PERMISSOES_PADRAO } from "./portal-schema.js";
import { hashSenha } from "./portal-cripto.js";
import { ADMIN_SETUP } from "./portal-seed.js";
import { PROVISORIO } from "./portal-provisorio.js";
import { emailAtivo, enviarEmail } from "./portal-email.js";
import { analisarFotoDiario, fotoIaAdmin } from "./foto-ia.js";
import { nutriIaApi, nutriIaAdmin } from "./nutri-ia.js";
import { painelNutriApi } from "./painel-nutri.js";
import { SCHEMA_CUIDADO, lembretesCuidadoApi, proximoCuidado, lembretesCuidado } from "./lembretes-cuidado.js";
import { SCHEMA_TELE, teleconsultaApi, telePub } from "./teleconsulta.js";
import { SCHEMA_EMISSAO, validarCodigo, assinaturaApi } from "./documento-emitido.js";
import { SCHEMA_EXAMES, examesApi, laudoDoProfissional, proximoLembreteExames, lembretesExames } from "./exames-fluxo.js";
import { nutriProfissional, nutriPaciente, fotoDiario, salvarFotoDiario, icalAgenda } from "./portal-nutri.js";
import { migrarAgenda, conflito, livres, duracao, nomeServico, criarConsulta, mudarSituacao, historico, processarFila, canaisPadrao,
  icsConsulta, linkGoogle, assinaturaConvite, ABERTAS, SITUACOES } from "./agenda-motor.js";
import { agendaApi } from "./agenda-api.js";
import { instrumentosApi } from "./instrumentos.js";
import { migrarPacienteApp, appPaciente, appProfissional, fotoChat, salvarFotoChat, chatParaExportar } from "./paciente-app.js";
import { validarPreConsulta, abrirPreConsulta, gravarPreConsulta, preConsultaPub, preConsultaFeita } from "./pre-consulta.js";
import { canais, rotinas, proximaRotina, integracoesApi, webhookWhatsApp, googleRetornoOAuth } from "./integracoes.js";

export const TERMO_VERSAO = "2026-12-03";
const COOKIE = "__Host-corpus_s"; // cookie antigo (uma sessão para todos os portais), aceito até expirar
// uma sessão por portal: entrar como paciente numa aba não derruba a sessão do profissional em outra
const COOKIES = { patient: "__Host-corpus_p", professional: "__Host-corpus_e", admin: "__Host-corpus_a" };
const PORTAL_PAPEL = { paciente: "patient", profissional: "professional", admin: "admin" };
// o portal informa qual sessão usar (cabeçalho). Sem ele, a rota indica a preferida e qualquer outra vale
// (assim uma tentativa de outro perfil continua sendo negada e auditada)
const papelDaRequisicao = (request, rota = "") => PORTAL_PAPEL[request.headers.get("x-corpus-portal")] || null;
const papelDaRota = rota => rota.startsWith("/paciente/") ? "patient" : rota.startsWith("/prof/") ? "professional" : rota.startsWith("/admin/") ? "admin" : null;
const cookieSessao = (papel, tok, max) => `${COOKIES[papel] || COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${max}`;
const IDLE = { patient: 60 * 60e3, professional: 30 * 60e3, admin: 30 * 60e3 };
const ABS_MS = 12 * 60 * 60e3;
const CHUNK = 1024 * 1024;
const DOC_MAX = 8 * 1024 * 1024;
const FOTO_MAX = 400 * 1024;
const DOC_TIPOS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const FOTOS = ["img/breno", "img/valeria", "img/roberta", "img/viviane"];

// ---------------------------------------------------------------- utilidades
const enc = new TextEncoder();
const b64 = buf => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64url = buf => b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const uid = () => crypto.randomUUID();
const agora = () => new Date().toISOString();
const hojeBR = (desloc = 0) => new Date(Date.now() - 3 * 3600e3 + desloc * 864e5).toISOString().slice(0, 10);
const sha = async s => b64url(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
const hex = async buf => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2, "0")).join("");
const novoToken = () => b64url(rand(32));
const dBR = d => d.split("-").reverse().join("/");

const iguais = (a, b) => {
  if (a.length !== b.length) return false;
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(a, b);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0;
};
const DUMMY = "pbkdf2c6$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
async function confereSenha(senha, guardado) {
  const alvo = guardado || DUMMY;
  const calc = await hashSenha(String(senha || "").slice(0, 200), unb64(alvo.split("$")[1]));
  return Boolean(guardado) && iguais(enc.encode(calc), enc.encode(alvo));
}

const HDR = {
  "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
  "x-content-type-options": "nosniff", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer"
};
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { ...HDR, ...extra } });
const MSG = {
  nao_autenticado: "Sua sessão terminou. Entre novamente.",
  proibido: "Acesso negado.",
  login_invalido: "E-mail ou senha incorretos.",
  bloqueado: "Muitas tentativas. Aguarde 15 minutos e tente de novo.",
  limite: "Muitas tentativas a partir desta conexão. Aguarde alguns minutos.",
  senha_fraca: "A senha precisa ter pelo menos 8 caracteres, com letras e números.",
  email_usado: "Este e-mail já tem cadastro. Use \"Entrar\" ou \"Esqueci minha senha\".",
  consentimento: "É preciso aceitar o Termo de Privacidade e os Termos de Uso.",
  dados_invalidos: "Confira os dados informados.",
  token_invalido: "Link inválido, já usado ou expirado. Peça um novo.",
  nao_encontrado: "Não encontrado.",
  conta_pendente: "Seu cadastro ainda não foi liberado. Confirme o e-mail ou aguarde a aprovação da clínica.",
  conta_suspensa: "Esta conta está suspensa. Fale com a clínica.",
  conflito: "Este horário acabou de ser ocupado. Escolha outro.",
  finalizado: "Atendimento finalizado não pode ser alterado. Registre um adendo.",
  sem_permissao: "Sua conta não tem permissão para esta ação. Fale com a administração."
};
class Erro extends Error { constructor(codigo, status = 400, msg) { super(msg || MSG[codigo] || "Não foi possível concluir."); this.codigo = codigo; this.status = status; } }
const falha = (codigo, status, msg) => { throw new Erro(codigo, status, msg); };

// validações
const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
const telOk = t => /^\d{10,13}$/.test(t);
const dataOk = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + "T12:00:00Z"));
const horaOk = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const senhaOk = (s, min = 8) => typeof s === "string" && s.length >= min && s.length <= 128 && /[A-Za-zÀ-ÿ]/.test(s) && /\d/.test(s);
function cpfOk(c) {
  c = String(c || "").replace(/\D/g, ""); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +c[9] && dv(10) === +c[10];
}
const idadeEm = n => { const d = new Date(n + "T12:00:00Z"), h = new Date(hojeBR() + "T12:00:00Z"); let a = h.getUTCFullYear() - d.getUTCFullYear(); if (h.getUTCMonth() < d.getUTCMonth() || (h.getUTCMonth() === d.getUTCMonth() && h.getUTCDate() < d.getUTCDate())) a--; return a; };
const num = (v, min, max) => { if (v === "" || v == null) return null; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : NaN; };
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const semAcento = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// ---------------------------------------------------------------- Worker → DO
const stub = env => env.PORTAL.get(env.PORTAL.idFromName("clinica-corpus"));
export const portalFetch = (request, env) => stub(env).fetch(request);
export const portalStub = stub;

// ============================================================================
export class PortalDB extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.sql = ctx.storage.sql;
    try { this.sql.exec("PRAGMA foreign_keys = ON"); } catch {}
    for (const st of SCHEMA.split(";").map(s => s.trim()).filter(Boolean)) this.sql.exec(st);
    for (const st of SCHEMA_EXAMES.split(";").map(s => s.trim()).filter(Boolean)) this.sql.exec(st);
    for (const st of SCHEMA_EMISSAO.split(";").map(s => s.trim()).filter(Boolean)) this.sql.exec(st);
    for (const st of [SCHEMA_CUIDADO, SCHEMA_TELE].flatMap(x => x.split(";")).map(s => s.trim()).filter(Boolean)) this.sql.exec(st);
    for (const [role, r] of Object.entries(ROLES))
      this.sql.exec("INSERT OR REPLACE INTO access_roles VALUES(?,?,?)", role, r.description, JSON.stringify(r.permissions));
    // Perfis iniciais dos profissionais (sem senha: o acesso nasce de um convite da administração)
    for (const p of PROFISSIONAIS) {
      const id = "prof-" + p.id;
      if (this.um("SELECT 1 FROM users WHERE id=?", id)) continue;
      this.sql.exec("INSERT INTO users(id,role,email,password_hash,status,created_at) VALUES(?,?,NULL,NULL,'invited',?)", id, "professional", agora());
      this.sql.exec("INSERT INTO professional_profiles(user_id,slug,full_name,specialty,discipline,registry,photo,areas,permissions) VALUES(?,?,?,?,?,?,?,?,?)",
        id, p.id, p.nome, p.titulo, /psican/i.test(p.titulo) ? "psicanalise" : "nutricao", p.registro || null, p.foto, JSON.stringify(p.areas || []), JSON.stringify(PERMISSOES_PADRAO));
    }
    // Migração: usuário de login (profissionais) e troca de senha obrigatória
    const cols = this.q("PRAGMA table_info(users)").map(c => c.name);
    if (!cols.includes("username")) this.sql.exec("ALTER TABLE users ADD COLUMN username TEXT");
    if (!cols.includes("must_change")) this.sql.exec("ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0");
    this.sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username)");
    for (const r of this.q("SELECT user_id, slug FROM professional_profiles")) this.sql.exec("UPDATE users SET username=? WHERE id=? AND username IS NULL", r.slug, r.user_id);
    // Migração: categoria dos documentos (Exames, Avaliações, Documentos, Orientações, Arquivos da clínica)
    if (!this.q("PRAGMA table_info(documents)").some(c => c.name === "category")) this.sql.exec("ALTER TABLE documents ADD COLUMN category TEXT NOT NULL DEFAULT 'documentos'");
    // Migração: diário com alimentos calculados (itens) e passos do dia
    const colsDiario = this.q("PRAGMA table_info(food_diary)").map(c => c.name);
    if (!colsDiario.includes("items")) this.sql.exec("ALTER TABLE food_diary ADD COLUMN items TEXT");
    if (!colsDiario.includes("steps")) this.sql.exec("ALTER TABLE food_diary ADD COLUMN steps INTEGER");
    if (!colsDiario.includes("review")) this.sql.exec("ALTER TABLE food_diary ADD COLUMN review TEXT"); // conferência do profissional (gramas ajustados)
    if (!colsDiario.includes("adherence")) this.sql.exec("ALTER TABLE food_diary ADD COLUMN adherence TEXT");
    // Senha provisória pedida pela clínica: aplicada uma vez, só a quem não tem senha, com troca obrigatória
    if (PROVISORIO && !this.um("SELECT 1 FROM settings WHERE key=?", "provisorio_" + PROVISORIO.versao)) {
      for (const [slug, hash] of Object.entries(PROVISORIO.hashes)) {
        const u = this.um("SELECT u.id FROM users u JOIN professional_profiles p ON p.user_id=u.id WHERE p.slug=? AND u.password_hash IS NULL AND u.status='invited'", slug);
        if (u) this.sql.exec("UPDATE users SET password_hash=?, status='active', must_change=1 WHERE id=?", hash, u.id);
      }
      this.sql.exec("INSERT INTO settings VALUES(?, 'true')", "provisorio_" + PROVISORIO.versao);
    }
    // Pedido da clínica (2026-12-03): cadastros pelo site não esperam aprovação; libera os que estavam pendentes, uma vez
    if (!this.um("SELECT 1 FROM settings WHERE key='autoaprovacao_v1'")) {
      if (!this.cfg("aprovacao_manual", false)) this.sql.exec("UPDATE users SET status='active' WHERE role='patient' AND status='pending_approval' AND password_hash IS NOT NULL");
      this.sql.exec("INSERT INTO settings VALUES('autoaprovacao_v1', 'true')");
    }
    // Corpus Intelligence: agenda com 9 situações, serviços, horário de atendimento, bloqueios, histórico e fila
    migrarAgenda(this, ctx);
    // App do paciente: chat com status de leitura, lista de compras, refeição do plano no diário, pré-consulta ampliada
    migrarPacienteApp(this);
  }

  // --------------------------------------------------------------- fila de tarefas (alarme do Durable Object)
  async garantirAlarme() {
    const tarefa = this.um("SELECT MIN(run_at) t FROM jobs WHERE status='pendente'")?.t, rotina = proximaRotina(this, this.env);
    const lembrete = proximoLembreteExames(this), cuidado = proximoCuidado(this);
    const prox = Math.min(tarefa || Infinity, rotina ?? Infinity, lembrete ?? Infinity, cuidado ?? Infinity);
    if (!Number.isFinite(prox)) return;
    const atual = await this.ctx.storage.getAlarm();
    if (!atual || atual > prox) await this.ctx.storage.setAlarm(Math.max(prox, Date.now() + 500));
  }
  async alarm() {
    try { await processarFila(this, canais(this.env)); }
    catch (e) { console.error("fila_erro", e?.name, String(e?.message || "").slice(0, 120)); }
    try { await rotinas(this, this.env); }
    catch (e) { console.error("rotina_erro", e?.name, String(e?.message || "").slice(0, 120)); }
    try { lembretesExames(this); }
    catch (e) { console.error("lembrete_exames_erro", e?.name, String(e?.message || "").slice(0, 120)); }
    try { lembretesCuidado(this); }
    catch (e) { console.error("lembrete_cuidado_erro", e?.name, String(e?.message || "").slice(0, 120)); }
    await this.garantirAlarme();
  }

  // --------------------------------------------------------------- base
  q(sql, ...a) { return this.sql.exec(sql, ...a).toArray(); }
  um(sql, ...a) { return this.q(sql, ...a)[0] || null; }
  run(sql, ...a) { this.sql.exec(sql, ...a); }
  cfg(k, padrao) { const r = this.um("SELECT value FROM settings WHERE key=?", k); return r ? JSON.parse(r.value) : padrao; }
  audit(ator, acao, { tipo = null, id = null, paciente = null, resultado = "ok" } = {}) {
    this.run("INSERT INTO audit_logs(at,actor_id,actor_role,action,resource_type,resource_id,patient_id,outcome,ip_hash) VALUES(?,?,?,?,?,?,?,?,?)",
      agora(), ator?.id || null, ator?.role || null, acao, tipo, id, paciente, resultado, this._ip || null);
  }
  notificar(userId, titulo, corpo, secao) {
    if (userId) this.run("INSERT INTO notifications VALUES(?,?,?,?,?,NULL,?)", uid(), userId, titulo, corpo || null, secao || null, agora());
  }
  estourou(chave, max, janelaMs) {
    const now = Date.now(), r = this.um("SELECT n, window FROM rate_limits WHERE key=?", chave);
    if (!r || now - r.window > janelaMs) { this.run("INSERT OR REPLACE INTO rate_limits VALUES(?,?,?)", chave, 1, now); return false; }
    this.run("UPDATE rate_limits SET n=n+1 WHERE key=?", chave);
    return r.n + 1 > max;
  }
  limite(chave, max, janelaMs) { if (this.estourou(chave, max, janelaMs)) falha("limite", 429); }
  prof(userId) {
    const p = this.um("SELECT p.*, u.status, u.email FROM professional_profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=?", userId);
    if (!p) return null;
    const base = PROFISSIONAIS.find(x => x.id === p.slug);
    return { id: p.user_id, slug: p.slug, nome: p.full_name, especialidade: p.specialty, disciplina: p.discipline, registro: p.registry || "",
      foto: p.photo, areas: JSON.parse(p.areas || "[]"), permissoes: JSON.parse(p.permissions || "[]"), status: p.status,
      email: p.email || "", servicos: base?.servicos || (p.discipline === "psicanalise" ? ["psicanalise"] : ["consulta", "retorno"]), agendaOnline: Boolean(base) };
  }
  profPorSlug(slug) { const r = this.um("SELECT user_id FROM professional_profiles WHERE slug=?", String(slug || "")); return r ? this.prof(r.user_id) : null; }
  pode(u, perm) { if (!this.prof(u.id)?.permissoes.includes(perm)) { this.audit(u, "permissao_negada", { tipo: "permissao", id: perm, resultado: "negado" }); falha("sem_permissao", 403); } }
  nomePaciente(id) { return this.um("SELECT full_name FROM patient_profiles WHERE user_id=?", id)?.full_name || ""; }
  admins() { return this.q("SELECT id FROM users WHERE role='admin' AND status='active'"); }

  // --------------------------------------------------------------- RPC interno (chamado só pelo Worker)
  ocupados(slug, de, ate) {
    const p = this.profPorSlug(slug); if (!p) return [];
    return this.q("SELECT date, time, duration_min FROM appointments WHERE professional_id=? AND date BETWEEN ? AND ? AND status<>'cancelada'", p.id, de, ate)
      .map(a => { const s = instante(a.date, a.time); return { start: s.toISOString(), end: new Date(s.getTime() + a.duration_min * 60e3).toISOString() }; });
  }
  async agendamentoDoSite(cookie, d) {
    const p = this.profPorSlug(d.profissional); if (!p || !SERVICOS[d.servico]) return { erro: "dados_invalidos" };
    const u = await this.usuarioDaSessao(cookie, "patient");
    const pac = u ? u.id : null;
    let id;
    try { ({ id } = criarConsulta(this, u || { id: null, role: "visitante" }, { profId: p.id, pacienteId: pac, nome: d.nome, telefone: d.telefone, email: d.email || null,
      data: d.data, hora: d.hora, servico: d.servico, notas: d.obs || null, canal: "site", publico: true, waConsent: true })); }
    catch (e) { if (e.codigo) return { erro: e.codigo === "dados_invalidos" ? "dados_invalidos" : "horario_indisponivel" }; throw e; }
    await this.garantirAlarme();
    this.notificar(p.id, "Novo agendamento pelo site", `${dBR(d.data)} às ${d.hora}`, "agenda");
    if (pac) this.notificar(pac, "Consulta agendada", `${SERVICOS[d.servico].nome} com ${p.nome}`, "consultas");
    this._ip = null;
    this.audit(u || { id: null, role: "visitante" }, "agendamento_site", { tipo: "appointment", id, paciente: pac });
    // link de uso restrito para a pré-consulta opcional (só o hash fica no banco)
    const checkin = novoToken();
    abrirPreConsulta(this, id, await sha(checkin), d.data);
    return { ok: true, id, checkin };
  }
  // pré-consulta enviada pelo site com o link do agendamento
  async preConsultaDoSite(tok, b) {
    if (typeof tok !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(tok)) return { erro: "link_invalido" };
    if (this.estourou("precheck:" + tok.slice(0, 12), 20, 60 * 60e3)) return { erro: "limite" };
    const r = this.um("SELECT * FROM pre_checkins WHERE token_hash=?", await sha(tok));
    if (!r || Date.now() > r.expires) return { erro: "link_invalido" };
    const a = this.um("SELECT * FROM appointments WHERE id=?", r.appointment_id);
    if (!a || ["cancelada", "realizada", "falta"].includes(a.status)) return { erro: "link_invalido" };
    const v = validarPreConsulta(b); if (v.erro) return { erro: "vazio" };
    gravarPreConsulta(this, { id: a.patient_id || null, role: a.patient_id ? "patient" : "visitante" }, a, v.d, "site");
    return { ok: true };
  }
  cancelarDoSite(id) {
    const a = this.um("SELECT * FROM appointments WHERE id=? AND source='site'", id);
    if (a && a.status !== "cancelada") mudarSituacao(this, null, a, "cancelada", { motivo: "falha ao gravar na Google Agenda" });
  }
  conflita(profId, data, hora, dur, ignorar = "", servico = null) { return Boolean(conflito(this, profId, data, hora, dur, servico, ignorar)); }
  // horários livres de um mês para o site (horário de atendimento, bloqueios, intervalos e consultas do banco)
  mesLivre(slug, servico, dias) {
    const p = this.profPorSlug(slug); if (!p || p.status === "suspended" || !p.servicos.includes(servico)) return {};
    const out = {}; for (const d of dias) { const l = livres(this, p.id, servico, d, { publico: true }); if (l.length) out[d] = l; }
    return out;
  }

  // --------------------------------------------------------------- sessão
  // sessões válidas presentes no cookie (no máximo uma por portal, mais a antiga)
  async sessoesDoCookie(cookie, papel = null) {
    const nomes = papel ? [COOKIES[papel], COOKIE] : [...Object.values(COOKIES), COOKIE], out = [];
    for (const nome of nomes) {
      const m = (cookie || "").match(new RegExp(`(?:^|;\\s*)${nome}=([A-Za-z0-9_-]{40,60})`));
      if (!m) continue;
      const th = await sha(m[1]), now = Date.now();
      const s = this.um("SELECT * FROM sessions WHERE token_hash=?", th); if (!s) continue;
      const u = this.um("SELECT * FROM users WHERE id=?", s.user_id);
      if (!u || u.status !== "active" || now - s.seen > IDLE[u.role] || now - s.created > ABS_MS) { this.run("DELETE FROM sessions WHERE token_hash=?", th); continue; }
      if (papel && u.role !== papel) continue; // cookie antigo de outro portal: ignora, não apaga
      if (now - s.seen > 30e3) this.run("UPDATE sessions SET seen=? WHERE token_hash=?", now, th);
      u._sessao = th; u._cookie = nome;
      out.push(u);
    }
    return out;
  }
  async usuarioDaSessao(cookie, papel = null) { return (await this.sessoesDoCookie(cookie, papel))[0] || null; }
  async abrirSessao(u) {
    const tok = novoToken(), now = Date.now();
    this.run("DELETE FROM sessions WHERE seen < ?", now - ABS_MS);
    this.run("INSERT INTO sessions VALUES(?,?,?,?)", await sha(tok), u.id, now, now);
    this.run("UPDATE users SET last_login_at=?, failed_logins=0, locked_until=0 WHERE id=?", agora(), u.id);
    return cookieSessao(u.role || "patient", tok, ABS_MS / 1000);
  }
  async emitirToken(userId, finalidade, horas, criador) {
    const tok = novoToken();
    this.run("UPDATE auth_tokens SET used_at=? WHERE user_id=? AND purpose=? AND used_at IS NULL", agora(), userId, finalidade);
    this.run("INSERT INTO auth_tokens VALUES(?,?,?,?,NULL,?,?)", await sha(tok), userId, finalidade, Date.now() + horas * 3600e3, criador || null, agora());
    return tok;
  }
  async lerToken(tok, finalidades) {
    if (typeof tok !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(tok)) return null;
    const t = this.um("SELECT * FROM auth_tokens WHERE token_hash=?", await sha(tok));
    if (!t || t.used_at || t.expires < Date.now() || !finalidades.includes(t.purpose)) return null;
    return t;
  }
  eu(u) {
    const base = { id: u.id, papel: u.role, email: u.email, usuario: u.username || null, trocarSenha: Boolean(u.must_change) };
    if (u.role === "professional") { const p = this.prof(u.id); return { ...base, profissional: p, nome: p.nome }; }
    if (u.role === "patient") { const p = this.um("SELECT full_name, is_minor, guardian_name FROM patient_profiles WHERE user_id=?", u.id); return { ...base, nome: p?.full_name || "", menor: Boolean(p?.is_minor), responsavel: p?.guardian_name || "", foto: this.temFoto(u.id) }; }
    return { ...base, nome: this.cfg("admin_nome:" + u.id, "Administração") };
  }
  link(origem, caminho, tok) { return `${origem}${caminho}#t=${tok}`; }
  dev(origem) { return this.env.PORTAL_DEV === "1" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem); }

  // --------------------------------------------------------------- entrada
  async fetch(request) {
    try { const r = await this.rota(request); if (this._fila) { this._fila = false; await this.garantirAlarme(); } return r; }
    catch (e) {
      if (e instanceof Erro || (e?.codigo && e?.status)) return json({ erro: e.codigo, mensagem: e.message }, e.status);
      console.error("portal_erro", e?.name || "Error", String(e?.message || "").slice(0, 120).replace(/[^\w\s:.()-]/g, ""));
      return json({ erro: "interno", mensagem: "Erro inesperado. Tente de novo em instantes." }, 500);
    }
  }

  async rota(request) {
    const url = new URL(request.url);
    const rota = url.pathname.replace(/^\/clinica\/api\/portal/, "").replace(/\/$/, "") || "/";
    const met = request.method;
    const origem = url.origin;
    this._ip = (await sha("ip:" + (request.headers.get("cf-connecting-ip") || "local"))).slice(0, 16);
    const ipc = this._ip;

    // download por link temporário (GET)
    const mArq = rota.match(/^\/arquivo\/([A-Za-z0-9_-]{40,60})$/);
    if (mArq && met === "GET") return this.baixar(mArq[1], request);
    // agenda do profissional para o Google Agenda (link privado de assinatura)
    const mIcal = rota.match(/^\/ical\/([a-f0-9]{64})\.ics$/);
    if (mIcal && met === "GET") { this.limite("ical:" + ipc, 120, 60 * 60e3); return icalAgenda(this, mIcal[1]); }
    // convite público de uma consulta (arquivo .ics assinado, para Apple Calendar, Outlook e outros)
    const mConv = rota.match(/^\/convite\/([0-9a-f-]{36})\/([A-Za-z0-9_-]{24})\.ics$/);
    if (mConv && met === "GET") {
      this.limite("convite:" + ipc, 60, 60 * 60e3);
      const a = this.um("SELECT * FROM appointments WHERE id=?", mConv[1]);
      if (!a || !iguais(enc.encode(await assinaturaConvite(this, a.id)), enc.encode(mConv[2]))) return new Response("Convite não encontrado.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      return new Response(icsConsulta(this, a), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": "inline; filename=consulta-clinica-corpus.ics", "cache-control": "no-store", "x-robots-tag": "noindex" } });
    }

    // conferência pública de um pedido emitido (código impresso no documento)
    const mVal = rota.match(/^\/validar\/([0-9A-Za-z-]{10,12})$/);
    if (mVal && met === "GET") { this.limite("validar:" + ipc, 60, 60 * 60e3); return json(validarCodigo(this, mVal[1]), 200, { "cache-control": "no-store", "x-robots-tag": "noindex" }); }

    // integrações: volta do consentimento do Google e webhook oficial do WhatsApp (assinado pela Meta)
    if (rota === "/google/retorno" && met === "GET") { this.limite("goauth:" + ipc, 30, 60 * 60e3); const r = await googleRetornoOAuth(this, this.env, url); this._fila = true; return r; }
    if (rota === "/whatsapp/webhook") { const r = await webhookWhatsApp(this, this.env, request, url); return r; }

    if (met !== "GET") {
      const o = request.headers.get("origin");
      if (request.headers.get("x-corpus") !== "1" || (o && o !== origem)) falha("proibido", 403);
    }
    const mDiarioFoto = rota.match(/^\/(?:paciente|prof)\/diario\/([^/]+)\/foto$/);
    const mChatFoto = rota.match(/^\/(?:paciente|prof)\/chat\/foto\/([^/]+)$/);
    const ehUpload = (met === "POST" && rota === "/prof/documentos") || (met === "PUT" && rota === "/paciente/foto") || (met === "PUT" && mDiarioFoto) || (met === "PUT" && mChatFoto) || (met === "PUT" && /^\/paciente\/exames\/[^/]+\/laudo$/.test(rota)) || (met === "PUT" && rota === "/prof/assinatura");
    let b = {};
    if (!ehUpload && (met === "POST" || met === "PUT")) {
      const t = await request.text();
      if (t.length > 60000) falha("dados_invalidos", 413);
      try { b = t ? JSON.parse(t) : {}; } catch { falha("dados_invalidos"); }
      if (typeof b !== "object" || b === null || Array.isArray(b)) falha("dados_invalidos");
    }

    // ----- públicas
    if (rota === "/config" && met === "GET") return json({
      profissionais: this.q("SELECT p.user_id FROM professional_profiles p JOIN users u ON u.id=p.user_id WHERE u.status<>'suspended' ORDER BY p.rowid").map(r => {
        const p = this.prof(r.user_id); return { slug: p.slug, nome: p.nome, especialidade: p.especialidade, registro: p.registro, foto: p.foto };
      }),
      email: emailAtivo(this.env), adminConfigurado: Boolean(this.um("SELECT 1 FROM users WHERE role='admin'"))
    });
    if (rota === "/auth/login" && met === "POST") return this.login(b, ipc);
    if (rota === "/auth/cadastro" && met === "POST") return this.cadastro(b, ipc, origem);
    if (rota === "/auth/verificar" && met === "POST") return this.verificar(b, ipc);
    if (rota === "/auth/esqueci" && met === "POST") return this.esqueci(b, ipc, origem);
    if (rota === "/auth/token" && met === "POST") return this.infoToken(b, ipc);
    if (rota === "/auth/definir-senha" && met === "POST") return this.definirSenha(b, ipc);
    if (rota === "/auth/admin-inicial" && met === "POST") return this.adminInicial(b, ipc);

    const papelReq = papelDaRequisicao(request, rota);
    const pref = papelReq || papelDaRota(rota);
    const todas = await this.sessoesDoCookie(request.headers.get("cookie"), papelReq);
    const u = todas.find(x => x.role === pref) || todas[0] || null;
    if (rota === "/auth/logout" && met === "POST") {
      if (u) { this.run("DELETE FROM sessions WHERE token_hash=?", u._sessao); this.audit(u, "logout"); }
      const nome = u?._cookie || COOKIES[papelReq] || COOKIE;
      return json({ ok: true }, 200, { "set-cookie": `${nome}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
    }
    if (!u) falha("nao_autenticado", 401);
    if (rota === "/auth/eu" && met === "GET") return json(this.eu(u));
    if (rota === "/auth/senha" && met === "POST") return this.trocarSenha(u, b);
    if (u.must_change) falha("troca_obrigatoria", 403, "Troque a senha provisória para continuar.");
    if (rota === "/notificacoes" && met === "GET")
      return json({ notificacoes: this.q("SELECT id, title titulo, body texto, section secao, read_at lida, created_at em FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50", u.id) });
    if (rota === "/notificacoes/lidas" && met === "POST") { this.run("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL", agora(), u.id); return json({ ok: true }); }
    if (rota.startsWith("/documentos/") && met === "POST") return this.linkDocumento(u, rota);

    // fotos de paciente (imagem, não JSON)
    if (rota === "/paciente/foto" && met === "GET" && u.role === "patient") return this.fotoPaciente(u.id);
    const mFoto = rota.match(/^\/prof\/pacientes\/([^/]+)\/foto$/);
    if (mFoto && met === "GET" && u.role === "professional") { this.acessoPaciente(u, mFoto[1]); return this.fotoPaciente(mFoto[1]); }
    if (rota === "/paciente/foto" && met === "PUT" && u.role === "patient") return json(await this.salvarFoto(u, request));
    // fotos do diário alimentar
    if (mDiarioFoto && met === "GET" && (u.role === "patient" || u.role === "professional")) return fotoDiario(this, u, mDiarioFoto[1], falha);
    if (mDiarioFoto && met === "PUT" && u.role === "patient" && rota.startsWith("/paciente/")) return json(await salvarFotoDiario(this, u, mDiarioFoto[1], request, falha));
    // fotos do chat (só quem participa da conversa)
    if (mChatFoto && met === "GET" && (u.role === "patient" || u.role === "professional")) return fotoChat(this, u, mChatFoto[1], falha);
    if (mChatFoto && met === "PUT" && ((u.role === "patient" && rota.startsWith("/paciente/")) || (u.role === "professional" && rota.startsWith("/prof/")))) return json(await salvarFotoChat(this, u, mChatFoto[1], request, falha));
    const mAnalisar = rota.match(/^\/paciente\/diario\/([^/]+)\/analisar$/);
    if (mAnalisar && met === "POST" && u.role === "patient") return json(await analisarFotoDiario(this, this.env, u, mAnalisar[1], falha));
    if (rota.startsWith("/paciente/exames") || rota.startsWith("/prof/exames/")) {
      if (rota.startsWith("/paciente/") ? u.role !== "patient" : u.role !== "professional") return this.negado(u, rota);
      const r = await examesApi(this, u, rota, met, b, request, falha); if (r !== undefined) return r instanceof Response ? r : json(r); falha("nao_encontrado", 404);
    }
    if (rota === "/prof/assinatura") { if (u.role !== "professional") return this.negado(u, rota); const r = await assinaturaApi(this, u, met, request, falha); return r instanceof Response ? r : json(r); }
    if (rota === "/integracoes/foto-ia") { if (u.role !== "admin") return this.negado(u, rota); return json(fotoIaAdmin(this, this.env, u, met, b, falha)); }
    if (rota === "/integracoes/nutri-ia") { if (u.role !== "admin") return this.negado(u, rota); return json(nutriIaAdmin(this, this.env, u, met, b, falha)); }
    if (/^\/(prof|paciente)\/teleconsulta\//.test(rota)) {
      if (u.role !== (rota.startsWith("/prof/") ? "professional" : "patient")) return this.negado(u, rota);
      const r = await teleconsultaApi(this, this.env, u, rota, met, b, falha); if (r !== undefined) return json(r); falha("nao_encontrado", 404);
    }
    if (rota === "/paciente/lembretes-cuidado" || rota.startsWith("/prof/lembretes-cuidado/")) {
      if (u.role !== (rota.startsWith("/prof/") ? "professional" : "patient")) return this.negado(u, rota);
      const r = lembretesCuidadoApi(this, u, rota, met, b, falha); if (r !== undefined) return json(r); falha("nao_encontrado", 404);
    }
    const mPacIcs = rota.match(/^\/paciente\/consultas\/([^/]+)\/ics$/);
    if (mPacIcs && met === "GET" && u.role === "patient") {
      const a = this.um("SELECT * FROM appointments WHERE id=? AND patient_id=?", mPacIcs[1], u.id); if (!a) falha("nao_encontrado", 404);
      return new Response(icsConsulta(this, a), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": "attachment; filename=consulta-clinica-corpus.ics", "cache-control": "no-store" } });
    }
    const mPre = rota.match(/^\/paciente\/consultas\/([^/]+)\/pre-consulta$/);
    if (mPre && u.role === "patient" && (met === "GET" || met === "PUT")) {
      const a = isId(mPre[1]) ? this.um("SELECT * FROM appointments WHERE id=? AND patient_id=?", mPre[1], u.id) : null; if (!a) falha("nao_encontrado", 404);
      if (met === "GET") return json({ preConsulta: preConsultaPub(this, a.id) });
      if (["cancelada", "realizada", "falta"].includes(a.status)) falha("dados_invalidos", 400, "Esta consulta não aceita mais pré-consulta.");
      const v = validarPreConsulta(b); if (v.erro) falha("dados_invalidos", 400, "Preencha ao menos um campo.");
      gravarPreConsulta(this, u, a, v.d, "paciente");
      return json({ ok: true });
    }
    if (rota.startsWith("/paciente/")) { if (u.role !== "patient") return this.negado(u, rota); return json(await this.paciente(u, rota, met, b, url)); }
    if (rota.startsWith("/agenda/")) { const r = await agendaApi(this, u, rota, met, b, url, origem, falha); return r instanceof Response ? r : json(r); }
    if (rota.startsWith("/integracoes/")) return json(await integracoesApi(this, this.env, u, rota, met, b, url, origem));
    if (rota.startsWith("/prof/")) { if (u.role !== "professional") return this.negado(u, rota); return json(await this.profissional(u, rota, met, b, url, request, origem)); }
    if (rota.startsWith("/admin/")) { if (u.role !== "admin") return this.negado(u, rota); return json(await this.admin(u, rota, met, b, url, origem)); }
    falha("nao_encontrado", 404);
  }
  negado(u, rota) { this.audit(u, "acesso_negado", { tipo: "rota", id: rota.split("/")[1], resultado: "negado" }); falha("proibido", 403); }

  // --------------------------------------------------------------- autenticação
  async login(b, ip) {
    this.limite("login:" + ip, 30, 15 * 60e3);
    const papel = { paciente: "patient", profissional: "professional", admin: "admin" }[b.portal];
    const email = txt(b.email, 200).toLowerCase();
    const usuario = semAcento(email).replace(/[^a-z]/g, "");
    const u = !papel ? null : emailOk(email) ? this.um("SELECT * FROM users WHERE email=? AND role=?", email, papel)
      : papel === "professional" && usuario.length >= 2 ? this.um("SELECT * FROM users WHERE username=? AND role=?", usuario, papel) : null;
    if (u && u.locked_until > Date.now()) { await confereSenha(b.senha, null); this.audit(u, "login_bloqueado", { resultado: "negado" }); falha("bloqueado", 429); }
    const ok = await confereSenha(b.senha, u?.password_hash);
    if (!u || !ok) {
      if (u) {
        const f = u.failed_logins + 1;
        this.run("UPDATE users SET failed_logins=?, locked_until=? WHERE id=?", f >= 5 ? 0 : f, f >= 5 ? Date.now() + 15 * 60e3 : 0, u.id);
      }
      this.audit(u || { id: null, role: papel || null }, "login_falhou", { resultado: "negado" });
      falha("login_invalido", 401);
    }
    if (u.status === "suspended") { this.audit(u, "login_conta_suspensa", { resultado: "negado" }); falha("conta_suspensa", 403); }
    if (u.status !== "active") { this.audit(u, "login_conta_pendente", { resultado: "negado" }); falha("conta_pendente", 403); }
    this.audit(u, "login");
    return json(this.eu(u), 200, { "set-cookie": await this.abrirSessao(u) });
  }

  async trocarSenha(u, b) {
    this.limite("senha:" + u.id, 10, 15 * 60e3);
    if (!(await confereSenha(b.atual, u.password_hash))) { this.audit(u, "troca_senha_falhou", { resultado: "negado" }); falha("login_invalido", 401, "Senha atual incorreta."); }
    const min = u.role === "patient" ? 8 : u.role === "admin" ? 12 : 10;
    if (!senhaOk(b.nova, min)) falha("senha_fraca", 400, `A senha precisa ter pelo menos ${min} caracteres, com letras e números.`);
    if (b.nova === b.atual) falha("senha_fraca", 400, "A nova senha precisa ser diferente da atual.");
    this.run("UPDATE users SET password_hash=?, must_change=0 WHERE id=?", await hashSenha(b.nova), u.id);
    this.run("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", u.id, u._sessao);
    this.audit(u, "senha_alterada");
    return json({ ok: true });
  }

  validarCadastro(b, { exigeEmail = true } = {}) {
    const d = {
      nome: txt(b.nome, 100), email: txt(b.email, 200).toLowerCase(), telefone: txt(b.telefone, 30).replace(/\D/g, ""),
      nascimento: txt(b.nascimento, 10), sexo: ["F", "M", "O"].includes(b.sexo) ? b.sexo : null,
      cpf: txt(b.cpf, 20).replace(/\D/g, "") || null, endereco: txt(b.endereco, 300) || null
    };
    if (d.nome.length < 5 || !/\S\s+\S/.test(d.nome)) falha("dados_invalidos", 400, "Informe o nome completo.");
    if (exigeEmail && !emailOk(d.email)) falha("dados_invalidos", 400, "Informe um e-mail válido.");
    if (!exigeEmail && d.email && !emailOk(d.email)) falha("dados_invalidos", 400, "E-mail inválido.");
    if (!telOk(d.telefone)) falha("dados_invalidos", 400, "Informe o telefone com DDD.");
    if (!dataOk(d.nascimento) || idadeEm(d.nascimento) < 0 || idadeEm(d.nascimento) > 120) falha("dados_invalidos", 400, "Informe uma data de nascimento válida.");
    if (d.cpf && !cpfOk(d.cpf)) falha("dados_invalidos", 400, "CPF inválido.");
    d.menor = idadeEm(d.nascimento) < 18;
    if (d.menor) {
      const r = b.responsavel || {};
      d.resp = { nome: txt(r.nome, 100), cpf: txt(r.cpf, 20).replace(/\D/g, ""), parentesco: txt(r.parentesco, 40), telefone: txt(r.telefone, 30).replace(/\D/g, "") };
      if (d.resp.nome.length < 5 || !cpfOk(d.resp.cpf) || !d.resp.parentesco || !telOk(d.resp.telefone))
        falha("dados_invalidos", 400, "Paciente menor de 18 anos: informe nome, CPF, parentesco e telefone do responsável legal.");
    }
    return d;
  }
  gravarPaciente(id, d, criador) {
    this.run(`INSERT INTO patient_profiles(user_id,full_name,phone,birth_date,sex,cpf,address,is_minor,guardian_name,guardian_cpf,guardian_relationship,guardian_phone,created_by)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, d.nome, d.telefone, d.nascimento, d.sexo, d.cpf, d.endereco, d.menor ? 1 : 0,
      d.resp?.nome || null, d.resp?.cpf || null, d.resp?.parentesco || null, d.resp?.telefone || null, criador);
    this.run("INSERT INTO patient_health(user_id, updated_at) VALUES(?,?)", id, agora());
  }
  consentir(userId, quem, menor, origem = "online") {
    this.run("INSERT INTO consents VALUES(?,?,?,?,?,?,NULL,?)", uid(), userId, "termo_privacidade_e_uso", TERMO_VERSAO, quem, agora(), origem);
    if (menor) this.run("INSERT INTO consents VALUES(?,?,?,?,?,?,NULL,?)", uid(), userId, "autorizacao_responsavel_legal", TERMO_VERSAO, quem, agora(), origem);
  }

  async cadastro(b, ip, origem) {
    if (b.site) return json({ ok: true, status: "pending_verification" }, 201); // armadilha anti-robô
    this.limite("cad:" + ip, 10, 60 * 60e3);
    const d = this.validarCadastro(b);
    if (b.aceite !== true || (d.menor && b.aceiteResponsavel !== true)) falha("consentimento");
    if (!senhaOk(b.senha)) falha("senha_fraca");
    if (this.um("SELECT 1 FROM users WHERE email=?", d.email)) falha("email_usado", 409);
    if (d.cpf && this.um("SELECT 1 FROM patient_profiles WHERE cpf=?", d.cpf)) falha("dados_invalidos", 409, "Já existe cadastro com este CPF. Fale com a clínica.");
    const id = uid(), comEmail = emailAtivo(this.env), manual = this.cfg("aprovacao_manual", false);
    // Cadastro liberado na hora (pedido da clínica). Com envio de e-mail ativo, confirma o e-mail antes;
    // a administração pode ligar a aprovação manual em Configurações.
    const status = comEmail ? "pending_verification" : manual ? "pending_approval" : "active";
    this.run("INSERT INTO users(id,role,email,password_hash,status,created_at) VALUES(?,?,?,?,?,?)", id, "patient", d.email, await hashSenha(b.senha), status, agora());
    this.gravarPaciente(id, d, "proprio");
    this.consentir(id, id, d.menor);
    this.audit({ id, role: "patient" }, "cadastro_paciente", { tipo: "user", id, paciente: id });
    const r = { ok: true, status, emailEnviado: false };
    const tok = await this.emitirToken(id, "verify_email", 48);
    if (comEmail) r.emailEnviado = await enviarEmail(this.env, { para: d.email, assunto: "Confirme seu cadastro · Clínica Corpus", titulo: "Confirme o seu e-mail",
      texto: `Olá, ${d.nome.split(" ")[0]}! Toque no botão para confirmar o seu cadastro na Área do Paciente da Clínica Corpus.`, botao: "Confirmar e-mail", link: this.link(origem, "/clinica/paciente/verificar/", tok) });
    else for (const a of this.admins()) this.notificar(a.id, status === "active" ? "Novo paciente cadastrado" : "Novo cadastro aguardando aprovação", d.nome, "pacientes");
    if (this.dev(origem)) r._dev_token = tok;
    if (status === "active") { this.audit({ id, role: "patient" }, "login"); return json(r, 201, { "set-cookie": await this.abrirSessao({ id }) }); } // já entra logado
    return json(r, 201);
  }

  async verificar(b, ip) {
    this.limite("verif:" + ip, 20, 60 * 60e3);
    const t = await this.lerToken(b.token, ["verify_email"]); if (!t) falha("token_invalido");
    const manual = this.cfg("aprovacao_manual", false);
    this.run("UPDATE auth_tokens SET used_at=? WHERE token_hash=?", agora(), t.token_hash);
    this.run("UPDATE users SET email_verified_at=?, status=CASE WHEN status IN ('pending_verification','pending_approval') THEN ? ELSE status END WHERE id=?", agora(), manual ? "pending_approval" : "active", t.user_id);
    this.audit({ id: t.user_id, role: "patient" }, "email_verificado", { tipo: "user", id: t.user_id, paciente: t.user_id });
    return json({ ok: true, status: this.um("SELECT status FROM users WHERE id=?", t.user_id).status });
  }

  async esqueci(b, ip, origem) {
    this.limite("esq:" + ip, 8, 60 * 60e3);
    const email = txt(b.email, 200).toLowerCase();
    const r = { ok: true, email: emailAtivo(this.env) };
    const papel = { paciente: "patient", profissional: "professional", admin: "admin" }[b.portal] || "patient";
    const u = emailOk(email) ? this.um("SELECT * FROM users WHERE email=? AND role=? AND status='active'", email, papel) : null;
    if (u && !this.estourou("esq-u:" + u.id, 3, 60 * 60e3)) {
      const tok = await this.emitirToken(u.id, "reset_password", 1);
      const caminho = { patient: "/clinica/paciente/", professional: "/clinica/profissional/", admin: "/clinica/admin/" }[u.role] + "redefinir/";
      if (emailAtivo(this.env)) await enviarEmail(this.env, { para: email, assunto: "Redefinir senha · Clínica Corpus", titulo: "Redefinição de senha",
        texto: "Recebemos um pedido para redefinir a sua senha. O link vale por 1 hora.", botao: "Criar nova senha", link: this.link(origem, caminho, tok) });
      else for (const a of this.admins()) this.notificar(a.id, "Pedido de redefinição de senha", u.role === "patient" ? this.nomePaciente(u.id) : this.eu(u).nome, u.role === "patient" ? "pacientes" : "profissionais");
      if (this.dev(origem)) r._dev_token = tok;
      this.audit(u, "redefinicao_solicitada");
    }
    return json(r); // resposta igual exista ou não a conta
  }

  async infoToken(b, ip) {
    this.limite("tok:" + ip, 30, 15 * 60e3);
    const t = await this.lerToken(b.token, ["invite", "reset_password", "verify_email"]); if (!t) falha("token_invalido");
    const u = this.um("SELECT * FROM users WHERE id=?", t.user_id);
    const r = { finalidade: t.purpose, papel: u.role, precisaEmail: !u.email, email: u.email || "" };
    if (u.role === "professional") { const p = this.prof(u.id); r.nome = p.nome; r.foto = p.foto; r.especialidade = p.especialidade; }
    else if (u.role === "patient") r.nome = this.nomePaciente(u.id).split(" ")[0];
    else r.nome = this.cfg("admin_nome:" + u.id, "");
    return json(r);
  }

  async definirSenha(b, ip) {
    this.limite("def:" + ip, 15, 15 * 60e3);
    const t = await this.lerToken(b.token, ["invite", "reset_password"]); if (!t) falha("token_invalido");
    const u = this.um("SELECT * FROM users WHERE id=?", t.user_id);
    if (u.status === "suspended") falha("conta_suspensa", 403);
    const min = u.role === "patient" ? 8 : u.role === "admin" ? 12 : 10;
    if (!senhaOk(b.senha, min)) falha("senha_fraca", 400, `A senha precisa ter pelo menos ${min} caracteres, com letras e números.`);
    let email = u.email;
    if (!email) {
      email = txt(b.email, 200).toLowerCase();
      if (!emailOk(email)) falha("dados_invalidos", 400, "Informe um e-mail válido.");
      if (this.um("SELECT 1 FROM users WHERE email=? AND id<>?", email, u.id)) falha("email_usado", 409);
    }
    if (u.role === "patient" && t.purpose === "invite") {
      if (b.aceite !== true) falha("consentimento");
      this.consentir(u.id, u.id, this.um("SELECT is_minor FROM patient_profiles WHERE user_id=?", u.id)?.is_minor, "primeiro acesso por convite");
    }
    this.run("UPDATE auth_tokens SET used_at=? WHERE token_hash=?", agora(), t.token_hash);
    this.run(`UPDATE users SET email=?, password_hash=?, status=CASE WHEN status IN ('invited','no_access','pending_verification') THEN 'active' ELSE status END,
      email_verified_at=COALESCE(email_verified_at, ?), failed_logins=0, locked_until=0, must_change=0 WHERE id=?`, email, await hashSenha(b.senha), agora(), u.id);
    this.run("DELETE FROM sessions WHERE user_id=?", u.id);
    this.audit(u, t.purpose === "invite" ? "primeiro_acesso_concluido" : "senha_redefinida", { tipo: "user", id: u.id, paciente: u.role === "patient" ? u.id : null });
    return json({ ok: true, papel: u.role, status: this.um("SELECT status FROM users WHERE id=?", u.id).status });
  }

  // Primeira conta de administrador: código de uso único entregue em particular ao responsável.
  async adminInicial(b, ip) {
    this.limite("adm0:" + ip, 5, 60 * 60e3);
    if (this.um("SELECT 1 FROM admin_setup") || this.um("SELECT 1 FROM users WHERE role='admin'")) falha("proibido", 403, "A conta administrativa inicial já foi criada.");
    const alvo = this.env.ADMIN_SETUP_HASH || ADMIN_SETUP?.hash;
    if (!alvo || (!this.env.ADMIN_SETUP_HASH && Date.parse(ADMIN_SETUP.expira) < Date.now())) falha("token_invalido", 400, "Código expirado. Peça um novo ao responsável técnico.");
    if (!(await confereSenha(txt(b.codigo, 100), alvo))) { this.audit(null, "admin_inicial_codigo_errado", { resultado: "negado" }); falha("token_invalido", 400, "Código incorreto."); }
    const nome = txt(b.nome, 100), email = txt(b.email, 200).toLowerCase();
    if (nome.length < 3 || !emailOk(email)) falha("dados_invalidos");
    if (!senhaOk(b.senha, 12)) falha("senha_fraca", 400, "A senha do administrador precisa ter pelo menos 12 caracteres, com letras e números.");
    if (this.um("SELECT 1 FROM users WHERE email=?", email)) falha("email_usado", 409);
    const id = uid();
    this.run("INSERT INTO users(id,role,email,password_hash,status,email_verified_at,created_at) VALUES(?,?,?,?,?,?,?)", id, "admin", email, await hashSenha(b.senha), "active", agora(), agora());
    this.run("INSERT OR REPLACE INTO settings VALUES(?,?)", "admin_nome:" + id, JSON.stringify(nome));
    this.run("INSERT INTO admin_setup VALUES(1, ?)", agora());
    this.audit({ id, role: "admin" }, "admin_inicial_criado", { tipo: "user", id });
    return json({ ok: true }, 201);
  }

  // --------------------------------------------------------------- documentos (comum)
  docVisivel(u, doc) {
    if (!doc || doc.removed_at) return false;
    if (u.role === "patient") return doc.patient_id === u.id && doc.visibility === "paciente";
    if (u.role === "professional") return doc.uploaded_by === u.id || Boolean(doc.encounter_id && this.compartilhadoCom(doc.encounter_id, u.id)) || laudoDoProfissional(this, u, doc);
    return false; // admin não abre documentos clínicos
  }
  async linkDocumento(u, rota) {
    const m = rota.match(/^\/documentos\/([0-9a-f-]{36})\/link$/); if (!m) falha("nao_encontrado", 404);
    const doc = this.um("SELECT * FROM documents WHERE id=?", m[1]);
    if (!this.docVisivel(u, doc)) { this.audit(u, "documento_negado", { tipo: "document", id: m[1], paciente: doc?.patient_id || null, resultado: "negado" }); falha("proibido", 403); }
    const tok = novoToken();
    this.run("INSERT INTO download_links VALUES(?,?,?,?,0)", await sha(tok), doc.id, u.id, Date.now() + 60e3);
    this.audit(u, "documento_link", { tipo: "document", id: doc.id, paciente: doc.patient_id });
    return json({ url: `/clinica/api/portal/arquivo/${tok}`, expiraEm: 60 });
  }
  async baixar(tok, request) {
    const l = this.um("SELECT * FROM download_links WHERE token_hash=?", await sha(tok));
    const u = l ? (await this.sessoesDoCookie(request.headers.get("cookie"))).find(x => x.id === l.user_id) : null;
    const txtResp = (t, s) => new Response(t, { status: s, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    if (!l || l.used || l.expires < Date.now() || !u || u.id !== l.user_id) return txtResp("Link expirado. Volte ao portal e abra o documento de novo.", 410);
    const doc = this.um("SELECT * FROM documents WHERE id=?", l.document_id);
    if (!this.docVisivel(u, doc)) return txtResp("Acesso negado.", 403);
    this.run("UPDATE download_links SET used=1 WHERE token_hash=?", l.token_hash);
    const partes = this.q("SELECT data FROM document_chunks WHERE document_id=? ORDER BY idx", doc.id).map(r => new Uint8Array(r.data));
    const tudo = new Uint8Array(doc.size); let o = 0; for (const p of partes) { tudo.set(p, o); o += p.length; }
    this.audit(u, "documento_baixado", { tipo: "document", id: doc.id, paciente: doc.patient_id });
    // PDF vai como download (o leitor de PDF do navegador não abre em modo isolado); imagens abrem isoladas
    const pdf = doc.mime === "application/pdf";
    const nome = (doc.title.normalize("NFD").replace(/[^\w .-]/g, "").trim().slice(0, 60) || "documento") + "." + DOC_TIPOS[doc.mime];
    return new Response(tudo, { headers: {
      "content-type": doc.mime, "content-length": String(doc.size), "cache-control": "no-store", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox", "referrer-policy": "no-referrer",
      "content-disposition": `${pdf ? "attachment" : "inline"}; filename="${nome}"`
    } });
  }
  docsPublicos(lista) { return lista.map(d => ({ id: d.id, titulo: d.title, tipo: DOC_TIPOS[d.mime], tamanho: d.size, data: d.created_at, visibilidade: d.visibility, atendimento: d.encounter_id,
    categoria: CATEGORIAS_DOC[d.category] ? d.category : "documentos", enviadoPor: this.prof(d.uploaded_by)?.nome || "" })); }
  // foto do paciente: só o próprio paciente e profissionais com acesso a ele (checado antes de chamar)
  fotoPaciente(pid) {
    const f = this.um("SELECT mime, data FROM patient_photos WHERE user_id=?", pid);
    if (!f) return new Response("", { status: 404, headers: { "cache-control": "no-store" } });
    return new Response(new Uint8Array(f.data), { headers: { "content-type": f.mime, "cache-control": "private, max-age=300", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "same-origin" } });
  }
  async salvarFoto(u, request) {
    this.limite("foto:" + u.id, 20, 60 * 60e3);
    const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) falha("dados_invalidos", 415, "Envie uma imagem JPG, PNG ou WEBP.");
    if (Number(request.headers.get("content-length") || 0) > FOTO_MAX) falha("dados_invalidos", 413, "Imagem grande demais.");
    const buf = new Uint8Array(await request.arrayBuffer());
    if (!buf.length || buf.length > FOTO_MAX) falha("dados_invalidos", 413, "Imagem vazia ou grande demais.");
    const s = [...buf.slice(0, 12)], asc = (i, j) => String.fromCharCode(...s.slice(i, j));
    const ok = { "image/jpeg": s[0] === 0xFF && s[1] === 0xD8 && s[2] === 0xFF, "image/png": s[0] === 0x89 && asc(1, 4) === "PNG", "image/webp": asc(0, 4) === "RIFF" && asc(8, 12) === "WEBP" }[mime];
    if (!ok) { this.audit(u, "foto_rejeitada", { paciente: u.id, resultado: "negado" }); falha("dados_invalidos", 415, "O arquivo não é uma imagem válida."); }
    this.run("INSERT OR REPLACE INTO patient_photos VALUES(?,?,?,?)", u.id, mime, buf, agora());
    this.audit(u, "foto_atualizada", { tipo: "patient_photo", id: u.id, paciente: u.id });
    return { ok: true, foto: this.temFoto(u.id) };
  }
  temFoto(pid) { return this.um("SELECT updated_at FROM patient_photos WHERE user_id=?", pid)?.updated_at || null; }

  // ============================================================== PACIENTE
  async paciente(u, rota, met, b, url) {
    const nutri = nutriPaciente(this, u, rota, met, b, falha);
    if (nutri !== undefined) return nutri;
    const app = appPaciente(this, u, rota, met, b, falha);
    if (app !== undefined) return app;
    const id = u.id; // sempre da sessão: impossível ver outro paciente trocando um ID
    const perfil = () => {
      const p = this.um("SELECT * FROM patient_profiles WHERE user_id=?", id), s = this.um("SELECT * FROM patient_health WHERE user_id=?", id) || {};
      return { nome: p.full_name, email: u.email, telefone: p.phone, nascimento: p.birth_date, sexo: p.sex || "", cpf: p.cpf || "", endereco: p.address || "",
        menor: Boolean(p.is_minor), responsavel: p.is_minor ? { nome: p.guardian_name, parentesco: p.guardian_relationship, telefone: p.guardian_phone } : null,
        objetivo: s.objective || "", alergias: s.allergies || "", medicamentos: s.medications || "", condicoes: s.conditions || "", contato_emergencia: s.emergency_contact || "",
        desde: u.created_at, exclusao_solicitada_em: p.deletion_requested_at || "", foto: this.temFoto(id) };
    };
    const consultaPub = a => { const p = this.prof(a.professional_id); return { id: a.id, data: a.date, hora: a.time, duracao: a.duration_min, servico: nomeServico(this, a.service), status: a.status, situacao: SITUACOES[a.status], profissional: p?.nome, especialidade: p?.especialidade, foto: p?.foto, notas: a.notes || "",
      google: ABERTAS.includes(a.status) ? linkGoogle(this, a) : null }; };
    const meusProfs = () => this.q("SELECT DISTINCT professional_id FROM (SELECT professional_id FROM patient_professional_relationships WHERE patient_id=? UNION SELECT professional_id FROM appointments WHERE patient_id=? AND status<>'cancelada')", id, id)
      .map(r => this.prof(r.professional_id)).filter(Boolean).map(p => ({ id: p.id, nome: p.nome, especialidade: p.especialidade, registro: p.registro, foto: p.foto, areas: p.areas,
        atendimentos: this.um("SELECT COUNT(*) n FROM encounters WHERE patient_id=? AND professional_id=? AND status='finalizado'", id, p.id).n }));

    if (rota === "/paciente/painel" && met === "GET") {
      const prox = this.um("SELECT * FROM appointments WHERE patient_id=? AND status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado') AND date>=? ORDER BY date, time LIMIT 1", id, hojeBR());
      const ult = this.um("SELECT * FROM encounters WHERE patient_id=? AND status='finalizado' ORDER BY date DESC, time DESC LIMIT 1", id);
      const docs = this.um("SELECT COUNT(*) n FROM documents WHERE patient_id=? AND visibility='paciente' AND removed_at IS NULL", id).n;
      const resp = ult ? this.prof(ult.professional_id) : (prox ? this.prof(prox.professional_id) : null);
      return { perfil: perfil(), proxima: prox ? { ...consultaPub(prox), tele: telePub(this, prox) } : null,
        ultimo: ult ? { data: ult.date, servico: SERVICOS[ult.service]?.nome || ult.service, profissional: this.prof(ult.professional_id)?.nome } : null,
        responsavel: resp ? { nome: resp.nome, especialidade: resp.especialidade, foto: resp.foto, registro: resp.registro } : null,
        documentos: docs, naoLidas: this.um("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read_at IS NULL", id).n,
        agendaveis: this.q("SELECT p.user_id FROM professional_profiles p JOIN users u ON u.id=p.user_id WHERE u.status<>'suspended' ORDER BY p.rowid").map(r => this.prof(r.user_id))
          .filter(p => p.agendaOnline).map(p => ({ slug: p.slug, nome: p.nome, especialidade: p.especialidade, foto: p.foto, servicos: p.servicos.filter(s => this.um("SELECT active FROM services WHERE id=?", s)?.active).map(s => ({ id: s, nome: nomeServico(this, s), min: duracao(this, s) })) })) };
    }
    if (rota === "/paciente/perfil" && met === "GET") return { perfil: perfil() };
    if (rota === "/paciente/foto/remover" && met === "POST") {
      this.run("DELETE FROM patient_photos WHERE user_id=?", id);
      this.audit(u, "foto_removida", { tipo: "patient_photo", id, paciente: id });
      return { ok: true };
    }
    if (rota === "/paciente/perfil" && met === "PUT") {
      const atual = perfil();
      const tel = txt(b.telefone, 30).replace(/\D/g, ""), cpf = txt(b.cpf, 20).replace(/\D/g, "");
      if (!telOk(tel)) falha("dados_invalidos", 400, "Informe o telefone com DDD.");
      if (cpf && !cpfOk(cpf)) falha("dados_invalidos", 400, "CPF inválido.");
      if (cpf && cpf !== atual.cpf && this.um("SELECT 1 FROM patient_profiles WHERE cpf=? AND user_id<>?", cpf, id)) falha("dados_invalidos", 400, "Este CPF já está em outro cadastro. Fale com a clínica.");
      // nome e nascimento só a clínica altera (identificação do prontuário)
      this.run("UPDATE patient_profiles SET phone=?, sex=?, cpf=?, address=? WHERE user_id=?", tel, ["F", "M", "O"].includes(b.sexo) ? b.sexo : null, cpf || null, txt(b.endereco, 300) || null, id);
      this.run("UPDATE patient_health SET objective=?, allergies=?, medications=?, conditions=?, emergency_contact=?, updated_at=? WHERE user_id=?",
        txt(b.objetivo, 600) || null, txt(b.alergias, 600) || null, txt(b.medicamentos, 600) || null, txt(b.condicoes, 600) || null, txt(b.contato_emergencia, 160) || null, agora(), id);
      this.audit(u, "perfil_atualizado", { tipo: "patient_profile", id, paciente: id });
      return { ok: true, perfil: perfil() };
    }
    if (rota === "/paciente/consultas" && met === "GET")
      return { consultas: this.q("SELECT * FROM appointments WHERE patient_id=? ORDER BY date DESC, time DESC LIMIT 200", id).map(a => ({ ...consultaPub(a), preConsulta: preConsultaFeita(this, a.id), tele: telePub(this, a) })) };
    if (rota === "/paciente/horarios" && met === "GET") {
      const p = this.profPorSlug(url.searchParams.get("profissional")), s = url.searchParams.get("servico"), data = url.searchParams.get("data") || "";
      if (!p || !p.agendaOnline || !p.servicos.includes(s) || !dataOk(data) || p.status === "suspended") falha("dados_invalidos");
      return { horarios: livres(this, p.id, s, data, { publico: true }) };
    }
    if (rota === "/paciente/consultas" && met === "POST") {
      this.limite("agp:" + id, 10, 60 * 60e3);
      const p = this.profPorSlug(b.profissional), s = b.servico, data = txt(b.data, 10), hora = txt(b.hora, 5);
      if (!p || !p.agendaOnline || !p.servicos.includes(s) || p.status === "suspended") falha("dados_invalidos");
      if (!dataOk(data) || !horaOk(hora) || !livres(this, p.id, s, data, { publico: true }).includes(hora)) {
        if (dataOk(data) && horaOk(hora) && this.conflita(p.id, data, hora, duracao(this, s), "", s)) falha("conflito", 409);
        falha("dados_invalidos", 400, "Horário fora da agenda.");
      }
      const chave = typeof b.chave === "string" && /^[0-9a-f-]{36}$/.test(b.chave) ? b.chave : null;
      const { id: aid, repetido } = criarConsulta(this, u, { profId: p.id, pacienteId: id, data, hora, servico: s, notas: txt(b.notas, 300) || null, canal: "paciente", publico: true, chave });
      if (repetido) return { ok: true, id: aid };
      this.notificar(p.id, "Nova consulta agendada", `${dBR(data)} às ${hora}`, "agenda");
      this.notificar(id, "Consulta agendada", `${nomeServico(this, s)} com ${p.nome} em ${dBR(data)} às ${hora}. A clínica confirma pelo WhatsApp.`, "consultas");
      this.audit(u, "consulta_agendada", { tipo: "appointment", id: aid, paciente: id });
      return { ok: true, id: aid };
    }
    const mc = rota.match(/^\/paciente\/consultas\/([^/]+)\/(cancelar|reagendar|confirmar)$/);
    if (mc && met === "POST") {
      const a = this.um("SELECT * FROM appointments WHERE id=? AND patient_id=?", mc[1], id);
      if (!a) { this.audit(u, "consulta_negada", { tipo: "appointment", id: isId(mc[1]) ? mc[1] : null, resultado: "negado" }); falha("nao_encontrado", 404); }
      if (!ABERTAS.includes(a.status) || (mc[2] === "confirmar" && a.status === "reagendamento_solicitado")) falha("dados_invalidos", 400, "Esta consulta não pode mais ser alterada.");
      const novo = { cancelar: "cancelada", reagendar: "reagendamento_solicitado", confirmar: "confirmada" }[mc[2]];
      if (b.motivo) this.run("UPDATE appointments SET notes=TRIM(COALESCE(notes,'') || ?) WHERE id=?", `\n[Paciente] ${txt(b.motivo, 200)}`, a.id);
      mudarSituacao(this, u, a, novo, { motivo: txt(b.motivo, 200) });
      this.notificar(a.professional_id, { cancelada: "Consulta cancelada pelo paciente", reagendamento_solicitado: "Paciente pediu reagendamento", confirmada: "Paciente confirmou presença" }[novo], `${dBR(a.date)} às ${a.time}`, "agenda");
      this.audit(u, { cancelada: "consulta_cancelada", reagendamento_solicitado: "reagendamento_solicitado", confirmada: "presenca_confirmada" }[novo], { tipo: "appointment", id: a.id, paciente: id });
      return { ok: true };
    }
    if (rota === "/paciente/historico" && met === "GET") {
      const encs = this.q("SELECT * FROM encounters WHERE patient_id=? AND status='finalizado' ORDER BY date DESC, time DESC", id);
      return { historico: encs.map(e => {
        const p = this.prof(e.professional_id), rec = this.um("SELECT patient_summary FROM clinical_records WHERE encounter_id=?", e.id);
        const m = e.released_to_patient ? this.um("SELECT weight peso, height altura, body_fat gordura, lean_mass massa_magra, waist cintura, hip quadril FROM measurements WHERE encounter_id=?", e.id) : null;
        return { id: e.id, data: e.date, hora: e.time, servico: SERVICOS[e.service]?.nome || e.service, profissional: p?.nome, especialidade: p?.especialidade, foto: p?.foto,
          liberado: Boolean(e.released_to_patient), orientacoes: e.released_to_patient ? rec?.patient_summary || "" : "", medidas: m,
          documentos: this.docsPublicos(this.q("SELECT * FROM documents WHERE encounter_id=? AND patient_id=? AND visibility='paciente' AND removed_at IS NULL", e.id, id)) };
      }), medidas: this.q(`SELECT m.date data, m.weight peso, m.body_fat gordura, m.lean_mass massa_magra, m.waist cintura FROM measurements m JOIN encounters e ON e.id=m.encounter_id
          WHERE m.patient_id=? AND e.released_to_patient=1 ORDER BY m.date`, id) };
    }
    if (rota === "/paciente/documentos" && met === "GET")
      return { documentos: this.docsPublicos(this.q("SELECT * FROM documents WHERE patient_id=? AND visibility='paciente' AND removed_at IS NULL ORDER BY created_at DESC", id)) };
    if (rota === "/paciente/profissionais" && met === "GET") return { profissionais: meusProfs() };
    if (rota === "/paciente/acessos" && met === "GET")
      return { acessos: this.q(`SELECT at, action, actor_id, actor_role FROM audit_logs WHERE patient_id=? AND actor_role IN ('professional','admin') ORDER BY id DESC LIMIT 100`, id)
        .map(r => ({ quando: r.at, acao: r.action, quem: r.actor_role === "admin" ? "Administração da clínica" : (this.prof(r.actor_id)?.nome || "Profissional"), cargo: r.actor_role === "professional" ? this.prof(r.actor_id)?.especialidade || "" : "" })) };
    if (rota === "/paciente/consentimentos" && met === "GET")
      return { consentimentos: this.q("SELECT type tipo, version versao, granted_at em, revoked_at revogado, details origem FROM consents WHERE user_id=? ORDER BY granted_at DESC", id) };
    if (rota === "/paciente/exportar" && met === "GET") {
      this.audit(u, "dados_exportados", { tipo: "user", id, paciente: id });
      const h = await this.paciente(u, "/paciente/historico", "GET");
      return { gerado_em: agora(), controlador: "Clínica Corpus · Nutrição Avançada · CNPJ 47.794.223/0001-31", cadastro: perfil(),
        consultas: (await this.paciente(u, "/paciente/consultas", "GET")).consultas.map(({ foto, ...r }) => r), atendimentos: h.historico.map(({ foto, ...r }) => r),
        consentimentos: (await this.paciente(u, "/paciente/consentimentos", "GET")).consentimentos,
        preConsultas: this.q("SELECT a.date data, a.time hora, p.goal objetivo, p.medications medicamentos, p.brings_exams exames, p.notes observacoes, p.extra complemento, p.updated_at em FROM pre_checkins p JOIN appointments a ON a.id=p.appointment_id WHERE a.patient_id=? AND p.filled_at IS NOT NULL", id)
          .map(r => ({ ...r, complemento: r.complemento ? JSON.parse(r.complemento) : null })),
        mensagens: chatParaExportar(this, id) };
    }
    if (rota === "/paciente/exclusao" && met === "POST") {
      this.run("UPDATE patient_profiles SET deletion_requested_at=? WHERE user_id=?", agora(), id);
      for (const a of this.admins()) this.notificar(a.id, "Pedido de exclusão de dados (LGPD)", this.nomePaciente(id), "pacientes");
      this.audit(u, "exclusao_solicitada", { tipo: "user", id, paciente: id });
      return { ok: true };
    }
    falha("nao_encontrado", 404);
  }

  // ============================================================== PROFISSIONAL
  vinculado(profId, pac) { return Boolean(this.um("SELECT 1 FROM patient_professional_relationships WHERE professional_id=? AND patient_id=? AND status='ativo'", profId, pac)); }
  temAgendamento(profId, pac) { return Boolean(this.um("SELECT 1 FROM appointments WHERE professional_id=? AND patient_id=? AND status<>'cancelada'", profId, pac)); }
  compartilhadoCom(encId, profId) { return Boolean(this.um("SELECT 1 FROM record_shares WHERE encounter_id=? AND to_professional=? AND revoked_at IS NULL", encId, profId)); }
  temCompartilhamento(profId, pac) { return Boolean(this.um("SELECT 1 FROM record_shares s JOIN encounters e ON e.id=s.encounter_id WHERE s.to_professional=? AND e.patient_id=? AND s.revoked_at IS NULL", profId, pac)); }
  acessoPaciente(u, pac) {
    const ok = isId(pac) && this.um("SELECT 1 FROM patient_profiles WHERE user_id=?", pac) && (this.vinculado(u.id, pac) || this.temAgendamento(u.id, pac) || this.temCompartilhamento(u.id, pac));
    if (!ok) { this.audit(u, "prontuario_acesso_negado", { tipo: "patient", id: isId(pac) ? pac : null, paciente: isId(pac) && this.um("SELECT 1 FROM patient_profiles WHERE user_id=?", pac) ? pac : null, resultado: "negado" }); falha("proibido", 403); }
  }
  meuEncontro(u, encId, { escrita = false } = {}) {
    const e = isId(encId) ? this.um("SELECT * FROM encounters WHERE id=?", encId) : null;
    if (e && e.professional_id === u.id) return e;
    if (e && !escrita && this.compartilhadoCom(e.id, u.id)) return e;
    this.audit(u, "atendimento_acesso_negado", { tipo: "encounter", id: e ? e.id : null, paciente: e?.patient_id || null, resultado: "negado" });
    falha("proibido", 403);
  }
  encontroCompleto(e, u) {
    const rec = this.um("SELECT * FROM clinical_records WHERE encounter_id=?", e.id);
    const meu = e.professional_id === u.id;
    return { id: e.id, paciente_id: e.patient_id, paciente: this.nomePaciente(e.patient_id), data: e.date, hora: e.time, servico: e.service, servicoNome: SERVICOS[e.service]?.nome || e.service,
      status: e.status, liberado: Boolean(e.released_to_patient), finalizadoEm: e.finalized_at, criadoEm: e.created_at, meu,
      autor: meu ? null : this.prof(e.professional_id)?.nome,
      modelo: rec?.template, dados: rec ? JSON.parse(rec.data) : {}, resumoPaciente: rec?.patient_summary || "", confidencial: Boolean(rec?.confidential),
      adendos: rec ? this.q("SELECT text, created_at, author_id FROM clinical_record_addenda WHERE record_id=? ORDER BY created_at", rec.id).map(a => ({ texto: a.text, em: a.created_at, autor: this.prof(a.author_id)?.nome })) : [],
      documentos: this.docsPublicos(this.q("SELECT * FROM documents WHERE encounter_id=? AND removed_at IS NULL", e.id)),
      compartilhamentos: meu ? this.q("SELECT id, to_professional, justification, created_at, revoked_at FROM record_shares WHERE encounter_id=?", e.id).map(s => ({ id: s.id, para: this.prof(s.to_professional)?.nome, justificativa: s.justification, em: s.created_at, revogado: s.revoked_at })) : [] };
  }
  validarRegistro(modelo, dados) {
    const out = {};
    for (const sec of MODELOS[modelo].secoes) for (const c of sec.campos) {
      const v = dados?.[c.id];
      if (v == null || v === "") continue;
      if (c.tipo === "numero") { const n = num(v, c.min, c.max); if (Number.isNaN(n)) falha("dados_invalidos", 400, `Valor inválido em "${c.rotulo}".`); if (n != null) out[c.id] = n; }
      else if (c.tipo === "data") { if (!dataOk(String(v))) falha("dados_invalidos", 400, `Data inválida em "${c.rotulo}".`); out[c.id] = String(v); }
      else out[c.id] = txt(v, c.tipo === "area" ? 8000 : 300);
    }
    return out;
  }

  async profissional(u, rota, met, b, url, request, origem) {
    const eu = this.prof(u.id);
    if (rota.startsWith("/prof/instrumentos/")) return instrumentosApi(this, u, rota, met, b, falha);
    if (rota.startsWith("/prof/chat")) { const r = appProfissional(this, u, rota, met, b, falha); if (r !== undefined) return r; falha("nao_encontrado", 404); }
    if (/^\/prof\/ia(\/|$)/.test(rota)) { const r = await nutriIaApi(this, this.env, u, rota, met, b, falha); if (r !== undefined) return r; falha("nao_encontrado", 404); }
    if (rota.startsWith("/prof/painel-clinico")) { const r = painelNutriApi(this, u, rota, met, url, falha); if (r !== undefined) return r; falha("nao_encontrado", 404); }
    if (/^\/prof\/(nutri|biblioteca|diario|relatorios|financeiro|agenda\/ical)(\/|$)/.test(rota)) {
      const r = await nutriProfissional(this, u, rota, met, b, url, falha);
      if (r !== undefined) return r;
      falha("nao_encontrado", 404);
    }
    const pacientePub = pid => {
      const p = this.um("SELECT * FROM patient_profiles WHERE user_id=?", pid), usr = this.um("SELECT status, email FROM users WHERE id=?", pid);
      return { id: pid, nome: p.full_name, nascimento: p.birth_date, telefone: p.phone, sexo: p.sex || "", email: usr.email || "", temAcesso: usr.status === "active", semConta: usr.status === "no_access",
        menor: Boolean(p.is_minor), responsavel: p.is_minor ? { nome: p.guardian_name, parentesco: p.guardian_relationship, telefone: p.guardian_phone } : null, codigo: pid.slice(0, 8).toUpperCase(), foto: this.temFoto(pid) };
    };
    const consultaProf = a => ({ id: a.id, data: a.date, hora: a.time, duracao: a.duration_min, servico: a.service, servicoNome: SERVICOS[a.service]?.nome || a.service, status: a.status,
      notas: a.notes || "", paciente_id: a.patient_id, paciente: a.patient_id ? this.nomePaciente(a.patient_id) : a.guest_name,
      telefone: a.patient_id ? this.um("SELECT phone FROM patient_profiles WHERE user_id=?", a.patient_id)?.phone : a.guest_phone,
      convidado: !a.patient_id, origem: a.source, pacienteFoto: a.patient_id ? this.temFoto(a.patient_id) : null, atendimento: this.um("SELECT id, status FROM encounters WHERE appointment_id=?", a.id) });

    if (rota === "/prof/painel" && met === "GET") {
      const hoje = hojeBR();
      const deHoje = this.q("SELECT * FROM appointments WHERE professional_id=? AND date=? AND status<>'cancelada' ORDER BY time", u.id, hoje).map(consultaProf);
      return { profissional: eu, hoje, indicadores: {
          consultasHoje: deHoje.length,
          proximos: this.um("SELECT COUNT(*) n FROM appointments WHERE professional_id=? AND date>? AND date<=? AND status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado')", u.id, hoje, hojeBR(7)).n,
          pacientesAtendidos: this.um("SELECT COUNT(*) n FROM patient_professional_relationships WHERE professional_id=?", u.id).n,
          pendentes: this.um("SELECT COUNT(*) n FROM encounters WHERE professional_id=? AND status='rascunho'", u.id).n },
        agendaHoje: deHoje,
        proximas: this.q("SELECT * FROM appointments WHERE professional_id=? AND date>? AND status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado') ORDER BY date, time LIMIT 8", u.id, hoje).map(consultaProf),
        rascunhos: this.q("SELECT id, patient_id, date, service FROM encounters WHERE professional_id=? AND status='rascunho' ORDER BY date DESC LIMIT 10", u.id).map(e => ({ id: e.id, paciente: this.nomePaciente(e.patient_id), data: e.date, servico: SERVICOS[e.service]?.nome || e.service })),
        naoLidas: this.um("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read_at IS NULL", u.id).n };
    }
    if (rota === "/prof/agenda" && met === "GET") {
      const de = url.searchParams.get("de"), ate = url.searchParams.get("ate");
      if (!dataOk(de) || !dataOk(ate) || ate < de) falha("dados_invalidos");
      return { consultas: this.q("SELECT * FROM appointments WHERE professional_id=? AND date BETWEEN ? AND ? ORDER BY date, time", u.id, de, ate).map(consultaProf) };
    }
    if (rota === "/prof/agenda" && met === "POST") {
      this.pode(u, "agenda.editar");
      const data = txt(b.data, 10), hora = txt(b.hora, 5), s = b.servico;
      if (!dataOk(data) || !horaOk(hora) || !eu.servicos.includes(s)) falha("dados_invalidos");
      if (b.paciente_id) this.acessoPaciente(u, b.paciente_id);
      const nome = txt(b.nome, 100), tel = txt(b.telefone, 30).replace(/\D/g, "");
      if (!b.paciente_id && (nome.length < 3 || !telOk(tel))) falha("dados_invalidos", 400, "Informe o paciente (nome e telefone).");
      const { id: aid } = criarConsulta(this, u, { profId: u.id, pacienteId: b.paciente_id || null, nome, telefone: tel, data, hora, servico: s, notas: txt(b.notas, 300) || null,
        canal: "profissional", status: "confirmada", foraDoHorario: true });
      if (b.paciente_id) this.notificar(b.paciente_id, "Consulta marcada", `${SERVICOS[s].nome} com ${eu.nome} em ${dBR(data)} às ${hora}`, "consultas");
      this.audit(u, "consulta_criada", { tipo: "appointment", id: aid, paciente: b.paciente_id || null });
      return { ok: true, id: aid };
    }
    const ms = rota.match(/^\/prof\/agenda\/([^/]+)\/status$/);
    if (ms && met === "POST") {
      const a = this.um("SELECT * FROM appointments WHERE id=?", ms[1]);
      if (!a || a.professional_id !== u.id) { this.audit(u, "agenda_alheia_negada", { tipo: "appointment", id: a ? a.id : null, resultado: "negado" }); falha("proibido", 403); }
      if (a.status === "realizada") falha("dados_invalidos", 400, "Consulta já realizada.");
      mudarSituacao(this, u, a, String(b.status || ""), { motivo: txt(b.motivo, 200) });
      if (a.patient_id) this.notificar(a.patient_id, b.status === "confirmada" ? "Consulta confirmada" : b.status === "cancelada" ? "Consulta cancelada" : "Consulta atualizada", `${dBR(a.date)} às ${a.time}`, "consultas");
      this.audit(u, "consulta_status_" + b.status, { tipo: "appointment", id: a.id, paciente: a.patient_id });
      return { ok: true };
    }

    if (rota === "/prof/pacientes" && met === "GET") {
      const q = semAcento(txt(url.searchParams.get("q"), 80)), per = Number(url.searchParams.get("periodo") || 0), st = url.searchParams.get("status") || "";
      const hoje = hojeBR();
      let rows = this.q(`SELECT r.patient_id, r.status rel, r.since,
          (SELECT MAX(date) FROM encounters e WHERE e.patient_id=r.patient_id AND e.professional_id=r.professional_id) ultimo,
          (SELECT COUNT(*) FROM encounters e WHERE e.patient_id=r.patient_id AND e.professional_id=r.professional_id) total,
          (SELECT MIN(date || ' ' || time) FROM appointments a WHERE a.patient_id=r.patient_id AND a.professional_id=r.professional_id AND a.date>=? AND a.status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado')) proxima
        FROM patient_professional_relationships r WHERE r.professional_id=?`, hoje, u.id)
        .map(r => { const p = this.um("SELECT full_name, birth_date FROM patient_profiles WHERE user_id=?", r.patient_id), alg = this.um("SELECT allergies FROM patient_health WHERE user_id=?", r.patient_id)?.allergies;
          const ativo = r.ultimo && (Date.parse(hoje) - Date.parse(r.ultimo)) / 864e5 <= 180;
          return { id: r.patient_id, nome: p.full_name, nascimento: p.birth_date, ultimo: r.ultimo, total: r.total, proxima: r.proxima, alergias: Boolean(alg), foto: this.temFoto(r.patient_id), status: r.rel === "encerrado" ? "encerrado" : ativo || r.proxima ? "ativo" : "inativo" }; });
      if (q) rows = rows.filter(r => semAcento(r.nome).includes(q));
      if (per > 0) rows = rows.filter(r => r.ultimo && (Date.parse(hoje) - Date.parse(r.ultimo)) / 864e5 <= per);
      if (st) rows = rows.filter(r => r.status === st);
      rows.sort((a, b) => String(b.ultimo || "").localeCompare(String(a.ultimo || "")) || a.nome.localeCompare(b.nome));
      const compart = this.q("SELECT DISTINCT e.patient_id FROM record_shares s JOIN encounters e ON e.id=s.encounter_id WHERE s.to_professional=? AND s.revoked_at IS NULL", u.id)
        .filter(r => !rows.some(x => x.id === r.patient_id)).map(r => ({ id: r.patient_id, nome: this.nomePaciente(r.patient_id) }));
      return { pacientes: rows, compartilhados: compart };
    }
    if (rota === "/prof/pacientes/buscar" && met === "POST") {
      this.limite("busca:" + u.id, 30, 15 * 60e3);
      const t = txt(b.termo, 200).toLowerCase(), dig = t.replace(/\D/g, "");
      if (!emailOk(t) && !telOk(dig)) falha("dados_invalidos", 400, "Digite o e-mail, o CPF ou o telefone completo do paciente.");
      let ids = [];
      if (emailOk(t)) ids = this.q("SELECT id FROM users WHERE email=? AND role='patient'", t).map(r => r.id);
      else {
        if (dig.length === 11 && cpfOk(dig)) ids = this.q("SELECT user_id id FROM patient_profiles WHERE cpf=?", dig).map(r => r.id);
        if (!ids.length) ids = this.q("SELECT user_id id FROM patient_profiles WHERE phone IN (?,?)", dig, dig.startsWith("55") ? dig.slice(2) : "55" + dig).map(r => r.id);
      }
      this.audit(u, "busca_paciente", { resultado: ids.length ? "encontrado" : "vazio" });
      return { resultados: ids.slice(0, 5).map(id => { const p = this.um("SELECT full_name, birth_date, phone FROM patient_profiles WHERE user_id=?", id);
        return { id, nome: p.full_name, nascimento: p.birth_date, telefoneFinal: String(p.phone || "").slice(-4), vinculado: this.vinculado(u.id, id) }; }) };
    }
    if (rota === "/prof/pacientes" && met === "POST") {
      this.pode(u, "pacientes.cadastrar");
      const d = this.validarCadastro(b, { exigeEmail: false });
      if (b.autorizado !== true) falha("consentimento", 400, "Confirme que o paciente (ou o responsável) autorizou o cadastro.");
      if (d.email && this.um("SELECT 1 FROM users WHERE email=?", d.email)) falha("email_usado", 409, "Já existe cadastro com este e-mail. Use a busca.");
      if (d.cpf && this.um("SELECT 1 FROM patient_profiles WHERE cpf=?", d.cpf)) falha("dados_invalidos", 409, "Já existe cadastro com este CPF. Use a busca.");
      const id = uid();
      this.run("INSERT INTO users(id,role,email,password_hash,status,created_at) VALUES(?,?,?,NULL,'no_access',?)", id, "patient", d.email || null, agora());
      this.gravarPaciente(id, d, u.id);
      this.run("INSERT INTO consents VALUES(?,?,?,?,?,?,NULL,?)", uid(), id, "cadastro_presencial", TERMO_VERSAO, u.id, agora(), d.menor ? "autorizado pelo responsável legal" : "autorizado pelo paciente");
      this.audit(u, "paciente_cadastrado", { tipo: "user", id, paciente: id });
      return { ok: true, id };
    }
    const mp = rota.match(/^\/prof\/pacientes\/([^/]+)(\/convite)?$/);
    if (mp && met === "GET" && !mp[2]) {
      const pac = mp[1]; this.acessoPaciente(u, pac);
      const s = this.um("SELECT * FROM patient_health WHERE user_id=?", pac) || {};
      this.audit(u, "prontuario_visualizado", { tipo: "patient", id: pac, paciente: pac });
      const meus = this.q("SELECT * FROM encounters WHERE patient_id=? AND professional_id=? ORDER BY date DESC, time DESC", pac, u.id);
      const compart = this.q("SELECT e.* FROM encounters e JOIN record_shares s ON s.encounter_id=e.id WHERE e.patient_id=? AND s.to_professional=? AND s.revoked_at IS NULL ORDER BY e.date DESC", pac, u.id);
      return { paciente: pacientePub(pac), vinculado: this.vinculado(u.id, pac),
        saude: { objetivo: s.objective || "", alergias: s.allergies || "", medicamentos: s.medications || "", condicoes: s.conditions || "", contato_emergencia: s.emergency_contact || "" },
        atendimentos: meus.map(e => ({ id: e.id, data: e.date, hora: e.time, servicoNome: SERVICOS[e.service]?.nome || e.service, status: e.status, liberado: Boolean(e.released_to_patient),
          adendos: this.um("SELECT COUNT(*) n FROM clinical_record_addenda a JOIN clinical_records r ON r.id=a.record_id WHERE r.encounter_id=?", e.id).n })),
        compartilhados: compart.map(e => ({ id: e.id, data: e.date, servicoNome: SERVICOS[e.service]?.nome || e.service, autor: this.prof(e.professional_id)?.nome })),
        consultas: this.q("SELECT * FROM appointments WHERE patient_id=? AND professional_id=? ORDER BY date DESC, time DESC", pac, u.id).map(consultaProf),
        medidas: this.q("SELECT date data, weight peso, height altura, body_fat gordura, lean_mass massa_magra, waist cintura, hip quadril FROM measurements WHERE patient_id=? AND professional_id=? ORDER BY date", pac, u.id),
        documentos: this.docsPublicos(this.q("SELECT * FROM documents WHERE patient_id=? AND uploaded_by=? AND removed_at IS NULL ORDER BY created_at DESC", pac, u.id)) };
    }
    if (mp && mp[2] && met === "POST") {
      const pac = mp[1]; this.acessoPaciente(u, pac);
      if (!this.vinculado(u.id, pac)) falha("proibido", 403, "Registre um atendimento antes de gerar o acesso.");
      if (this.um("SELECT status FROM users WHERE id=?", pac).status !== "no_access") falha("dados_invalidos", 400, "Este paciente já tem conta. Para nova senha, ele usa \"Esqueci minha senha\" ou pede à administração.");
      const tok = await this.emitirToken(pac, "invite", 72, u.id);
      this.audit(u, "convite_paciente_gerado", { tipo: "user", id: pac, paciente: pac });
      return { link: this.link(origem, "/clinica/paciente/primeiro-acesso/", tok), validade: "72 horas" };
    }

    // ----- atendimentos e prontuário
    if (rota === "/prof/atendimentos" && met === "GET") {
      const st = url.searchParams.get("status");
      const filtro = st === "rascunho" || st === "finalizado" ? st : null;
      return { atendimentos: this.q(`SELECT * FROM encounters WHERE professional_id=? AND (? IS NULL OR status=?) ORDER BY date DESC, time DESC LIMIT 300`, u.id, filtro, filtro)
        .map(e => ({ id: e.id, paciente_id: e.patient_id, paciente: this.nomePaciente(e.patient_id), data: e.date, hora: e.time, servicoNome: SERVICOS[e.service]?.nome || e.service, status: e.status, liberado: Boolean(e.released_to_patient) })) };
    }
    if (rota === "/prof/atendimentos" && met === "POST") {
      const pac = b.paciente_id, data = txt(b.data, 10), hora = txt(b.hora, 5) || null, s = b.servico;
      if (!isId(pac) || !this.um("SELECT 1 FROM patient_profiles WHERE user_id=?", pac)) falha("dados_invalidos", 400, "Escolha o paciente.");
      // Sem vínculo e sem agendamento, só com identidade confirmada após busca exata
      if (!this.vinculado(u.id, pac) && !this.temAgendamento(u.id, pac) && b.identidadeConfirmada !== true) { this.audit(u, "atendimento_sem_confirmacao", { paciente: pac, resultado: "negado" }); falha("proibido", 403, "Confirme a identidade do paciente."); }
      if (!dataOk(data) || data > hojeBR() || (hora && !horaOk(hora)) || !eu.servicos.includes(s)) falha("dados_invalidos", 400, "Confira data (não pode ser futura), horário e tipo de atendimento.");
      let ag = null;
      if (b.consulta_id) {
        ag = this.um("SELECT * FROM appointments WHERE id=? AND professional_id=?", b.consulta_id, u.id);
        if (!ag) falha("proibido", 403);
        if (ag.patient_id && ag.patient_id !== pac) falha("dados_invalidos");
        if (this.um("SELECT 1 FROM encounters WHERE appointment_id=?", ag.id)) falha("dados_invalidos", 400, "Esta consulta já tem atendimento registrado.");
        if (!ag.patient_id) this.run("UPDATE appointments SET patient_id=? WHERE id=?", pac, ag.id);
      }
      const id = uid(), modelo = eu.disciplina === "psicanalise" ? "psicanalise" : "nutricao";
      this.run("INSERT INTO encounters(id,patient_id,professional_id,appointment_id,date,time,service,status,created_at) VALUES(?,?,?,?,?,?,?,'rascunho',?)", id, pac, u.id, ag?.id || null, data, hora, s, agora());
      this.run("INSERT INTO clinical_records VALUES(?,?,?,?,?,?,?,?)", uid(), id, modelo, "{}", null, MODELOS[modelo].confidencial ? 1 : 0, agora(), agora());
      this.run("INSERT OR IGNORE INTO patient_professional_relationships VALUES(?,?,'ativo',?)", pac, u.id, agora());
      this.audit(u, "atendimento_criado", { tipo: "encounter", id, paciente: pac });
      return { ok: true, id };
    }
    const ma = rota.match(/^\/prof\/atendimentos\/([^/]+)(?:\/(finalizar|adendo|liberar|compartilhar|revogar))?$/);
    if (ma) {
      const acao = ma[2] || "";
      if (met === "GET" && !acao) { const e = this.meuEncontro(u, ma[1]); this.audit(u, "registro_clinico_visualizado", { tipo: "encounter", id: e.id, paciente: e.patient_id }); return { atendimento: this.encontroCompleto(e, u) }; }
      const e = this.meuEncontro(u, ma[1], { escrita: true });
      const rec = this.um("SELECT * FROM clinical_records WHERE encounter_id=?", e.id);
      if (met === "PUT" && !acao) {
        if (e.status !== "rascunho") { this.audit(u, "sobrescrita_bloqueada", { tipo: "encounter", id: e.id, paciente: e.patient_id, resultado: "negado" }); falha("finalizado", 409); }
        const dados = this.validarRegistro(rec.template, b.dados || {});
        this.run("UPDATE clinical_records SET data=?, patient_summary=?, updated_at=? WHERE id=?", JSON.stringify(dados), txt(b.resumoPaciente, 4000) || null, agora(), rec.id);
        if (typeof b.liberar === "boolean") this.run("UPDATE encounters SET released_to_patient=? WHERE id=?", b.liberar ? 1 : 0, e.id);
        this.audit(u, "rascunho_salvo", { tipo: "encounter", id: e.id, paciente: e.patient_id });
        return { ok: true };
      }
      if (met === "POST" && acao === "finalizar") {
        if (e.status !== "rascunho") falha("finalizado", 409);
        const dados = JSON.parse(rec.data);
        if (!Object.keys(dados).length) falha("dados_invalidos", 400, "Preencha o registro antes de finalizar.");
        this.run("UPDATE encounters SET status='finalizado', finalized_at=? WHERE id=?", agora(), e.id);
        if (rec.template === "nutricao" && ["peso", "altura", "gordura", "massa_magra", "cintura", "quadril"].some(k => dados[k] != null))
          this.run("INSERT INTO measurements VALUES(?,?,?,?,?,?,?,?,?,?,?)", uid(), e.patient_id, e.id, u.id, e.date, dados.peso ?? null, dados.altura ?? null, dados.gordura ?? null, dados.massa_magra ?? null, dados.cintura ?? null, dados.quadril ?? null);
        if (e.appointment_id) {
          const ap = this.um("SELECT status FROM appointments WHERE id=?", e.appointment_id);
          this.run("UPDATE appointments SET status='realizada', version=version+1, updated_at=?, updated_by=? WHERE id=?", agora(), u.id, e.appointment_id);
          if (ap && ap.status !== "realizada") historico(this, u, e.appointment_id, "situacao", { de: ap.status, para: "realizada", motivo: "atendimento finalizado" });
        }
        if (e.released_to_patient) this.notificar(e.patient_id, "Novas informações do seu atendimento", `${eu.nome} liberou orientações do atendimento de ${dBR(e.date)}.`, "historico");
        this.audit(u, "atendimento_finalizado", { tipo: "encounter", id: e.id, paciente: e.patient_id });
        return { ok: true };
      }
      if (met === "POST" && acao === "adendo") {
        if (e.status !== "finalizado") falha("dados_invalidos", 400, "Rascunhos podem ser editados diretamente.");
        const t = txt(b.texto, 8000); if (t.length < 3) falha("dados_invalidos", 400, "Escreva o adendo.");
        this.run("INSERT INTO clinical_record_addenda VALUES(?,?,?,?,?)", uid(), rec.id, u.id, t, agora());
        this.audit(u, "adendo_registrado", { tipo: "encounter", id: e.id, paciente: e.patient_id });
        return { ok: true };
      }
      if (met === "POST" && acao === "liberar") {
        const lib = b.liberar === true;
        this.run("UPDATE encounters SET released_to_patient=? WHERE id=?", lib ? 1 : 0, e.id);
        if (lib && e.status === "finalizado") this.notificar(e.patient_id, "Novas informações do seu atendimento", `${eu.nome} liberou informações do atendimento de ${dBR(e.date)}.`, "historico");
        this.audit(u, lib ? "liberado_ao_paciente" : "liberacao_revogada", { tipo: "encounter", id: e.id, paciente: e.patient_id });
        return { ok: true };
      }
      if (met === "POST" && acao === "compartilhar") {
        this.pode(u, "compartilhar.registros");
        if (rec.confidential) falha("proibido", 403, "Registros confidenciais de psicanálise não são compartilhados por este canal.");
        if (e.status !== "finalizado") falha("dados_invalidos", 400, "Finalize o atendimento antes de compartilhar.");
        const para = isId(b.para) ? this.prof(b.para) : null;
        if (!para || para.id === u.id || para.status !== "active") falha("dados_invalidos", 400, "Escolha o profissional.");
        const just = txt(b.justificativa, 600);
        if (just.length < 10 || b.autorizado !== true) falha("dados_invalidos", 400, "Informe a justificativa assistencial e confirme a autorização do paciente.");
        if (this.compartilhadoCom(e.id, para.id)) falha("dados_invalidos", 400, "Já compartilhado com este profissional.");
        const sid = uid();
        this.run("INSERT INTO record_shares VALUES(?,?,?,?,?,1,?,NULL)", sid, e.id, u.id, para.id, just, agora());
        this.notificar(para.id, "Atendimento compartilhado com você", `${eu.nome} compartilhou um atendimento de ${this.nomePaciente(e.patient_id)}.`, "pacientes");
        this.audit(u, "registro_compartilhado", { tipo: "record_share", id: sid, paciente: e.patient_id });
        return { ok: true };
      }
      if (met === "POST" && acao === "revogar") {
        const s = this.um("SELECT * FROM record_shares WHERE id=? AND encounter_id=? AND from_professional=?", String(b.compartilhamento || ""), e.id, u.id); if (!s) falha("nao_encontrado", 404);
        this.run("UPDATE record_shares SET revoked_at=? WHERE id=?", agora(), s.id);
        this.audit(u, "compartilhamento_revogado", { tipo: "record_share", id: s.id, paciente: e.patient_id });
        return { ok: true };
      }
      falha("nao_encontrado", 404);
    }

    // ----- documentos
    if (rota === "/prof/documentos" && met === "GET")
      return { documentos: this.q("SELECT * FROM documents WHERE uploaded_by=? AND removed_at IS NULL ORDER BY created_at DESC LIMIT 300", u.id)
        .map(d => ({ ...this.docsPublicos([d])[0], paciente: this.nomePaciente(d.patient_id), paciente_id: d.patient_id })) };
    if (rota === "/prof/documentos" && met === "POST") {
      this.pode(u, "documentos.enviar");
      this.limite("up:" + u.id, 40, 60 * 60e3);
      const pac = request.headers.get("x-paciente") || "", enc0 = request.headers.get("x-atendimento") || null;
      let titulo = ""; try { titulo = txt(decodeURIComponent(request.headers.get("x-titulo") || ""), 120); } catch { falha("dados_invalidos"); }
      const vis = request.headers.get("x-visibilidade") === "paciente" ? "paciente" : "privado";
      const cat = CATEGORIAS_DOC[request.headers.get("x-categoria")] ? request.headers.get("x-categoria") : "documentos";
      const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      this.acessoPaciente(u, pac);
      if (!this.vinculado(u.id, pac)) falha("proibido", 403, "Registre um atendimento com o paciente antes de enviar documentos.");
      if (enc0) { const e = this.meuEncontro(u, enc0, { escrita: true }); if (e.patient_id !== pac) falha("dados_invalidos"); }
      if (!DOC_TIPOS[mime]) falha("dados_invalidos", 415, "Tipo de arquivo não permitido. Envie PDF, JPG, PNG ou WEBP.");
      if (titulo.length < 2) falha("dados_invalidos", 400, "Dê um título ao documento.");
      if (Number(request.headers.get("content-length") || 0) > DOC_MAX) falha("dados_invalidos", 413, "Arquivo acima de 8 MB.");
      const buf = new Uint8Array(await request.arrayBuffer());
      if (!buf.length || buf.length > DOC_MAX) falha("dados_invalidos", 413, "Arquivo vazio ou acima de 8 MB.");
      const s = [...buf.slice(0, 12)], asc = (i, j) => String.fromCharCode(...s.slice(i, j));
      const assinatura = { "application/pdf": () => asc(0, 5) === "%PDF-", "image/jpeg": () => s[0] === 0xFF && s[1] === 0xD8 && s[2] === 0xFF,
        "image/png": () => s[0] === 0x89 && asc(1, 4) === "PNG", "image/webp": () => asc(0, 4) === "RIFF" && asc(8, 12) === "WEBP" };
      if (!assinatura[mime]()) { this.audit(u, "upload_rejeitado", { paciente: pac, resultado: "negado" }); falha("dados_invalidos", 415, "O conteúdo do arquivo não corresponde ao tipo informado."); }
      const id = uid();
      this.run("INSERT INTO documents(id,patient_id,uploaded_by,encounter_id,title,filename,mime,size,sha256,visibility,created_at,removed_at,category) VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,?)",
        id, pac, u.id, enc0, titulo, "arquivo." + DOC_TIPOS[mime], mime, buf.length, await hex(buf), vis, agora(), cat);
      for (let i = 0, k = 0; i < buf.length; i += CHUNK, k++) this.run("INSERT INTO document_chunks VALUES(?,?,?)", id, k, buf.slice(i, i + CHUNK));
      if (vis === "paciente") this.notificar(pac, "Novo documento disponível", `${eu.nome} enviou: ${titulo}`, "documentos");
      this.audit(u, "documento_enviado", { tipo: "document", id, paciente: pac });
      return { ok: true, id };
    }
    const md = rota.match(/^\/prof\/documentos\/([^/]+)\/(remover|visibilidade|categoria)$/);
    if (md && met === "POST") {
      const d = this.um("SELECT * FROM documents WHERE id=? AND uploaded_by=? AND removed_at IS NULL", md[1], u.id);
      if (!d) { this.audit(u, "documento_negado", { tipo: "document", resultado: "negado" }); falha("proibido", 403); }
      if (md[2] === "remover") { this.run("UPDATE documents SET removed_at=? WHERE id=?", agora(), d.id); this.run("DELETE FROM document_chunks WHERE document_id=?", d.id); }
      else if (md[2] === "categoria") { if (!CATEGORIAS_DOC[b.categoria]) falha("dados_invalidos", 400, "Categoria inválida."); this.run("UPDATE documents SET category=? WHERE id=?", b.categoria, d.id); }
      else {
        const v = b.visibilidade === "paciente" ? "paciente" : "privado";
        this.run("UPDATE documents SET visibility=? WHERE id=?", v, d.id);
        if (v === "paciente" && d.visibility !== "paciente") this.notificar(d.patient_id, "Novo documento disponível", `${eu.nome} liberou: ${d.title}`, "documentos");
      }
      this.audit(u, "documento_" + md[2], { tipo: "document", id: d.id, paciente: d.patient_id });
      return { ok: true };
    }
    if (rota === "/prof/colegas" && met === "GET")
      return { colegas: this.q("SELECT p.user_id FROM professional_profiles p JOIN users u ON u.id=p.user_id WHERE u.status='active' AND p.user_id<>?", u.id).map(r => { const p = this.prof(r.user_id); return { id: p.id, nome: p.nome, especialidade: p.especialidade }; }) };
    if (rota === "/prof/perfil" && met === "GET") return { perfil: eu, permissoesDescricao: PERMISSOES_PROF };
    falha("nao_encontrado", 404);
  }

  // ============================================================== ADMIN
  async admin(u, rota, met, b, url, origem) {
    const hoje = hojeBR();
    const pacienteAdm = r => ({ id: r.user_id, nome: r.full_name, email: r.email || "", telefone: r.phone, nascimento: r.birth_date, status: r.status, menor: Boolean(r.is_minor),
      responsavel: r.is_minor ? r.guardian_name : "", cpf: r.cpf ? "***." + r.cpf.slice(3, 6) + ".***-" + r.cpf.slice(9) : "", desde: r.created_at, ultimoAcesso: r.last_login_at,
      emailVerificado: Boolean(r.email_verified_at), exclusaoSolicitada: r.deletion_requested_at, origem: r.created_by === "proprio" ? "Cadastro online" : "Cadastro na clínica" });
    const SELPAC = "SELECT p.*, u.email, u.status, u.created_at, u.last_login_at, u.email_verified_at FROM patient_profiles p JOIN users u ON u.id=p.user_id";

    if (rota === "/admin/painel" && met === "GET") {
      const ini = new Date(hoje + "T12:00:00Z"); const dow = ini.getUTCDay();
      const seg = new Date(ini.getTime() - ((dow + 6) % 7) * 864e5).toISOString().slice(0, 10), dom = new Date(Date.parse(seg) + 6 * 864e5).toISOString().slice(0, 10);
      const c = (sql, ...a) => this.um(sql, ...a).n;
      return { hoje, indicadores: {
          pacientes: c("SELECT COUNT(*) n FROM users WHERE role='patient'"),
          profissionaisAtivos: c("SELECT COUNT(*) n FROM users WHERE role='professional' AND status='active'"),
          consultasHoje: c("SELECT COUNT(*) n FROM appointments WHERE date=? AND status<>'cancelada'", hoje),
          consultasSemana: c("SELECT COUNT(*) n FROM appointments WHERE date BETWEEN ? AND ? AND status<>'cancelada'", seg, dom),
          atendimentosRealizados: c("SELECT COUNT(*) n FROM encounters WHERE status='finalizado'"),
          agendamentosPendentes: c("SELECT COUNT(*) n FROM appointments WHERE date>=? AND status IN ('agendada','reagendamento_solicitado')", hoje),
          novosCadastros: c("SELECT COUNT(*) n FROM users WHERE role='patient' AND created_at>=?", new Date(Date.now() - 7 * 864e5).toISOString()),
          aguardandoAprovacao: c("SELECT COUNT(*) n FROM users WHERE role='patient' AND status IN ('pending_approval','pending_verification')"),
          pedidosExclusao: c("SELECT COUNT(*) n FROM patient_profiles WHERE deletion_requested_at IS NOT NULL") },
        semana: Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.parse(seg) + i * 864e5).toISOString().slice(0, 10); return { data: d, n: c("SELECT COUNT(*) n FROM appointments WHERE date=? AND status<>'cancelada'", d) }; }),
        porProfissional: this.q("SELECT user_id FROM professional_profiles ORDER BY rowid").map(r => { const p = this.prof(r.user_id); return { nome: p.nome, foto: p.foto, status: p.status,
          semana: c("SELECT COUNT(*) n FROM appointments WHERE professional_id=? AND date BETWEEN ? AND ? AND status<>'cancelada'", p.id, seg, dom),
          pacientes: c("SELECT COUNT(*) n FROM patient_professional_relationships WHERE professional_id=?", p.id) }; }),
        email: emailAtivo(this.env), naoLidas: c("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read_at IS NULL", u.id) };
    }
    if (rota === "/admin/pacientes" && met === "GET") {
      const q = semAcento(txt(url.searchParams.get("q"), 80)), st = url.searchParams.get("status") || "";
      let rows = this.q(SELPAC + " ORDER BY u.created_at DESC LIMIT 5000").map(pacienteAdm);
      if (q) { const dq = q.replace(/\D/g, ""); rows = rows.filter(r => semAcento(r.nome).includes(q) || r.email.includes(q) || (dq.length >= 4 && String(r.telefone).includes(dq))); }
      if (st === "exclusao") rows = rows.filter(r => r.exclusaoSolicitada); else if (st === "pendente") rows = rows.filter(r => r.status.startsWith("pending")); else if (st) rows = rows.filter(r => r.status === st);
      return { pacientes: rows.slice(0, 300), total: rows.length };
    }
    const mpa = rota.match(/^\/admin\/pacientes\/([^/]+)(?:\/(status|redefinir|exportar))?$/);
    if (mpa) {
      const r = this.um(SELPAC + " WHERE p.user_id=?", mpa[1]);
      if (!r) falha("nao_encontrado", 404);
      if (met === "GET" && !mpa[2]) {
        this.audit(u, "admin_cadastro_visualizado", { tipo: "patient", id: r.user_id, paciente: r.user_id });
        return { paciente: pacienteAdm(r),
          consentimentos: this.q("SELECT type tipo, version versao, granted_at em, revoked_at revogado, details origem FROM consents WHERE user_id=?", r.user_id),
          consultas: this.q("SELECT id, date data, time hora, service, status, professional_id FROM appointments WHERE patient_id=? ORDER BY date DESC LIMIT 50", r.user_id).map(a => ({ id: a.id, data: a.data, hora: a.hora, status: a.status, servico: SERVICOS[a.service]?.nome, profissional: this.prof(a.professional_id)?.nome })),
          profissionais: this.q("SELECT professional_id, since FROM patient_professional_relationships WHERE patient_id=?", r.user_id).map(x => ({ nome: this.prof(x.professional_id)?.nome, desde: x.since })),
          totalAtendimentos: this.um("SELECT COUNT(*) n FROM encounters WHERE patient_id=?", r.user_id).n };
      }
      if (met === "POST" && mpa[2] === "status") {
        const mapa = { aprovar: "active", suspender: "suspended", reativar: "active" };
        const novo = mapa[b.acao]; if (!novo) falha("dados_invalidos");
        if (b.acao === "aprovar" && !["pending_approval", "pending_verification"].includes(r.status)) falha("dados_invalidos", 400, "Este cadastro não está pendente.");
        if (b.acao === "reativar" && r.status !== "suspended") falha("dados_invalidos", 400, "Esta conta não está suspensa.");
        if (b.acao === "reativar" && !this.um("SELECT password_hash FROM users WHERE id=?", r.user_id).password_hash) falha("dados_invalidos", 400, "Paciente sem conta online: gere um convite de primeiro acesso.");
        this.run("UPDATE users SET status=? WHERE id=?", novo, r.user_id);
        if (novo === "suspended") this.run("DELETE FROM sessions WHERE user_id=?", r.user_id);
        if (b.acao === "aprovar") this.notificar(r.user_id, "Cadastro aprovado", "Bem-vindo(a) à Área do Paciente da Clínica Corpus.", "inicio");
        this.audit(u, "paciente_" + b.acao, { tipo: "user", id: r.user_id, paciente: r.user_id });
        return { ok: true };
      }
      if (met === "POST" && mpa[2] === "redefinir") {
        if (r.status === "suspended") falha("dados_invalidos", 400, "Reative a conta antes.");
        if (r.status.startsWith("pending")) falha("dados_invalidos", 400, "Aprove o cadastro antes.");
        const conv = r.status === "no_access";
        const tok = await this.emitirToken(r.user_id, conv ? "invite" : "reset_password", conv ? 72 : 24, u.id);
        this.audit(u, conv ? "convite_paciente_gerado" : "redefinicao_gerada_admin", { tipo: "user", id: r.user_id, paciente: r.user_id });
        return { link: this.link(origem, conv ? "/clinica/paciente/primeiro-acesso/" : "/clinica/paciente/redefinir/", tok), validade: conv ? "72 horas" : "24 horas", convite: conv };
      }
      if (met === "GET" && mpa[2] === "exportar") {
        this.audit(u, "admin_exportou_cadastro", { tipo: "user", id: r.user_id, paciente: r.user_id });
        return { gerado_em: agora(), observacao: "Dados cadastrais e de agendamento. O conteúdo clínico é fornecido pelo profissional responsável, mediante solicitação formal.",
          cadastro: { ...pacienteAdm(r), cpf: r.cpf || "", endereco: r.address || "" }, consentimentos: this.q("SELECT type, version, granted_at, revoked_at FROM consents WHERE user_id=?", r.user_id),
          consultas: this.q("SELECT date, time, service, status FROM appointments WHERE patient_id=?", r.user_id) };
      }
    }
    if (rota === "/admin/profissionais" && met === "GET")
      return { profissionais: this.q("SELECT user_id FROM professional_profiles ORDER BY rowid").map(r => ({ ...this.prof(r.user_id), ultimoAcesso: this.um("SELECT last_login_at FROM users WHERE id=?", r.user_id).last_login_at,
          pacientes: this.um("SELECT COUNT(*) n FROM patient_professional_relationships WHERE professional_id=?", r.user_id).n })),
        permissoes: PERMISSOES_PROF, fotos: FOTOS };
    if (rota === "/admin/profissionais" && met === "POST") {
      const nome = txt(b.nome, 100), esp = txt(b.especialidade, 80), email = txt(b.email, 200).toLowerCase();
      if (nome.length < 5 || esp.length < 3) falha("dados_invalidos", 400, "Informe nome completo e especialidade.");
      if (email && (!emailOk(email) || this.um("SELECT 1 FROM users WHERE email=?", email))) falha("email_usado", 409, "E-mail inválido ou já usado.");
      const slug = semAcento(nome).replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) + "-" + [...rand(3)].map(x => x.toString(36)).join("").slice(0, 4);
      const id = uid();
      this.run("INSERT INTO users(id,role,email,status,created_at) VALUES(?,?,?,'invited',?)", id, "professional", email || null, agora());
      this.run("INSERT INTO professional_profiles(user_id,slug,full_name,specialty,discipline,registry,photo,areas,institutional_email,permissions) VALUES(?,?,?,?,?,?,?,?,?,?)",
        id, slug, nome, esp, b.disciplina === "psicanalise" ? "psicanalise" : "nutricao", txt(b.registro, 40) || null, FOTOS.includes(b.foto) ? b.foto : null, "[]", email || null, JSON.stringify(PERMISSOES_PADRAO));
      this.audit(u, "profissional_cadastrado", { tipo: "user", id });
      return { ok: true, id };
    }
    const mpr = rota.match(/^\/admin\/profissionais\/([^/]+)(?:\/(permissoes|status|convite))?$/);
    if (mpr) {
      const p = this.prof(mpr[1]); if (!p) falha("nao_encontrado", 404);
      if (met === "PUT" && !mpr[2]) {
        // campo ausente = manter o valor atual (evita apagar registro, foto ou e-mail sem querer)
        const email = b.email === undefined ? p.email : txt(b.email, 200).toLowerCase();
        if (email && !emailOk(email)) falha("dados_invalidos", 400, "E-mail inválido.");
        if (email && this.um("SELECT 1 FROM users WHERE email=? AND id<>?", email, p.id)) falha("email_usado", 409, "E-mail já usado por outra conta.");
        if (b.foto && !FOTOS.includes(b.foto)) falha("dados_invalidos");
        const nome = txt(b.nome, 100) || p.nome, esp = txt(b.especialidade, 80) || p.especialidade;
        this.run("UPDATE professional_profiles SET full_name=?, specialty=?, registry=?, photo=?, institutional_email=?, areas=? WHERE user_id=?", nome, esp, b.registro === undefined ? (p.registro || null) : (txt(b.registro, 40) || null), b.foto === undefined ? p.foto : (b.foto || null), email || null,
          JSON.stringify((Array.isArray(b.areas) ? b.areas : p.areas).map(a => txt(a, 60)).filter(Boolean).slice(0, 10)), p.id);
        if (email && email !== p.email) { this.run("UPDATE users SET email=? WHERE id=?", email, p.id); this.run("DELETE FROM sessions WHERE user_id=?", p.id); }
        this.audit(u, "profissional_editado", { tipo: "user", id: p.id });
        return { ok: true };
      }
      if (met === "POST" && mpr[2] === "permissoes") {
        const lista = (Array.isArray(b.permissoes) ? b.permissoes : []).filter(x => PERMISSOES_PROF[x]);
        this.run("UPDATE professional_profiles SET permissions=? WHERE user_id=?", JSON.stringify([...new Set(lista)]), p.id);
        this.audit(u, "permissoes_alteradas", { tipo: "user", id: p.id });
        return { ok: true };
      }
      if (met === "POST" && mpr[2] === "status") {
        if (!["ativar", "suspender"].includes(b.acao)) falha("dados_invalidos");
        if (b.acao === "ativar" && !this.um("SELECT password_hash FROM users WHERE id=?", p.id).password_hash) falha("dados_invalidos", 400, "Este profissional ainda não criou a senha. Envie o convite de primeiro acesso.");
        this.run("UPDATE users SET status=? WHERE id=?", b.acao === "ativar" ? "active" : "suspended", p.id);
        if (b.acao === "suspender") this.run("DELETE FROM sessions WHERE user_id=?", p.id);
        this.audit(u, "profissional_" + b.acao, { tipo: "user", id: p.id });
        return { ok: true };
      }
      if (met === "POST" && mpr[2] === "convite") {
        if (p.status === "suspended") falha("dados_invalidos", 400, "Reative a conta antes.");
        if (!p.email) falha("dados_invalidos", 400, "Cadastre o e-mail institucional do profissional antes de gerar o convite.");
        const primeiro = p.status === "invited";
        const tok = await this.emitirToken(p.id, primeiro ? "invite" : "reset_password", 72, u.id);
        this.audit(u, primeiro ? "convite_profissional_gerado" : "redefinicao_profissional_gerada", { tipo: "user", id: p.id });
        const link = this.link(origem, primeiro ? "/clinica/profissional/primeiro-acesso/" : "/clinica/profissional/redefinir/", tok);
        let enviado = false;
        if (emailAtivo(this.env)) enviado = await enviarEmail(this.env, { para: p.email, assunto: "Seu acesso ao Corpus Connect", titulo: primeiro ? "Convite de primeiro acesso" : "Redefinição de senha",
          texto: `Olá, ${p.nome.split(" ")[0]}! Use o botão para criar a sua senha pessoal da Área do Profissional. Vale por 72 horas.`, botao: "Criar minha senha", link });
        return { link, validade: "72 horas", enviado, primeiro };
      }
    }
    if (rota === "/admin/agenda" && met === "GET") {
      const de = url.searchParams.get("de"), ate = url.searchParams.get("ate"), pr = url.searchParams.get("profissional") || "";
      if (!dataOk(de) || !dataOk(ate)) falha("dados_invalidos");
      return { consultas: this.q("SELECT * FROM appointments WHERE date BETWEEN ? AND ? AND (?='' OR professional_id=?) ORDER BY date, time", de, ate, pr, pr)
        .map(a => ({ id: a.id, data: a.date, hora: a.time, duracao: a.duration_min, servicoNome: SERVICOS[a.service]?.nome || a.service, status: a.status, origem: a.source,
          profissional: this.prof(a.professional_id)?.nome, profissional_id: a.professional_id, paciente: a.patient_id ? this.nomePaciente(a.patient_id) : a.guest_name,
          telefone: a.patient_id ? this.um("SELECT phone FROM patient_profiles WHERE user_id=?", a.patient_id)?.phone : a.guest_phone })) };
    }
    if (rota === "/admin/disponibilidade" && met === "GET") {
      const p = this.prof(url.searchParams.get("profissional")), data = url.searchParams.get("data");
      if (!p || !dataOk(data)) falha("dados_invalidos");
      const s = p.servicos[0]; if (!s) return { servico: "", horarios: [] };
      const livresDia = livres(this, p.id, s, data, { agoraMs: 0 });
      const todos = this.q("SELECT start_time i, end_time f FROM availability WHERE professional_id=? AND weekday=?", p.id, new Date(data + "T12:00:00Z").getUTCDay());
      const hs = []; for (const j of todos) for (let m = +j.i.slice(0, 2) * 60 + +j.i.slice(3); m + duracao(this, s) <= +j.f.slice(0, 2) * 60 + +j.f.slice(3); m += 30) hs.push(String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"));
      return { servico: nomeServico(this, s), horarios: hs.sort().map(h => ({ hora: h, livre: livresDia.includes(h) })) };
    }
    const mag = rota.match(/^\/admin\/agenda\/([^/]+)\/status$/);
    if (mag && met === "POST") {
      const a = this.um("SELECT * FROM appointments WHERE id=?", mag[1]); if (!a) falha("nao_encontrado", 404);
      if (a.status === "realizada") falha("dados_invalidos");
      mudarSituacao(this, u, a, String(b.status || ""), { motivo: txt(b.motivo, 200) });
      if (a.patient_id) this.notificar(a.patient_id, b.status === "confirmada" ? "Consulta confirmada" : b.status === "cancelada" ? "Consulta cancelada pela clínica" : "Consulta atualizada", `${dBR(a.date)} às ${a.time}`, "consultas");
      this.notificar(a.professional_id, "Agenda alterada pela administração", `${dBR(a.date)} às ${a.time}: ${b.status}`, "agenda");
      this.audit(u, "admin_consulta_" + b.status, { tipo: "appointment", id: a.id, paciente: a.patient_id });
      return { ok: true };
    }
    if (rota === "/admin/auditoria" && met === "GET") {
      const acao = txt(url.searchParams.get("acao"), 60), de = url.searchParams.get("de") || "0000", ate = url.searchParams.get("ate") || "9999", res = url.searchParams.get("resultado") || "";
      const rows = this.q("SELECT * FROM audit_logs WHERE at >= ? AND at <= ? AND (?='' OR action LIKE ?) AND (?='' OR outcome=?) ORDER BY id DESC LIMIT 500",
        de, ate + "T23:59:59Z", acao, "%" + acao + "%", res, res);
      this.audit(u, "auditoria_consultada");
      const nomeDe = (id, role) => !id ? "—" : role === "professional" ? this.prof(id)?.nome : role === "patient" ? this.nomePaciente(id) : role === "admin" ? this.cfg("admin_nome:" + id, "Administrador") : "—";
      return { registros: rows.map(r => ({ id: r.id, em: r.at, usuario: nomeDe(r.actor_id, r.actor_role) || "—", papel: r.actor_role, acao: r.action, recurso: r.resource_type, recursoId: r.resource_id ? r.resource_id.slice(0, 8) : "", paciente: r.patient_id ? this.nomePaciente(r.patient_id) : "", resultado: r.outcome })) };
    }
    if (rota === "/admin/config" && met === "GET") return { aprovacaoManual: this.cfg("aprovacao_manual", false), email: emailAtivo(this.env), termo: TERMO_VERSAO,
      sessao: { pacienteMin: IDLE.patient / 60e3, equipeMin: IDLE.professional / 60e3, maxHoras: ABS_MS / 3600e3 } };
    if (rota === "/admin/config" && met === "PUT") {
      this.run("INSERT OR REPLACE INTO settings VALUES('aprovacao_manual', ?)", JSON.stringify(b.aprovacaoManual === true));
      this.audit(u, "config_alterada");
      return { ok: true };
    }
    if (rota === "/admin/admins" && met === "GET") return { admins: this.q("SELECT id, email, status, last_login_at FROM users WHERE role='admin'").map(a => ({ ...a, nome: this.cfg("admin_nome:" + a.id, "Administrador") })) };
    if (rota === "/admin/admins" && met === "POST") {
      const nome = txt(b.nome, 100), email = txt(b.email, 200).toLowerCase();
      if (nome.length < 3 || !emailOk(email)) falha("dados_invalidos");
      if (this.um("SELECT 1 FROM users WHERE email=?", email)) falha("email_usado", 409);
      const id = uid();
      this.run("INSERT INTO users(id,role,email,status,created_at) VALUES(?,?,?,'invited',?)", id, "admin", email, agora());
      this.run("INSERT OR REPLACE INTO settings VALUES(?,?)", "admin_nome:" + id, JSON.stringify(nome));
      const tok = await this.emitirToken(id, "invite", 24, u.id);
      this.audit(u, "admin_convidado", { tipo: "user", id });
      return { link: this.link(origem, "/clinica/admin/primeiro-acesso/", tok), validade: "24 horas" };
    }
    falha("nao_encontrado", 404);
  }
}
