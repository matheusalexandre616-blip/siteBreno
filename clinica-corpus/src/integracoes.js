// ============================================================================
// CORPUS INTELLIGENCE · integrações externas (Fases 3 e 4)
//
//  - Google Agenda (API oficial, OAuth 2.0 por profissional): cria, atualiza e cancela o evento de cada
//    consulta na agenda do profissional e lê os horários ocupados para evitar conflitos.
//    O banco da clínica continua sendo a agenda oficial: o Google só espelha.
//  - WhatsApp Business Platform (Cloud API oficial da Meta): mensagens por modelos aprovados
//    (confirmação, lembretes, remarcação, cancelamento, pós-consulta), webhook assinado para status e
//    respostas (Confirmar / Remarcar / SAIR). Nada de WhatsApp Web.
//
// Regras:
//  - Credenciais só nos segredos do Worker (env). Tokens do Google guardados cifrados (AES-GCM).
//  - Sem credencial, a tarefa fica "ignorada" com o motivo: nunca aparece como enviada.
//  - Mensagem só para quem autorizou (formulário do site, portal do paciente ou recepção) e não pediu SAIR.
//  - No Google, o evento leva só o serviço e o primeiro nome do paciente (sem dados clínicos).
// ============================================================================

import { CLINICA } from "../../public/clinica/js/clinica.js";
import { instante } from "../../public/clinica/js/slots.js";
import { conversaRecebida, registrarSaida, assistenteResponder, conversasApi } from "./assistente.js";
import { ABERTAS, SITUACOES, nomeServico, mudarSituacao, historico, enfileirar, logIntegracao, canaisPadrao, ehOnline, toMin, fromMin } from "./agenda-motor.js";

const enc = new TextEncoder(), dec = new TextDecoder();
const agora = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const dBR = d => d.split("-").reverse().join("/");
const b64u = buf => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const aleatorio = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const fal = (codigo, status, msg) => { const e = new Error(msg); e.codigo = codigo; e.status = status; throw e; };
const permanente = msg => { const e = new Error(msg); e.permanente = true; return e; };
// testes locais (PORTAL_DEV=1): as chamadas externas podem ir para um servidor simulado. Em produção, sempre as URLs oficiais.
const ext = (env, url) => env.PORTAL_DEV === "1" && env.TESTE_API_BASE ? env.TESTE_API_BASE + "/" + url.replace(/^https:\/\//, "") : url;
function iguais(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }
const endereco = `${CLINICA.endereco.replace(" · ", ", ")}, ${CLINICA.cidade.replace(" · ", " - ")}`;

// ---------------------------------------------------------------- cifra dos tokens (AES-GCM, chave derivada por HKDF)
const segredoCifra = env => env.CORPUS_CHAVE || env.GOOGLE_OAUTH_CLIENT_SECRET || "";
async function chave(env) {
  const s = segredoCifra(env); if (!s) throw permanente("chave de cifra ausente");
  const base = await crypto.subtle.importKey("raw", enc.encode(s), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("corpus-connect"), info: enc.encode("tokens-integracoes-v1") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function cifrar(env, texto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `v1.${b64u(iv)}.${b64u(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chave(env), enc.encode(texto)))}`;
}
export async function decifrar(env, s) {
  const [v, iv, ct] = String(s || "").split("."); if (v !== "v1") throw permanente("token em formato desconhecido");
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await chave(env), unb64u(ct)));
}

// ============================================================================ GOOGLE AGENDA
const G_ESCOPO = "https://www.googleapis.com/auth/calendar.events openid email";
export const googleFaltando = env => ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"].filter(k => !env[k]);
export const googleAtivo = env => googleFaltando(env).length === 0;
export const googleRetorno = origem => `${origem}/clinica/api/portal/google/retorno`;
const contaGoogle = (db, userId) => db.um("SELECT * FROM integration_accounts WHERE user_id=? AND provider='google'", userId);
export const googleConectado = (db, userId) => contaGoogle(db, userId)?.status === "ativo";

export async function googleUrlConexao(db, env, u, origem) {
  if (!googleAtivo(env)) fal("nao_configurado", 400, "A integração com o Google ainda não foi configurada pela clínica.");
  db.run("DELETE FROM oauth_states WHERE expires_at < ?", Date.now());
  const state = aleatorio(24), verifier = aleatorio(48);
  const desafio = b64u(await crypto.subtle.digest("SHA-256", enc.encode(verifier)));
  db.run("INSERT INTO oauth_states VALUES(?,?,?,?)", state, u.id, verifier, Date.now() + 10 * 60e3);
  const q = new URLSearchParams({ client_id: env.GOOGLE_OAUTH_CLIENT_ID, redirect_uri: googleRetorno(origem), response_type: "code", scope: G_ESCOPO,
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state, code_challenge: desafio, code_challenge_method: "S256" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

// volta do consentimento do Google (o cookie de sessão SameSite=Strict não vem aqui: quem é o profissional sai do "state")
export async function googleRetornoOAuth(db, env, url) {
  const ir = (ok, motivo = "") => Response.redirect(`${url.origin}/clinica/profissional/#perfil/google-${ok ? "ok" : "erro"}${motivo ? "-" + motivo : ""}`, 302);
  const state = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
  const st = state && db.um("SELECT * FROM oauth_states WHERE state=?", state);
  if (st) db.run("DELETE FROM oauth_states WHERE state=?", state);
  if (!st || st.expires_at < Date.now()) return ir(false, "expirado");
  if (url.searchParams.get("error") || !code) { logIntegracao(db, "google", "oauth", "recusado", st.user_id, url.searchParams.get("error") || "sem código"); return ir(false, "recusado"); }
  if (!googleAtivo(env)) return ir(false, "config");
  const r = await fetch(ext(env, "https://oauth2.googleapis.com/token"), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_OAUTH_CLIENT_ID, client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET, redirect_uri: googleRetorno(url.origin), grant_type: "authorization_code", code_verifier: st.verifier }) });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.access_token) { logIntegracao(db, "google", "oauth", "falhou", st.user_id, `token ${r.status} ${t.error || ""}`); return ir(false, "token"); }
  if (!String(t.scope || "").includes("calendar.events")) { logIntegracao(db, "google", "oauth", "sem_permissao", st.user_id, t.scope); return ir(false, "permissao"); }
  let email = null;
  try { email = JSON.parse(dec.decode(unb64u(String(t.id_token || "").split(".")[1] || ""))).email || null; } catch {}
  const antiga = contaGoogle(db, st.user_id);
  const refresh = t.refresh_token ? await cifrar(env, t.refresh_token) : antiga?.refresh_token;
  if (!refresh) return ir(false, "token");
  db.run(`INSERT INTO integration_accounts(user_id,provider,account_email,calendar_id,refresh_token,access_token,access_exp,status,last_error,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,'ativo',NULL,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET account_email=excluded.account_email, refresh_token=excluded.refresh_token,
    access_token=excluded.access_token, access_exp=excluded.access_exp, status='ativo', last_error=NULL, updated_at=excluded.updated_at`,
    st.user_id, "google", email, "primary", refresh, await cifrar(env, t.access_token), Date.now() + (t.expires_in || 3600) * 1000, agora(), agora());
  db.audit({ id: st.user_id, role: "professional" }, "google_conectado", { tipo: "integration", id: "google" });
  logIntegracao(db, "google", "oauth", "conectado", st.user_id);
  // espelha as consultas futuras e lê os horários ocupados
  for (const a of db.q("SELECT id FROM appointments WHERE professional_id=? AND date>=? AND status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado')", st.user_id, hoje()))
    enfileirar(db, "google_sync", a.id, Date.now(), {}, `gsync:${a.id}:conexao:${Date.now()}`);
  db.run("INSERT OR REPLACE INTO settings VALUES('google_busca_ultima', '0')");
  return ir(true);
}

async function tokenAcesso(db, env, conta) {
  if (conta.access_token && conta.access_exp > Date.now() + 60e3) return decifrar(env, conta.access_token);
  const r = await fetch(ext(env, "https://oauth2.googleapis.com/token"), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_OAUTH_CLIENT_ID, client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET, refresh_token: await decifrar(env, conta.refresh_token), grant_type: "refresh_token" }) });
  const t = await r.json().catch(() => ({}));
  if (r.status === 400 && t.error === "invalid_grant") {
    // acesso revogado pelo profissional (ou senha trocada): pede nova conexão
    db.run("UPDATE integration_accounts SET status='revogado', last_error=?, updated_at=? WHERE user_id=? AND provider='google'", "Acesso revogado no Google. Conecte de novo.", agora(), conta.user_id);
    db.run("DELETE FROM external_busy WHERE professional_id=?", conta.user_id);
    db.notificar(conta.user_id, "Google Agenda desconectada", "O Google recusou o acesso. Conecte de novo em Meu perfil.", "perfil");
    throw permanente("Google: acesso revogado");
  }
  if (!r.ok || !t.access_token) throw new Error(`Google token ${r.status}`);
  db.run("UPDATE integration_accounts SET access_token=?, access_exp=?, updated_at=? WHERE user_id=? AND provider='google'", await cifrar(env, t.access_token), Date.now() + (t.expires_in || 3600) * 1000, agora(), conta.user_id);
  return t.access_token;
}
async function gapi(db, env, conta, metodo, caminho, corpo) {
  const tk = await tokenAcesso(db, env, conta);
  return fetch(ext(env, `https://www.googleapis.com/calendar/v3${caminho}`), { method: metodo, headers: { authorization: `Bearer ${tk}`, ...(corpo ? { "content-type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
}
// id do evento = id da consulta (base32hex: 0-9 e a-v). Repetir a sincronização nunca cria evento duplicado.
export const idEvento = a => "cc" + a.id.replace(/-/g, "");
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: CLINICA.tz }).format(new Date());

function primeiroNome(db, a) {
  const n = a.patient_id ? db.um("SELECT full_name FROM patient_profiles WHERE user_id=?", a.patient_id)?.full_name : a.guest_name;
  const p = String(n || "").trim().split(/\s+/);
  return p[0] ? `${p[0]}${p.length > 1 ? " " + p[p.length - 1][0] + "." : ""}` : "Paciente";
}
function corpoEvento(db, a) {
  const fim = fromMin(toMin(a.time) + a.duration_min);
  return {
    id: idEvento(a),
    summary: `${nomeServico(db, a.service)} · ${primeiroNome(db, a)}`,
    description: `Consulta da Clínica Corpus (${SITUACOES[a.status]}). Detalhes no Corpus Connect. A agenda oficial é a do sistema da clínica.`,
    location: ehOnline(db, a) ? "Online" : endereco,
    start: { dateTime: `${a.date}T${a.time}:00`, timeZone: CLINICA.tz },
    end: { dateTime: `${a.date}T${fim}:00`, timeZone: CLINICA.tz },
    status: a.status === "confirmada" ? "confirmed" : "tentative",
    transparency: "opaque",
    extendedProperties: { private: { corpusId: a.id } }
  };
}

// cria, atualiza ou remove o evento da consulta (executado pela fila)
export async function googleSincronizar(db, env, a) {
  if (!googleAtivo(env)) return { ignorado: "Google Agenda não configurada na clínica" };
  const conta = contaGoogle(db, a.professional_id);
  if (!conta || conta.status !== "ativo") return { ignorado: "Google Agenda do profissional não conectada" };
  const cal = encodeURIComponent(conta.calendar_id || "primary"), ev = idEvento(a);
  const remover = a.status === "cancelada";
  if (remover) {
    if (!a.google_event_id) return { ignorado: "sem evento no Google" };
    const r = await gapi(db, env, conta, "DELETE", `/calendars/${cal}/events/${ev}?sendUpdates=none`);
    if (!r.ok && r.status !== 404 && r.status !== 410) await erroGoogle(r, "excluir");
    db.run("UPDATE appointments SET google_event_id=NULL, google_etag=NULL WHERE id=?", a.id);
    return { enviado: "Google Agenda (evento removido)" };
  }
  const corpo = corpoEvento(db, a);
  let r = await gapi(db, env, conta, "PUT", `/calendars/${cal}/events/${ev}?sendUpdates=none`, corpo);
  if (r.status === 404) {
    r = await gapi(db, env, conta, "POST", `/calendars/${cal}/events?sendUpdates=none`, corpo);
    if (r.status === 409) r = await gapi(db, env, conta, "PUT", `/calendars/${cal}/events/${ev}?sendUpdates=none`, corpo);
  }
  if (!r.ok) await erroGoogle(r, "gravar");
  const e = await r.json().catch(() => ({}));
  db.run("UPDATE appointments SET google_event_id=?, google_etag=? WHERE id=?", ev, e.etag || null, a.id);
  return { enviado: "Google Agenda" };
}
async function erroGoogle(r, acao) {
  const t = await r.text().catch(() => "");
  const motivo = (t.match(/"message":\s*"([^"]{1,160})/) || [])[1] || "";
  const msg = `Google ${acao}: ${r.status}${motivo ? " · " + motivo : ""}`;
  throw r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 401 && r.status !== 403 ? permanente(msg) : new Error(msg);
}

// lê os compromissos da agenda do profissional (próximos 60 dias) e guarda só os intervalos ocupados
const fmtSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function local(iso) {
  const p = Object.fromEntries(fmtSP.formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` };
}
export async function googleBuscarOcupados(db, env, userId) {
  const conta = contaGoogle(db, userId);
  if (!googleAtivo(env) || !conta || conta.status !== "ativo") return { ignorado: true };
  const cal = encodeURIComponent(conta.calendar_id || "primary");
  const ini = new Date(Date.now() - 86400e3).toISOString(), fim = new Date(Date.now() + 60 * 86400e3).toISOString();
  const itens = [];
  let pagina = "";
  for (let i = 0; i < 5; i++) {
    const q = new URLSearchParams({ timeMin: ini, timeMax: fim, singleEvents: "true", maxResults: "2500", fields: "items(id,status,start,end,transparency,extendedProperties),nextPageToken" });
    if (pagina) q.set("pageToken", pagina);
    const r = await gapi(db, env, conta, "GET", `/calendars/${cal}/events?${q}`);
    if (!r.ok) await erroGoogle(r, "ler agenda");
    const j = await r.json(); itens.push(...(j.items || []));
    if (!(pagina = j.nextPageToken)) break;
  }
  const ocupados = [], nossos = new Map();
  for (const e of itens) {
    if (e.status === "cancelled") continue;
    const cid = e.extendedProperties?.private?.corpusId;
    if (cid) { nossos.set(cid, e); continue; }
    if (e.transparency === "transparent" || !e.start?.dateTime || !e.end?.dateTime) continue; // dia inteiro e "livre" não bloqueiam
    const a = local(e.start.dateTime), b = local(e.end.dateTime);
    if (a.d === b.d) ocupados.push([a.d, a.h, b.h, e.id]);
    else { ocupados.push([a.d, a.h, "23:59", e.id]); if (b.h !== "00:00") ocupados.push([b.d, "00:00", b.h, e.id]); }
  }
  db.run("DELETE FROM external_busy WHERE professional_id=?", userId);
  for (const [d, s, e, id] of ocupados) db.run("INSERT INTO external_busy VALUES(?,?,?,?,?)", userId, d, s, e, id);
  // divergências: evento da clínica movido ou apagado no Google volta para o horário oficial
  let corrigidos = 0;
  for (const a of db.q("SELECT * FROM appointments WHERE professional_id=? AND google_event_id IS NOT NULL AND date>=? AND status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado')", userId, hoje())) {
    const e = nossos.get(a.id), ok = e && e.start?.dateTime && local(e.start.dateTime).d === a.date && local(e.start.dateTime).h === a.time;
    if (!ok && instante(a.date, a.time).getTime() < Date.now() + 60 * 86400e3) {
      enfileirar(db, "google_sync", a.id, Date.now(), {}, `gsync:${a.id}:corrige:${Date.now()}`);
      logIntegracao(db, "google", "divergencia", e ? "movido" : "apagado", a.id);
      corrigidos++;
    }
  }
  if (corrigidos) db.notificar(userId, "Google Agenda ajustada", `${corrigidos} consulta(s) tinham sido alteradas ou apagadas no Google e voltaram ao horário oficial do sistema. Para remarcar, use a agenda da clínica.`, "agenda");
  db.run("UPDATE integration_accounts SET last_sync_at=?, last_error=NULL WHERE user_id=? AND provider='google'", agora(), userId);
  return { ocupados: ocupados.length, corrigidos };
}

export async function googleDesconectar(db, env, userId) {
  const conta = contaGoogle(db, userId); if (!conta) return { ok: true };
  try { const tk = await decifrar(env, conta.refresh_token); await fetch(ext(env, "https://oauth2.googleapis.com/revoke"), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: tk }) }); }
  catch (e) { logIntegracao(db, "google", "revogar", "falhou", userId, String(e?.message || e)); }
  db.run("DELETE FROM integration_accounts WHERE user_id=? AND provider='google'", userId);
  db.run("DELETE FROM external_busy WHERE professional_id=?", userId);
  db.run("UPDATE appointments SET google_event_id=NULL, google_etag=NULL WHERE professional_id=?", userId);
  logIntegracao(db, "google", "oauth", "desconectado", userId);
  return { ok: true };
}

// rotina periódica (a cada 15 minutos, pelo alarme): lê os horários ocupados de quem conectou
const INTERVALO_BUSCA = 15 * 60e3;
export function proximaRotina(db, env) {
  if (!googleAtivo(env) || !db.um("SELECT 1 FROM integration_accounts WHERE provider='google' AND status='ativo'")) return null;
  return Number(db.cfg("google_busca_ultima", 0)) + INTERVALO_BUSCA;
}
export async function rotinas(db, env) {
  const prox = proximaRotina(db, env);
  if (prox == null || prox > Date.now()) return;
  db.run("INSERT OR REPLACE INTO settings VALUES('google_busca_ultima', ?)", JSON.stringify(Date.now()));
  for (const c of db.q("SELECT user_id FROM integration_accounts WHERE provider='google' AND status='ativo'")) {
    try { await googleBuscarOcupados(db, env, c.user_id); }
    catch (e) {
      const m = String(e?.message || e).slice(0, 200);
      db.run("UPDATE integration_accounts SET last_error=?, updated_at=? WHERE user_id=? AND provider='google' AND status='ativo'", m, agora(), c.user_id);
      logIntegracao(db, "google", "leitura", "falhou", c.user_id, m);
    }
  }
}

// ============================================================================ WHATSAPP BUSINESS (Cloud API)
export const waFaltando = env => ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"].filter(k => !env[k]);
export const waAtivo = env => waFaltando(env).length === 0;
const waVersao = env => /^v\d{2}\.\d$/.test(env.WHATSAPP_API_VERSION || "") ? env.WHATSAPP_API_VERSION : "v22.0";

// Automações. "vars" é a ordem das variáveis {{1}}, {{2}}... do modelo cadastrado na Meta.
export const AUTOMACOES = {
  confirmacao: { nome: "Confirmação do agendamento", quando: "Logo após marcar", vars: ["nome", "servico", "profissional", "data", "hora", "endereco"], botoes: true,
    sugestao: "Olá, {{1}}! Sua consulta de {{2}} com {{3}} na Clínica Corpus está marcada para {{4}} às {{5}}. Endereço: {{6}}. Você confirma a presença?" },
  lembrete_24h: { nome: "Lembrete 24 horas antes", quando: "24 h antes", vars: ["nome", "servico", "profissional", "data", "hora", "endereco"], botoes: true,
    sugestao: "Olá, {{1}}! Lembrete: amanhã, {{4}} às {{5}}, você tem {{2}} com {{3}} na Clínica Corpus ({{6}}). Você confirma a presença?" },
  lembrete_dia: { nome: "Lembrete no dia", quando: "No dia, no horário escolhido", vars: ["nome", "servico", "profissional", "hora", "endereco"], botoes: false,
    sugestao: "Bom dia, {{1}}! Hoje às {{4}} você tem {{2}} com {{3}} na Clínica Corpus. Endereço: {{5}}. Até logo!" },
  reagendamento: { nome: "Confirmação de remarcação", quando: "Ao remarcar", vars: ["nome", "servico", "profissional", "data", "hora"], botoes: false,
    sugestao: "Olá, {{1}}! Sua consulta de {{2}} com {{3}} foi remarcada para {{4}} às {{5}}. Qualquer dúvida, responda esta mensagem." },
  cancelamento: { nome: "Aviso de cancelamento", quando: "Ao cancelar", vars: ["nome", "servico", "data", "hora"], botoes: false,
    sugestao: "Olá, {{1}}. Sua consulta de {{2}} de {{3}} às {{4}} foi cancelada. Para marcar um novo horário, responda esta mensagem." },
  pos_consulta: { nome: "Mensagem pós-consulta", quando: "Depois do atendimento (só com autorização própria)", vars: ["nome", "profissional"], botoes: false,
    sugestao: "Olá, {{1}}! Obrigado pela visita à Clínica Corpus. Se surgir alguma dúvida sobre as orientações de {{2}}, fale com a gente por aqui." },
  cuidado_retorno: { nome: "Lembrete de retorno", quando: "Sem retorno marcado depois do prazo definido pelo profissional", vars: ["nome", "profissional"], botoes: false,
    sugestao: "Olá, {{1}}! Está na hora do seu retorno com {{2}} na Clínica Corpus. Para marcar, responda esta mensagem. Se não quiser receber lembretes, responda SAIR." },
  cuidado_agua: { nome: "Lembrete de água", quando: "Água abaixo da meta no dia anterior (quando o profissional liga)", vars: ["nome", "profissional"], botoes: false,
    sugestao: "Olá, {{1}}! Lembrete de {{2}}: registre a água de hoje no seu diário da Clínica Corpus. Se não quiser receber lembretes, responda SAIR." },
  cuidado_metas: { nome: "Lembrete de metas", quando: "3 dias sem marcar metas (quando o profissional liga)", vars: ["nome", "profissional"], botoes: false,
    sugestao: "Olá, {{1}}! Como estão as metas combinadas com {{2}}? Marque o que já fez na sua área da Clínica Corpus. Se não quiser receber lembretes, responda SAIR." }
};
export function waCfg(db) {
  const salvo = db.cfg("whatsapp_cfg", {}), out = {};
  for (const [k, a] of Object.entries(AUTOMACOES)) out[k] = { ativo: true, template: "", idioma: "pt_BR", botoes: a.botoes, ...(salvo[k] || {}) };
  return out;
}

// telefone em formato internacional (Brasil): 31999998888 → 5531999998888
export function telIntl(t) {
  const n = String(t || "").replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) return "55" + n;
  return n.length >= 12 && n.length <= 15 ? n : "";
}
// o WhatsApp pode devolver números brasileiros sem o nono dígito: compara as duas formas
export function mesmoTelefone(a, b) {
  const v = n => { n = telIntl(n); const s = new Set([n]); if (/^55\d{2}9\d{8}$/.test(n)) s.add(n.slice(0, 4) + n.slice(5)); if (/^55\d{2}\d{8}$/.test(n)) s.add(n.slice(0, 4) + "9" + n.slice(4)); return s; };
  const A = v(a); for (const x of v(b)) if (x && A.has(x)) return true; return false;
}
const optout = (db, tel) => db.q("SELECT phone FROM wa_optout").some(r => mesmoTelefone(r.phone, tel));

// destinatário e autorização de uma consulta
export function contatoWhatsApp(db, a, modelo) {
  let tel, nome, prefs = null;
  if (a.patient_id) {
    const p = db.um("SELECT full_name, phone, guardian_phone FROM patient_profiles WHERE user_id=?", a.patient_id);
    tel = p?.phone || p?.guardian_phone; nome = p?.full_name;
    prefs = db.um("SELECT * FROM comm_prefs WHERE user_id=?", a.patient_id);
  } else { tel = a.guest_phone; nome = a.guest_name; }
  const telefone = telIntl(tel);
  if (!telefone) return { motivo: "paciente sem WhatsApp cadastrado" };
  if (optout(db, telefone)) return { motivo: "paciente pediu para não receber mensagens (SAIR)" };
  if (prefs && prefs.whatsapp === 0) return { motivo: "paciente desligou as mensagens no portal" };
  if (modelo === "pos_consulta") { if (!prefs?.pos_consulta) return { motivo: "sem autorização para mensagem pós-consulta" }; }
  else if (!(a.wa_consent === 1 || prefs?.whatsapp === 1)) return { motivo: "sem autorização do paciente para WhatsApp" };
  return { telefone, nome: String(nome || "").trim().split(/\s+/)[0] || "paciente" };
}

function parametros(db, a, modelo, nome) {
  const p = db.prof(a.professional_id);
  const valores = { nome, servico: nomeServico(db, a.service), profissional: p?.nome || "", data: dBR(a.date), hora: a.time, endereco: ehOnline(db, a) ? "online, pela sua área do paciente" : endereco };
  return AUTOMACOES[modelo].vars.map(v => ({ type: "text", text: String(valores[v] || "-").slice(0, 200) }));
}

async function waPost(env, corpo) {
  const r = await fetch(ext(env, `https://graph.facebook.com/${waVersao(env)}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`), {
    method: "POST", headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", ...corpo }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = `WhatsApp ${r.status}${j.error?.code ? " · código " + j.error.code : ""}${j.error?.message ? " · " + String(j.error.message).slice(0, 160) : ""}`;
    // 4xx (exceto limite e token) = dado recusado: não repete
    throw r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 401 ? permanente(m) : new Error(m);
  }
  return j.messages?.[0]?.id || null;
}

// envio de uma automação para a consulta (executado pela fila, uma vez por tarefa)
export async function waEnviarModelo(db, env, a, modelo, job) {
  const cfg = waCfg(db)[modelo];
  if (!cfg) return { ignorado: "automação desconhecida" };
  if (!cfg.ativo) return { ignorado: "automação desligada nas configurações" };
  if (!waAtivo(env)) return { ignorado: "WhatsApp Business não configurado" };
  if (!cfg.template) return { ignorado: "modelo aprovado pela Meta ainda não cadastrado" };
  const c = contatoWhatsApp(db, a, modelo);
  if (!c.telefone) return { ignorado: c.motivo };
  const ja = job && db.um("SELECT * FROM wa_messages WHERE job_id=?", job.id);
  if (ja && ja.status !== "falhou" && ja.status !== "enviando") return { enviado: "WhatsApp" };
  const componentes = [{ type: "body", parameters: parametros(db, a, modelo, c.nome) }];
  if (cfg.botoes) componentes.push(
    { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: `CONFIRMAR:${a.id}` }] },
    { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: `REMARCAR:${a.id}` }] });
  const id = ja?.id || uid(), t = agora();
  if (!ja) db.run("INSERT INTO wa_messages(id,direction,job_id,appointment_id,user_id,phone,kind,template,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    id, "out", job?.id || null, a.id, a.patient_id || null, c.telefone, modelo, cfg.template, "enviando", t, t);
  try {
    const wamid = await waPost(env, { to: c.telefone, type: "template", template: { name: cfg.template, language: { code: cfg.idioma || "pt_BR" }, components: componentes } });
    db.run("UPDATE wa_messages SET status='enviada', wamid=?, error=NULL, updated_at=? WHERE id=?", wamid, agora(), id);
  } catch (e) {
    db.run("UPDATE wa_messages SET status='falhou', error=?, updated_at=? WHERE id=?", String(e.message).slice(0, 300), agora(), id);
    throw e;
  }
  // com botões Confirmar/Remarcar, a consulta passa a aguardar a resposta do paciente
  if (cfg.botoes && a.status === "agendada") { try { mudarSituacao(db, null, a, "aguardando_confirmacao"); } catch {} }
  return { enviado: "WhatsApp" };
}

// lembrete de cuidado (retorno, água, metas): não pertence a uma consulta. Exige autorização no portal.
export async function waEnviarCuidado(db, env, job) {
  const { modelo, profissional } = JSON.parse(job.payload || "{}"), cfg = modelo && AUTOMACOES[modelo] ? waCfg(db)[modelo] : null;
  if (!cfg) return { ignorado: "automação desconhecida" };
  if (!cfg.ativo) return { ignorado: "automação desligada nas configurações" };
  if (!waAtivo(env)) return { ignorado: "WhatsApp Business não configurado" };
  if (!cfg.template) return { ignorado: "modelo aprovado pela Meta ainda não cadastrado" };
  // o paciente pode ter silenciado, ou o profissional desligado, depois que a tarefa entrou na fila
  const campo = { cuidado_retorno: "visit", cuidado_agua: "water", cuidado_metas: "goals" }[modelo];
  if (!db.um(`SELECT 1 FROM care_reminders WHERE patient_id=? AND professional_id=? AND muted=0 AND ${campo}=1`, job.ref_id, profissional)) return { ignorado: "lembrete desligado" };
  const c = contatoWhatsApp(db, { patient_id: job.ref_id }, modelo);
  if (!c.telefone) return { ignorado: c.motivo };
  const ja = db.um("SELECT * FROM wa_messages WHERE job_id=?", job.id);
  if (ja && ja.status !== "falhou" && ja.status !== "enviando") return { enviado: "WhatsApp" };
  const id = ja?.id || uid(), t = agora(), p = db.prof(profissional);
  if (!ja) db.run("INSERT INTO wa_messages(id,direction,job_id,user_id,phone,kind,template,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)", id, "out", job.id, job.ref_id, c.telefone, modelo, cfg.template, "enviando", t, t);
  try {
    const wamid = await waPost(env, { to: c.telefone, type: "template", template: { name: cfg.template, language: { code: cfg.idioma || "pt_BR" },
      components: [{ type: "body", parameters: [c.nome, p?.nome || "sua equipe"].map(text => ({ type: "text", text })) }] } });
    db.run("UPDATE wa_messages SET status='enviada', wamid=?, error=NULL, updated_at=? WHERE id=?", wamid, agora(), id);
  } catch (e) { db.run("UPDATE wa_messages SET status='falhou', error=?, updated_at=? WHERE id=?", String(e.message).slice(0, 300), agora(), id); throw e; }
  return { enviado: "WhatsApp" };
}

// resposta livre (só depois de o paciente escrever: janela de atendimento de 24 h da Meta)
export async function waEnviarTexto(db, env, job) {
  if (!waAtivo(env)) return { ignorado: "WhatsApp Business não configurado" };
  const { para, texto, autor } = JSON.parse(job.payload || "{}");
  if (!para || !texto) return { ignorado: "mensagem vazia" };
  const ultima = db.um("SELECT created_at FROM wa_messages WHERE direction='in' AND phone=? ORDER BY created_at DESC LIMIT 1", para);
  if (!ultima || Date.parse(ultima.created_at) < Date.now() - 24 * 3600e3) return { ignorado: "fora da janela de 24 h do WhatsApp" };
  const ja = db.um("SELECT * FROM wa_messages WHERE job_id=?", job.id);
  if (ja && ja.status !== "falhou" && ja.status !== "enviando") return { enviado: "WhatsApp" };
  const id = ja?.id || uid(), t = agora();
  if (!ja) db.run("INSERT INTO wa_messages(id,direction,job_id,appointment_id,phone,kind,body,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
    id, "out", job.id, job.ref_id || null, para, autor || "resposta", texto, "enviando", t, t);
  try { const wamid = await waPost(env, { to: para, type: "text", text: { body: texto } }); db.run("UPDATE wa_messages SET status='enviada', wamid=?, updated_at=? WHERE id=?", wamid, agora(), id); registrarSaida(db, para); }
  catch (e) { db.run("UPDATE wa_messages SET status='falhou', error=?, updated_at=? WHERE id=?", String(e.message).slice(0, 300), agora(), id); throw e; }
  return { enviado: "WhatsApp" };
}
const responder = (db, para, texto, refId) => enfileirar(db, "wa_texto", refId || null, Date.now(), { para, texto }, `resp:${para}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`);

// ---------------------------------------------------------------- webhook (verificação + eventos assinados)
const ORDEM_STATUS = { enviando: 0, enviada: 1, sent: 1, delivered: 2, entregue: 2, read: 3, lida: 3 };
const STATUS_PT = { sent: "enviada", delivered: "entregue", read: "lida", failed: "falhou" };
export async function webhookWhatsApp(db, env, request, url) {
  const texto = (b, s = 200) => new Response(b, { status: s, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  if (request.method === "GET") {
    const tk = url.searchParams.get("hub.verify_token") || "";
    if (url.searchParams.get("hub.mode") === "subscribe" && env.WHATSAPP_VERIFY_TOKEN && iguais(enc.encode(tk), enc.encode(env.WHATSAPP_VERIFY_TOKEN)))
      return texto(url.searchParams.get("hub.challenge") || "");
    return texto("proibido", 403);
  }
  if (request.method !== "POST") return texto("método não permitido", 405);
  const bruto = await request.text();
  if (bruto.length > 512 * 1024) return texto("grande demais", 413);
  // assinatura obrigatória: HMAC-SHA256 do corpo bruto com o App Secret (sem segredo, nada é aceito)
  if (!env.WHATSAPP_APP_SECRET) return texto("não configurado", 403);
  const sig = (request.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
  const k = await crypto.subtle.importKey("raw", enc.encode(env.WHATSAPP_APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const calc = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(bruto)))].map(x => x.toString(16).padStart(2, "0")).join("");
  if (!sig || !iguais(enc.encode(calc), enc.encode(sig.toLowerCase()))) { logIntegracao(db, "whatsapp", "webhook", "assinatura_invalida"); return texto("assinatura inválida", 401); }
  let j; try { j = JSON.parse(bruto); } catch { return texto("ok"); }
  for (const entry of j.entry || []) for (const ch of entry.changes || []) {
    const v = ch.value || {};
    if (env.WHATSAPP_PHONE_NUMBER_ID && v.metadata?.phone_number_id && v.metadata.phone_number_id !== env.WHATSAPP_PHONE_NUMBER_ID) continue;
    for (const st of v.statuses || []) statusMensagem(db, st);
    for (const m of v.messages || []) mensagemRecebida(db, env, m, v.contacts || []);
  }
  return texto("ok");
}
function statusMensagem(db, st) {
  const m = st.id && db.um("SELECT id, status FROM wa_messages WHERE wamid=?", st.id); if (!m) return;
  const novo = STATUS_PT[st.status] || st.status;
  if (novo === "falhou") {
    const erro = (st.errors || []).map(e => `${e.code || ""} ${e.title || e.message || ""}`.trim()).join("; ").slice(0, 300);
    db.run("UPDATE wa_messages SET status='falhou', error=?, updated_at=? WHERE id=?", erro || "falha na entrega", agora(), m.id);
    logIntegracao(db, "whatsapp", "entrega", "falhou", m.id, erro);
  } else if ((ORDEM_STATUS[novo] ?? 0) > (ORDEM_STATUS[m.status] ?? 0)) db.run("UPDATE wa_messages SET status=?, updated_at=? WHERE id=?", novo, agora(), m.id);
}
function mensagemRecebida(db, env, m, contatos) {
  if (!m.id || db.um("SELECT 1 FROM wa_messages WHERE wamid=?", m.id)) return; // reenvio da Meta: já processado
  const de = String(m.from || "").replace(/\D/g, ""); if (!de) return;
  const corpo = m.type === "text" ? m.text?.body : m.type === "button" ? m.button?.text : m.type === "interactive" ? (m.interactive?.button_reply?.title || m.interactive?.list_reply?.title) : `[${m.type}]`;
  const payload = m.type === "button" ? m.button?.payload : m.type === "interactive" ? m.interactive?.button_reply?.id : "";
  const nomePerfil = contatos.find(c => c.wa_id === m.from)?.profile?.name || "";
  const pac = db.q("SELECT user_id, phone FROM patient_profiles WHERE phone IS NOT NULL").find(p => mesmoTelefone(p.phone, de));
  const id = uid(), t = agora();
  db.run("INSERT INTO wa_messages(id,direction,user_id,phone,kind,body,status,wamid,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
    id, "in", pac?.user_id || null, de, payload ? "botao" : m.type || "texto", String(corpo || "").slice(0, 2000), "recebida", m.id, t, t);
  const cmd = String(corpo || "").trim().toUpperCase();
  if (["SAIR", "PARAR", "STOP"].includes(cmd)) {
    db.run("INSERT OR REPLACE INTO wa_optout VALUES(?,?)", de, t);
    if (pac) db.run("INSERT INTO comm_prefs(user_id,whatsapp,source,updated_at) VALUES(?,0,'whatsapp',?) ON CONFLICT(user_id) DO UPDATE SET whatsapp=0, source='whatsapp', updated_at=excluded.updated_at", pac.user_id, t);
    responder(db, de, "Pronto: você não vai mais receber mensagens automáticas da Clínica Corpus. Para voltar a receber, responda VOLTAR.");
    return;
  }
  if (cmd === "VOLTAR") {
    db.run("DELETE FROM wa_optout WHERE phone=?", de);
    responder(db, de, "Combinado: você volta a receber os avisos das suas consultas na Clínica Corpus.");
    return;
  }
  const mb = String(payload || "").match(/^(CONFIRMAR|REMARCAR):([0-9a-f-]{36})$/);
  if (mb) {
    const a = db.um("SELECT * FROM appointments WHERE id=?", mb[2]);
    const tel = a && (a.patient_id ? db.um("SELECT phone, guardian_phone FROM patient_profiles WHERE user_id=?", a.patient_id) : { phone: a.guest_phone });
    // segurança: o botão só vale vindo do mesmo número da consulta
    if (!a || !(mesmoTelefone(tel?.phone, de) || mesmoTelefone(tel?.guardian_phone, de))) { logIntegracao(db, "whatsapp", "botao", "numero_diferente", mb[2]); return; }
    db.run("UPDATE wa_messages SET appointment_id=? WHERE id=?", a.id, id);
    if (!ABERTAS.includes(a.status)) { responder(db, de, "Esta consulta já não está mais em aberto. Se precisar, responda esta mensagem que a clínica fala com você.", a.id); return; }
    const ator = { id: null, role: "whatsapp" }, quando = `${dBR(a.date)} às ${a.time}`;
    if (mb[1] === "CONFIRMAR") {
      if (a.status !== "confirmada") mudarSituacao(db, ator, a, "confirmada");
      db.notificar(a.professional_id, "Presença confirmada pelo WhatsApp", quando, "agenda");
      responder(db, de, `Presença confirmada para ${quando}. Até lá!`, a.id);
    } else {
      if (a.status !== "reagendamento_solicitado") mudarSituacao(db, ator, a, "reagendamento_solicitado", { motivo: "Pedido pelo WhatsApp" });
      db.notificar(a.professional_id, "Pedido de remarcação pelo WhatsApp", quando, "agenda");
      for (const ad of db.admins()) db.notificar(ad.id, "Pedido de remarcação pelo WhatsApp", `${quando} · responda pela Central de mensagens`, "mensagens");
      responder(db, de, "Recebemos seu pedido para remarcar. A clínica vai responder por aqui com novos horários.", a.id);
    }
    return;
  }
  // mensagem livre: Corpus Assistente (se ligado) ou equipe, pela Central de mensagens
  const quem = conversaRecebida(db, env, { tel: de, userId: pac?.user_id, nomePerfil, texto: corpo, wamid: m.id, waAtivo: waAtivo(env) });
  if (quem !== "equipe") return;
  const recente = db.um("SELECT 1 FROM wa_messages WHERE direction='in' AND phone=? AND id<>? AND created_at > ?", de, id, new Date(Date.now() - 3600e3).toISOString());
  if (!recente) for (const ad of db.admins()) db.notificar(ad.id, "Nova mensagem no WhatsApp", nomePerfil ? `De ${nomePerfil}` : "Veja na Central de mensagens", "mensagens");
}

// teste da configuração: envia o modelo de exemplo "hello_world" (já aprovado em toda conta nova da Meta)
export async function waTeste(db, env, telefone, modelo, idioma) {
  if (!waAtivo(env)) fal("nao_configurado", 400, `Faltam os segredos: ${waFaltando(env).join(", ")}.`);
  const para = telIntl(telefone); if (!para) fal("dados_invalidos", 400, "Informe o número com DDD.");
  const t = agora(), id = uid();
  db.run("INSERT INTO wa_messages(id,direction,phone,kind,template,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)", id, "out", para, "teste", modelo || "hello_world", "enviando", t, t);
  try {
    const wamid = await waPost(env, { to: para, type: "template", template: { name: modelo || "hello_world", language: { code: idioma || (modelo ? "pt_BR" : "en_US") } } });
    db.run("UPDATE wa_messages SET status='enviada', wamid=?, updated_at=? WHERE id=?", wamid, agora(), id);
    return { ok: true, mensagem: "Enviado para a Meta. Confira o celular." };
  } catch (e) {
    db.run("UPDATE wa_messages SET status='falhou', error=?, updated_at=? WHERE id=?", String(e.message).slice(0, 300), agora(), id);
    fal("integracao", 502, String(e.message));
  }
}

// ---------------------------------------------------------------- canais reais usados pela fila
export function canais(env) {
  const base = canaisPadrao(env);
  return {
    ...base,
    mensagem: (db, a, modelo, job) => waEnviarModelo(db, env, a, modelo, job),
    texto: (db, job) => waEnviarTexto(db, env, job),
    cuidado: (db, job) => waEnviarCuidado(db, env, job),
    agendaExterna: (db, a) => googleSincronizar(db, env, a),
    assistente: (db, job) => assistenteResponder(db, env, job)
  };
}

// ============================================================================ API (/clinica/api/portal/integracoes/*)
const ROT_WA = { enviando: "Enviando", enviada: "Enviada", entregue: "Entregue", lida: "Lida", falhou: "Falhou", recebida: "Recebida" };
export async function integracoesApi(db, env, u, rota, met, b, url, origem) {
  const admin = u.role === "admin", prof = u.role === "professional";
  const exigirAdmin = () => { if (!admin) fal("proibido", 403, "Acesso negado."); };

  // ----- estado geral (administração)
  if (rota === "/integracoes/estado" && met === "GET") {
    exigirAdmin();
    const contas = db.q(`SELECT p.user_id, p.full_name, a.account_email, a.status, a.last_sync_at, a.last_error FROM professional_profiles p
      LEFT JOIN integration_accounts a ON a.user_id=p.user_id AND a.provider='google' ORDER BY p.rowid`);
    const falhas = db.um("SELECT COUNT(*) n FROM jobs WHERE status='falhou'").n;
    return {
      whatsapp: { configurado: waAtivo(env), faltando: waFaltando(env), webhook: `${origem}/clinica/api/portal/whatsapp/webhook`, versao: waVersao(env),
        modelosCadastrados: Object.values(waCfg(db)).filter(x => x.template).length, totalModelos: Object.keys(AUTOMACOES).length },
      google: { configurado: googleAtivo(env), faltando: googleFaltando(env), retorno: googleRetorno(origem), chavePropria: Boolean(env.CORPUS_CHAVE),
        contas: contas.map(c => ({ nome: c.full_name, email: c.account_email, status: c.status || "nao_conectado", ultimaLeitura: c.last_sync_at, erro: c.last_error })) },
      email: { configurado: Boolean(env.RESEND_API_KEY && env.EMAIL_REMETENTE) },
      falhas
    };
  }

  // ----- WhatsApp: automações e modelos
  if (rota === "/integracoes/whatsapp" && met === "GET") {
    exigirAdmin();
    return { configurado: waAtivo(env), automacoes: Object.entries(AUTOMACOES).map(([id, a]) => ({ id, nome: a.nome, quando: a.quando, variaveis: a.vars, sugestao: a.sugestao, ...waCfg(db)[id] })) };
  }
  if (rota === "/integracoes/whatsapp" && met === "PUT") {
    exigirAdmin();
    const atual = waCfg(db), novo = {};
    for (const id of Object.keys(AUTOMACOES)) {
      const x = b.automacoes?.[id] || {}, a = atual[id];
      const tpl = x.template != null ? String(x.template).trim().toLowerCase() : a.template;
      if (tpl && !/^[a-z0-9_]{1,512}$/.test(tpl)) fal("dados_invalidos", 400, `Nome de modelo inválido em "${AUTOMACOES[id].nome}". Use o nome exato cadastrado na Meta (letras minúsculas, números e _).`);
      const idioma = x.idioma != null ? String(x.idioma).trim() : a.idioma;
      if (!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(idioma)) fal("dados_invalidos", 400, "Idioma inválido (ex.: pt_BR).");
      novo[id] = { ativo: x.ativo != null ? Boolean(x.ativo) : a.ativo, template: tpl, idioma, botoes: x.botoes != null ? Boolean(x.botoes) : a.botoes };
    }
    db.run("INSERT OR REPLACE INTO settings VALUES('whatsapp_cfg', ?)", JSON.stringify(novo));
    db.audit(u, "whatsapp_configurado", { tipo: "settings", id: "whatsapp_cfg" });
    return { ok: true };
  }
  if (rota === "/integracoes/whatsapp/teste" && met === "POST") {
    exigirAdmin();
    if (db.estourou("wateste:" + u.id, 10, 60 * 60e3)) fal("limite", 429, "Muitos testes. Aguarde.");
    const tpl = b.modelo ? String(b.modelo).trim().toLowerCase() : "";
    if (tpl && !/^[a-z0-9_]{1,512}$/.test(tpl)) fal("dados_invalidos", 400, "Nome de modelo inválido.");
    return waTeste(db, env, b.telefone, tpl, tpl ? "pt_BR" : "en_US");
  }
  if (rota === "/integracoes/mensagens" && met === "GET") {
    exigirAdmin();
    const f = url.searchParams.get("filtro") || "todas";
    const onde = f === "falhas" ? "m.status='falhou'" : f === "recebidas" ? "m.direction='in'" : f === "enviadas" ? "m.direction='out' AND m.status<>'falhou'" : "1=1";
    const lista = db.q(`SELECT m.*, a.date, a.time, a.guest_name, pp.full_name FROM wa_messages m LEFT JOIN appointments a ON a.id=m.appointment_id
      LEFT JOIN patient_profiles pp ON pp.user_id=COALESCE(m.user_id, a.patient_id) WHERE ${onde} ORDER BY m.created_at DESC LIMIT 200`);
    const cont = Object.fromEntries(db.q("SELECT CASE WHEN direction='in' THEN 'recebidas' WHEN status='falhou' THEN 'falhas' ELSE 'enviadas' END k, COUNT(*) n FROM wa_messages GROUP BY k").map(r => [r.k, r.n]));
    db.audit(u, "mensagens_listadas", { tipo: "wa_messages" });
    return {
      contagem: { enviadas: cont.enviadas || 0, falhas: cont.falhas || 0, recebidas: cont.recebidas || 0 },
      mensagens: lista.map(m => ({ id: m.id, direcao: m.direction, quem: m.full_name || m.guest_name || "", telefone: m.phone, tipo: AUTOMACOES[m.kind]?.nome || ({ resposta: "Resposta automática", assistente: "Corpus Assistente", equipe: "Resposta da equipe", teste: "Teste", botao: "Botão", text: "Texto", texto: "Texto" })[m.kind] || m.kind,
        modelo: m.template, texto: m.body, situacao: m.status, rotulo: ROT_WA[m.status] || m.status, erro: m.error, quando: m.created_at, consulta: m.appointment_id ? { id: m.appointment_id, data: m.date, hora: m.time } : null })),
      tarefasFalhas: db.q("SELECT j.id, j.kind, j.ref_id, j.last_error, j.attempts, j.updated_at FROM jobs j WHERE j.status='falhou' ORDER BY j.updated_at DESC LIMIT 50")
    };
  }

  // ----- Google Agenda (profissional conecta a própria agenda)
  if (rota === "/integracoes/google" && met === "GET") {
    if (!prof && !admin) fal("proibido", 403, "Acesso negado.");
    const c = prof ? contaGoogle(db, u.id) : null;
    return { configurado: googleAtivo(env), conta: c ? { email: c.account_email, status: c.status, ultimaLeitura: c.last_sync_at, erro: c.last_error } : null,
      ocupados: prof ? db.um("SELECT COUNT(*) n FROM external_busy WHERE professional_id=?", u.id).n : 0 };
  }
  if (rota === "/integracoes/google/conectar" && met === "POST") {
    if (!prof) fal("proibido", 403, "Só o profissional conecta a própria agenda.");
    return { url: await googleUrlConexao(db, env, u, origem) };
  }
  if (rota === "/integracoes/google/desconectar" && met === "POST") {
    if (!prof) fal("proibido", 403, "Acesso negado.");
    await googleDesconectar(db, env, u.id);
    db.audit(u, "google_desconectado", { tipo: "integration", id: "google" });
    return { ok: true };
  }
  if (rota === "/integracoes/google/sincronizar" && met === "POST") {
    if (!prof) fal("proibido", 403, "Acesso negado.");
    if (!googleConectado(db, u.id)) fal("dados_invalidos", 400, "Conecte a Google Agenda primeiro.");
    if (db.estourou("gsync:" + u.id, 12, 60 * 60e3)) fal("limite", 429, "Muitas sincronizações seguidas. Aguarde alguns minutos.");
    try { const r = await googleBuscarOcupados(db, env, u.id); return { ok: true, ...r }; }
    catch (e) { db.run("UPDATE integration_accounts SET last_error=? WHERE user_id=? AND provider='google'", String(e.message).slice(0, 200), u.id); fal("integracao", 502, "O Google não respondeu agora. Tente de novo em instantes."); }
  }

  // ----- conversas do WhatsApp e Corpus Assistente (Fase 5)
  if (rota.startsWith("/integracoes/conversas") || rota === "/integracoes/assistente") return conversasApi(db, env, u, rota, met, b, url, { waAtivo: waAtivo(env) });

  // ----- preferências de comunicação do paciente
  if (rota === "/integracoes/preferencias" && u.role === "patient") {
    if (met === "PUT") {
      const t = agora(), wa = b.whatsapp ? 1 : 0, pos = b.posConsulta && b.whatsapp ? 1 : 0;
      db.run(`INSERT INTO comm_prefs(user_id,whatsapp,pos_consulta,source,updated_at) VALUES(?,?,?,'portal',?)
        ON CONFLICT(user_id) DO UPDATE SET whatsapp=excluded.whatsapp, pos_consulta=excluded.pos_consulta, source='portal', updated_at=excluded.updated_at`, u.id, wa, pos, t);
      if (wa) { const p = db.um("SELECT phone FROM patient_profiles WHERE user_id=?", u.id); if (p?.phone) db.run("DELETE FROM wa_optout WHERE phone=?", telIntl(p.phone)); }
      db.audit(u, "preferencias_comunicacao", { tipo: "comm_prefs", id: u.id, paciente: u.id });
    }
    const p = db.um("SELECT * FROM comm_prefs WHERE user_id=?", u.id), tel = db.um("SELECT phone FROM patient_profiles WHERE user_id=?", u.id)?.phone;
    return { whatsapp: p?.whatsapp === 1, posConsulta: p?.pos_consulta === 1, telefone: tel || "", atualizado: p?.updated_at || null };
  }
  fal("nao_encontrado", 404, "Não encontrado.");
}
