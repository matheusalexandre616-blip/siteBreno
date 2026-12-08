// ============================================================================
// CORPUS INTELLIGENCE · Corpus Assistente (Fase 5)
//
// Secretária virtual no WhatsApp oficial (webhook da Meta), com IA (Claude, API da Anthropic).
//  - Recebe a mensagem, identifica o pedido e responde só com dados reais do sistema, obtidos por
//    ferramentas: informações da clínica, profissionais e serviços, horários livres, consultas do próprio
//    número.
//  - Agendar ou remarcar: a IA só PROPÕE. A consulta é gravada quando o paciente responde SIM, e quem
//    grava é o motor de agendamento, não a IA.
//  - Nunca diagnostica, prescreve, interpreta exames nem muda orientações. Dúvida clínica, reclamação ou
//    pedido fora do escopo vai para a equipe (encaminhar_humano), e o robô para de responder naquela conversa.
//  - A equipe pode ASSUMIR o atendimento a qualquer momento. Com isso o robô fica suspenso na conversa.
//  - LGPD: desligado por padrão. Só liga depois de a administração confirmar que avaliou a base legal e o
//    contrato com o provedor de IA. A IA não recebe telefone, prontuário nem dados de saúde do cadastro. Recebe
//    só o texto da própria conversa (últimas 24 h), o primeiro nome e as informações públicas da clínica.
// ============================================================================

import { CLINICA, SERVICOS } from "../../public/clinica/js/clinica.js";
import { ABERTAS, SITUACOES, livres, nomeServico, criarConsulta, remarcar, enfileirar, logIntegracao, historico } from "./agenda-motor.js";

const agora = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const dBR = d => d.split("-").reverse().join("/");
const fal = (codigo, status, msg) => { const e = new Error(msg); e.codigo = codigo; e.status = status; throw e; };
const permanente = msg => { const e = new Error(msg); e.permanente = true; return e; };
const ext = (env, url) => env.PORTAL_DEV === "1" && env.TESTE_API_BASE ? env.TESTE_API_BASE + "/" + url.replace(/^https:\/\//, "") : url;
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: CLINICA.tz }).format(new Date());
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const diaSem = d => DIAS[new Date(d + "T12:00:00Z").getUTCDay()];

export const MODELO_PADRAO = "claude-opus-5-5";
export const assistenteCfg = db => ({ ativo: false, baseLegal: false, modelo: "", ...db.cfg("assistente_cfg", {}) });
export const assistenteFaltando = env => ["ANTHROPIC_API_KEY"].filter(k => !env[k]);
const telMesmo = async (a, b) => (await import("./integracoes.js")).mesmoTelefone(a, b);

// ---------------------------------------------------------------- conversas
export function conversa(db, tel) { return db.um("SELECT * FROM wa_conversas WHERE phone=?", tel); }
function abrirConversa(db, tel, userId, nome) {
  let c = conversa(db, tel);
  if (!c) {
    const t = agora();
    db.run("INSERT INTO wa_conversas(id,phone,user_id,nome,estado,bot,created_at,updated_at) VALUES(?,?,?,?,'aberta',1,?,?)", uid(), tel, userId || null, nome || null, t, t);
    c = conversa(db, tel);
  }
  return c;
}

// mensagem livre recebida: decide quem responde (Corpus Assistente, confirmação automática ou equipe)
export function conversaRecebida(db, env, { tel, userId, nomePerfil, texto, wamid, waAtivo }) {
  const t = agora();
  const c = abrirConversa(db, tel, userId, nomePerfil);
  const reabre = c.estado === "resolvida";
  db.run(`UPDATE wa_conversas SET nao_lidas=nao_lidas+1, ultima_in=?, pendente_desde=COALESCE(pendente_desde, ?), user_id=COALESCE(user_id, ?), nome=COALESCE(nome, ?),
    estado=CASE WHEN estado='humano' THEN 'humano' ELSE 'aberta' END, bot=CASE WHEN ? THEN 1 ELSE bot END, updated_at=? WHERE id=?`,
    t, t, userId || null, nomePerfil || null, reabre ? 1 : 0, t, c.id);
  const atual = conversa(db, tel);
  // confirmação de uma proposta feita pelo assistente (decisão do sistema, não da IA)
  const resp = String(texto || "").trim().toUpperCase().replace(/[.!]/g, "");
  if (atual.proposta && ["SIM", "CONFIRMO", "PODE MARCAR", "PODE CONFIRMAR"].includes(resp)) {
    confirmarProposta(db, atual); return "confirmacao";
  }
  if (atual.proposta && ["NAO", "NÃO"].includes(resp)) {
    db.run("UPDATE wa_conversas SET proposta=NULL, proposta_em=NULL WHERE id=?", atual.id);
  }
  const cfg = assistenteCfg(db);
  if (cfg.ativo && cfg.baseLegal && atual.bot && atual.estado !== "humano" && waAtivo && !assistenteFaltando(env).length) {
    enfileirar(db, "assistente", atual.id, Date.now(), { wamid }, `asst:${wamid}`);
    return "assistente";
  }
  return "equipe";
}

// registra a saída de uma resposta (tempo de resposta e estado "aguardando o paciente")
export function registrarSaida(db, tel) {
  const c = conversa(db, tel); if (!c) return;
  const t = agora(), delta = c.pendente_desde ? Date.now() - Date.parse(c.pendente_desde) : null;
  db.run(`UPDATE wa_conversas SET ultima_out=?, pendente_desde=NULL, resp_total_ms=resp_total_ms+?, resp_n=resp_n+?,
    estado=CASE WHEN estado IN ('humano','resolvida') THEN estado ELSE 'aguardando' END, updated_at=? WHERE id=?`, t, delta ?? 0, delta == null ? 0 : 1, t, c.id);
}

function responder(db, c, texto) {
  enfileirar(db, "wa_texto", null, Date.now(), { para: c.phone, texto, autor: "assistente" }, `asstresp:${c.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`);
}

function confirmarProposta(db, c) {
  const p = JSON.parse(c.proposta || "{}");
  db.run("UPDATE wa_conversas SET proposta=NULL, proposta_em=NULL WHERE id=?", c.id);
  if (!c.proposta_em || Date.parse(c.proposta_em) < Date.now() - 30 * 60e3) { responder(db, c, "Essa proposta de horário expirou. Me diga de novo o dia que prefere e eu confiro os horários livres."); return; }
  const prof = db.profPorSlug(p.profissional);
  const ator = { id: null, role: "assistente" };
  try {
    if (p.tipo === "remarcar") {
      const a = db.um("SELECT * FROM appointments WHERE id=?", p.consulta);
      if (!a || !ABERTAS.includes(a.status)) throw Object.assign(new Error("Consulta não está mais em aberto."), { codigo: "x" });
      remarcar(db, ator, a, { data: p.data, hora: p.hora, publico: true, motivo: "Pedido pelo WhatsApp (Corpus Assistente)" });
      responder(db, c, `Pronto! Sua consulta foi remarcada para ${diaSem(p.data)}, ${dBR(p.data)}, às ${p.hora}, com ${prof?.nome || "o profissional"}. Você vai receber a confirmação por aqui.`);
    } else {
      const { id } = criarConsulta(db, ator, { profId: prof?.id, pacienteId: c.user_id || null, nome: c.user_id ? null : p.nome, telefone: c.user_id ? null : c.phone.replace(/^55/, ""),
        data: p.data, hora: p.hora, servico: p.servico, canal: "assistente", publico: true, waConsent: true, chave: p.chave });
      db.notificar(prof.id, "Novo agendamento pelo WhatsApp", `${dBR(p.data)} às ${p.hora}`, "agenda");
      for (const ad of db.admins()) db.notificar(ad.id, "Agendamento feito pelo Corpus Assistente", `${nomeServico(db, p.servico)} · ${dBR(p.data)} às ${p.hora}`, "agenda");
      historico(db, ator, id, "assistente", { conversa: c.id });
      responder(db, c, `Consulta marcada: ${nomeServico(db, p.servico)} com ${prof.nome}, ${diaSem(p.data)}, ${dBR(p.data)}, às ${p.hora}. Endereço: ${CLINICA.endereco.replace(" · ", ", ")}, ${CLINICA.cidade.replace(" · ", " - ")}. Você vai receber a confirmação e os lembretes por aqui.`);
    }
    logIntegracao(db, "assistente", p.tipo || "agendar", "confirmado", c.id);
  } catch (e) {
    if (!e.codigo) throw e;
    responder(db, c, "Esse horário acabou de ficar indisponível. Quer que eu veja outras opções?");
    logIntegracao(db, "assistente", p.tipo || "agendar", "recusado", c.id, e.message);
  }
}

// ---------------------------------------------------------------- ferramentas da IA (dados reais do sistema)
const profsAtivos = db => db.q("SELECT p.user_id FROM professional_profiles p JOIN users u ON u.id=p.user_id WHERE u.status<>'suspended' ORDER BY p.rowid").map(r => db.prof(r.user_id)).filter(p => p?.agendaOnline);
const FERRAMENTAS = [
  { name: "info_clinica", description: "Informações oficiais da clínica: endereço, contato, formas de pagamento, profissionais, especialidades, serviços com duração e horário de atendimento de cada profissional. Use antes de responder qualquer pergunta sobre a clínica.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false }, strict: true },
  { name: "horarios_livres", description: "Horários livres reais de um profissional para um serviço em uma data (AAAA-MM-DD). Consulte sempre antes de oferecer horários.",
    input_schema: { type: "object", properties: { profissional: { type: "string", description: "identificador do profissional (campo id em info_clinica)" }, servico: { type: "string", description: "identificador do serviço (campo id)" }, data: { type: "string", description: "AAAA-MM-DD" } }, required: ["profissional", "servico", "data"], additionalProperties: false }, strict: true },
  { name: "minhas_consultas", description: "Consultas futuras ligadas a este número de WhatsApp (para remarcar ou informar data e hora).",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false }, strict: true },
  { name: "propor_agendamento", description: "Registra uma PROPOSTA de nova consulta em horário livre. Não marca nada: o sistema marca só quando o paciente responder SIM. Depois de usar, peça ao paciente para responder SIM para confirmar.",
    input_schema: { type: "object", properties: { profissional: { type: "string" }, servico: { type: "string" }, data: { type: "string" }, hora: { type: "string", description: "HH:MM, um dos horários livres" }, nome: { type: "string", description: "nome completo do paciente" } }, required: ["profissional", "servico", "data", "hora", "nome"], additionalProperties: false }, strict: true },
  { name: "propor_remarcacao", description: "Registra uma PROPOSTA de novo horário para uma consulta existente (id vindo de minhas_consultas). O sistema remarca só quando o paciente responder SIM.",
    input_schema: { type: "object", properties: { consulta: { type: "string" }, data: { type: "string" }, hora: { type: "string" } }, required: ["consulta", "data", "hora"], additionalProperties: false }, strict: true },
  { name: "encaminhar_humano", description: "Passa a conversa para a equipe da clínica e encerra a participação do assistente. Use para dúvidas clínicas ou de saúde, exames, dietas, valores, reclamações, cancelamentos, pedidos ao profissional ou qualquer coisa que as ferramentas não respondam.",
    input_schema: { type: "object", properties: { motivo: { type: "string", description: "resumo curto do pedido, sem dados de saúde" } }, required: ["motivo"], additionalProperties: false }, strict: true }
];

async function executarFerramenta(db, c, nome, ent) {
  const dataOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d >= hoje();
  if (nome === "info_clinica") {
    const profs = profsAtivos(db);
    const hor = id => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(w => [DIAS[w], db.q("SELECT start_time i, end_time f FROM availability WHERE professional_id=? AND weekday=? ORDER BY start_time", id, w).map(r => `${r.i}-${r.f}`).join(", ") || "não atende"]));
    return { nome: CLINICA.nome, endereco: `${CLINICA.endereco.replace(" · ", ", ")}, ${CLINICA.cidade.replace(" · ", " - ")}`, whatsapp: CLINICA.whatsappExibicao, instagram: CLINICA.instagramUser,
      pagamento: CLINICA.pagamento, planoDeSaude: "Atendimento particular. Paciente com plano de saúde tem 50% de desconto (confirme detalhes com a recepção).",
      valores: "Não informar valores pelo assistente: a recepção informa.",
      profissionais: profs.map(p => ({ id: p.slug, nome: p.nome, especialidade: p.especialidade, registro: p.registro || undefined, areas: p.areas, servicos: p.servicos.map(s => ({ id: s, nome: nomeServico(db, s) })), horario: hor(p.id) })),
      servicos: Object.keys(SERVICOS).map(id => ({ id, nome: nomeServico(db, id), duracaoMin: db.um("SELECT duration_min FROM services WHERE id=?", id)?.duration_min, resumo: SERVICOS[id].resumo })),
      hoje: `${diaSem(hoje())}, ${hoje()}` };
  }
  if (nome === "horarios_livres") {
    const p = db.profPorSlug(ent.profissional);
    if (!p || !p.agendaOnline) return { erro: "profissional não encontrado" };
    if (!p.servicos.includes(ent.servico)) return { erro: "este profissional não faz esse serviço", servicos: p.servicos };
    if (!dataOk(ent.data)) return { erro: "data inválida ou no passado" };
    return { profissional: p.nome, servico: nomeServico(db, ent.servico), data: ent.data, diaDaSemana: diaSem(ent.data), horarios: livres(db, p.id, ent.servico, ent.data, { publico: true }) };
  }
  if (nome === "minhas_consultas") {
    const tel = c.phone, lista = [];
    for (const a of db.q("SELECT a.*, pp.phone pphone, pp.guardian_phone gphone FROM appointments a LEFT JOIN patient_profiles pp ON pp.user_id=a.patient_id WHERE a.date>=? AND a.status IN ('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado') ORDER BY a.date, a.time", hoje()))
      if (await telMesmo(a.pphone || a.guest_phone, tel) || (a.gphone && await telMesmo(a.gphone, tel)))
        lista.push({ id: a.id, servico: nomeServico(db, a.service), servicoId: a.service, profissional: db.prof(a.professional_id)?.nome, profissionalId: db.prof(a.professional_id)?.slug, data: a.date, diaDaSemana: diaSem(a.date), hora: a.time, situacao: SITUACOES[a.status] });
    return { consultas: lista };
  }
  if (nome === "propor_agendamento") {
    const p = db.profPorSlug(ent.profissional);
    if (!p || !p.servicos.includes(ent.servico) || !dataOk(ent.data)) return { erro: "dados inválidos" };
    if (!livres(db, p.id, ent.servico, ent.data, { publico: true }).includes(ent.hora)) return { erro: "horário não está livre; consulte horarios_livres de novo" };
    const nomeP = String(ent.nome || "").trim().slice(0, 100);
    if (!c.user_id && nomeP.split(/\s+/).length < 2) return { erro: "peça o nome completo do paciente antes de propor" };
    db.run("UPDATE wa_conversas SET proposta=?, proposta_em=? WHERE id=?", JSON.stringify({ tipo: "agendar", profissional: p.slug, servico: ent.servico, data: ent.data, hora: ent.hora, nome: nomeP, chave: uid() }), agora(), c.id);
    return { ok: true, resumo: `${nomeServico(db, ent.servico)} com ${p.nome}, ${diaSem(ent.data)}, ${dBR(ent.data)}, às ${ent.hora}`, instrucao: "Peça ao paciente para responder SIM para confirmar. Diga que, ao confirmar, ele recebe a confirmação e os lembretes desta consulta por este WhatsApp." };
  }
  if (nome === "propor_remarcacao") {
    const { consultas } = await executarFerramenta(db, c, "minhas_consultas", {});
    const a = consultas.find(x => x.id === ent.consulta);
    if (!a) return { erro: "consulta não encontrada para este número" };
    const p = db.profPorSlug(a.profissionalId);
    if (!dataOk(ent.data) || !livres(db, p.id, a.servicoId, ent.data, { publico: true }).includes(ent.hora)) return { erro: "horário não está livre; consulte horarios_livres" };
    db.run("UPDATE wa_conversas SET proposta=?, proposta_em=? WHERE id=?", JSON.stringify({ tipo: "remarcar", consulta: a.id, profissional: p.slug, servico: a.servicoId, data: ent.data, hora: ent.hora }), agora(), c.id);
    return { ok: true, resumo: `de ${dBR(a.data)} às ${a.hora} para ${diaSem(ent.data)}, ${dBR(ent.data)}, às ${ent.hora}`, instrucao: "Peça ao paciente para responder SIM para confirmar a remarcação." };
  }
  if (nome === "encaminhar_humano") {
    const motivo = String(ent.motivo || "").slice(0, 200);
    db.run("UPDATE wa_conversas SET estado='humano', bot=0, updated_at=? WHERE id=?", agora(), c.id);
    for (const ad of db.admins()) db.notificar(ad.id, "Conversa encaminhada para a equipe", motivo || "Veja na Central de mensagens", "mensagens");
    logIntegracao(db, "assistente", "encaminhar", "humano", c.id);
    return { ok: true, instrucao: "Avise que a equipe da clínica vai continuar o atendimento por aqui em breve." };
  }
  return { erro: "ferramenta desconhecida" };
}

const SISTEMA = `Você é o Corpus Assistente, a secretária virtual da Clínica Corpus (Nutrição Avançada, Sete Lagoas/MG) no WhatsApp oficial da clínica.

Como responder:
- Português do Brasil, tom acolhedor e profissional, mensagens curtas (no máximo 4 frases), sem markdown.
- Informações sobre a clínica, profissionais, serviços, horários e consultas vêm SÓ das ferramentas. Se a ferramenta não traz a informação, diga que vai passar para a equipe e use encaminhar_humano. Nunca invente endereço, horário, preço, convênio, preparo de exame ou qualquer dado.
- Não informe valores em reais: a recepção informa.

Limites (obrigatórios):
- Nunca faça diagnóstico, não prescreva dieta, suplemento ou medicamento, não interprete exames e não altere orientações de profissionais. Para qualquer dúvida de saúde, use encaminhar_humano e diga que o profissional ou a equipe responderá.
- Em sinais de urgência (dor forte, falta de ar, desmaio, ideias de se machucar), oriente procurar atendimento imediato (SAMU 192 ou pronto-socorro) e use encaminhar_humano.
- Não peça nem repita dados de saúde, CPF ou documentos.

Agendamento:
- Descubra o serviço, o profissional (ou sugira pela especialidade) e o dia. Consulte horarios_livres e ofereça até 4 horários.
- Para marcar, use propor_agendamento com o nome completo. Para remarcar, use minhas_consultas e depois propor_remarcacao. Nunca diga que a consulta está marcada: diga que, para confirmar, o paciente deve responder SIM.
- Cancelamentos e pedidos ao profissional: encaminhar_humano.`;

// executa uma rodada do assistente para a conversa (chamado pela fila)
export async function assistenteResponder(db, env, job) {
  const c = db.um("SELECT * FROM wa_conversas WHERE id=?", job.ref_id);
  if (!c) return { ignorado: "conversa removida" };
  const cfg = assistenteCfg(db);
  if (!cfg.ativo || !cfg.baseLegal) return { ignorado: "Corpus Assistente desligado" };
  if (!c.bot || c.estado === "humano") return { ignorado: "equipe assumiu a conversa" };
  if (assistenteFaltando(env).length) return { ignorado: "chave da IA não configurada" };
  // última mensagem do paciente ainda sem resposta? (várias mensagens seguidas geram uma resposta só)
  const ultimaIn = db.um("SELECT created_at FROM wa_messages WHERE phone=? AND direction='in' ORDER BY created_at DESC LIMIT 1", c.phone);
  if (c.ultima_out && ultimaIn && c.ultima_out > ultimaIn.created_at) return { ignorado: "já respondida" };
  // histórico das últimas 24 h, só texto (sem telefone, sem cadastro)
  const desde = new Date(Date.now() - 24 * 3600e3).toISOString();
  const msgs = [];
  for (const m of db.q("SELECT direction, body, kind FROM wa_messages WHERE phone=? AND created_at>? AND body IS NOT NULL AND kind NOT IN ('teste') ORDER BY created_at", c.phone, desde).slice(-30)) {
    const role = m.direction === "in" ? "user" : "assistant", texto = String(m.body).slice(0, 1500);
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += "\n" + texto; else msgs.push({ role, content: texto });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length) return { ignorado: "sem mensagem do paciente" };
  const primeiroNome = c.user_id ? String(db.nomePaciente(c.user_id) || "").split(/\s+/)[0] : "";
  const sistema = SISTEMA + `\n\nData de hoje: ${diaSem(hoje())}, ${hoje()} (fuso de Brasília).${primeiroNome ? ` O paciente já tem cadastro e se chama ${primeiroNome}.` : " O número não tem cadastro na clínica."}`;
  let texto = "";
  for (let volta = 0; volta < 6; volta++) {
    const r = await fetch(ext(env, "https://api.anthropic.com/v1/messages"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21", "anthropic-beta": "server-side-fallback-2026-07-01" },
      body: JSON.stringify({ model: cfg.modelo || env.ASSISTENTE_MODELO || MODELO_PADRAO, max_tokens: 4000, system: sistema, tools: FERRAMENTAS, messages: msgs,
        output_config: { effort: "low" }, fallbacks: "default" })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = `IA ${r.status}${j.error?.type ? " · " + j.error.type : ""}${j.error?.message ? " · " + String(j.error.message).slice(0, 160) : ""}`;
      throw r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408 ? permanente(m) : new Error(m);
    }
    if (j.stop_reason === "refusal") { texto = ""; break; }
    msgs.push({ role: "assistant", content: j.content });
    const usos = (j.content || []).filter(b => b.type === "tool_use");
    if (j.stop_reason !== "tool_use" || !usos.length) { texto = (j.content || []).filter(b => b.type === "text").map(b => b.text).join("\n").trim(); break; }
    const resultados = [];
    for (const u of usos) {
      let saida; try { saida = await executarFerramenta(db, c, u.name, u.input || {}); } catch (e) { saida = { erro: "falha interna" }; }
      resultados.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(saida), ...(saida?.erro ? { is_error: true } : {}) });
    }
    msgs.push({ role: "user", content: resultados });
  }
  const atual = db.um("SELECT * FROM wa_conversas WHERE id=?", c.id);
  if (!texto) {
    // sem resposta segura: a equipe assume
    if (atual.bot) await executarFerramenta(db, atual, "encaminhar_humano", { motivo: "Assistente não conseguiu responder" });
    texto = "Vou passar sua mensagem para a equipe da clínica, que responde por aqui em breve.";
  }
  enfileirar(db, "wa_texto", null, Date.now(), { para: c.phone, texto: texto.slice(0, 1500), autor: "assistente" }, `asstresp:${job.id}`);
  return { enviado: "Corpus Assistente" };
}

// ---------------------------------------------------------------- API da Central de mensagens (conversas)
export async function conversasApi(db, env, u, rota, met, b, url, { waAtivo }) {
  if (u.role !== "admin") fal("proibido", 403, "Acesso negado.");
  const resumo = c => {
    const ult = db.um("SELECT body, direction, created_at FROM wa_messages WHERE phone=? ORDER BY created_at DESC LIMIT 1", c.phone);
    return { id: c.id, nome: (c.user_id ? db.nomePaciente(c.user_id) : "") || c.nome || "Sem cadastro", cadastrado: Boolean(c.user_id), telefone: c.phone, estado: c.estado, robo: Boolean(c.bot),
      naoLidas: c.nao_lidas, ultima: ult ? { texto: String(ult.body || "").slice(0, 120), direcao: ult.direction, em: ult.created_at } : null,
      tempoMedioMin: c.resp_n ? Math.round(c.resp_total_ms / c.resp_n / 60000 * 10) / 10 : null, aguardandoDesde: c.pendente_desde, proposta: Boolean(c.proposta) };
  };
  if (rota === "/integracoes/conversas" && met === "GET") {
    const f = url.searchParams.get("estado") || "";
    const onde = ["aberta", "aguardando", "humano", "resolvida"].includes(f) ? "WHERE estado=?" : "";
    const lista = db.q(`SELECT * FROM wa_conversas ${onde} ORDER BY COALESCE(ultima_in, updated_at) DESC LIMIT 200`, ...(onde ? [f] : []));
    const cont = Object.fromEntries(db.q("SELECT estado, COUNT(*) n FROM wa_conversas GROUP BY estado").map(r => [r.estado, r.n]));
    const tot = db.um("SELECT SUM(resp_total_ms) t, SUM(resp_n) n, SUM(nao_lidas) l FROM wa_conversas");
    const cfg = assistenteCfg(db);
    return { conversas: lista.map(resumo), contagem: { aberta: cont.aberta || 0, aguardando: cont.aguardando || 0, humano: cont.humano || 0, resolvida: cont.resolvida || 0, naoLidas: tot.l || 0 },
      tempoMedioMin: tot.n ? Math.round(tot.t / tot.n / 60000 * 10) / 10 : null,
      assistente: { ativo: cfg.ativo && cfg.baseLegal, baseLegal: cfg.baseLegal, faltando: assistenteFaltando(env), modelo: cfg.modelo || env.ASSISTENTE_MODELO || MODELO_PADRAO, whatsapp: waAtivo } };
  }
  if (rota === "/integracoes/assistente" && met === "PUT") {
    const ativo = b.ativo === true, baseLegal = b.baseLegal === true;
    if (ativo && !baseLegal) fal("dados_invalidos", 400, "Para ligar, confirme que a clínica avaliou a base legal (LGPD) e o contrato com o provedor de IA.");
    const modelo = b.modelo ? String(b.modelo).trim() : "";
    if (modelo && !/^claude-[a-z0-9-]{3,40}$/.test(modelo)) fal("dados_invalidos", 400, "Modelo inválido.");
    db.run("INSERT OR REPLACE INTO settings VALUES('assistente_cfg', ?)", JSON.stringify({ ativo, baseLegal, modelo }));
    db.audit(u, ativo ? "assistente_ligado" : "assistente_desligado", { tipo: "settings", id: "assistente_cfg" });
    return { ok: true };
  }
  const m = rota.match(/^\/integracoes\/conversas\/([0-9a-f-]{36})(?:\/(assumir|devolver|resolver|responder))?$/);
  if (!m) fal("nao_encontrado", 404, "Não encontrado.");
  const c = db.um("SELECT * FROM wa_conversas WHERE id=?", m[1]); if (!c) fal("nao_encontrado", 404, "Conversa não encontrada.");
  const acao = m[2], t = agora();
  if (!acao && met === "GET") {
    db.run("UPDATE wa_conversas SET nao_lidas=0 WHERE id=?", c.id);
    db.audit(u, "conversa_aberta", { tipo: "wa_conversa", id: c.id, paciente: c.user_id || null });
    const msgs = db.q("SELECT * FROM wa_messages WHERE phone=? ORDER BY created_at DESC LIMIT 100", c.phone).reverse();
    const ultIn = db.um("SELECT created_at FROM wa_messages WHERE phone=? AND direction='in' ORDER BY created_at DESC LIMIT 1", c.phone);
    return { conversa: resumo(db.um("SELECT * FROM wa_conversas WHERE id=?", c.id)), janelaAberta: Boolean(ultIn && Date.parse(ultIn.created_at) > Date.now() - 24 * 3600e3),
      mensagens: msgs.map(x => ({ id: x.id, direcao: x.direction, texto: x.body || (x.template ? `[modelo ${x.template}]` : ""), tipo: x.kind, situacao: x.status, erro: x.error, em: x.created_at })) };
  }
  if (met !== "POST") fal("nao_encontrado", 404, "Não encontrado.");
  if (acao === "assumir") { db.run("UPDATE wa_conversas SET bot=0, estado='humano', assumido_por=?, updated_at=? WHERE id=?", u.id, t, c.id); db.audit(u, "conversa_assumida", { tipo: "wa_conversa", id: c.id }); return { ok: true }; }
  if (acao === "devolver") { db.run("UPDATE wa_conversas SET bot=1, estado='aberta', assumido_por=NULL, updated_at=? WHERE id=?", t, c.id); db.audit(u, "conversa_devolvida", { tipo: "wa_conversa", id: c.id }); return { ok: true }; }
  if (acao === "resolver") { db.run("UPDATE wa_conversas SET estado='resolvida', nao_lidas=0, pendente_desde=NULL, proposta=NULL, updated_at=? WHERE id=?", t, c.id); db.audit(u, "conversa_resolvida", { tipo: "wa_conversa", id: c.id }); return { ok: true }; }
  if (acao === "responder") {
    const texto = String(b.texto || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, 1500);
    if (!texto) fal("dados_invalidos", 400, "Escreva a mensagem.");
    if (!waAtivo) fal("nao_configurado", 400, "WhatsApp Business ainda não configurado.");
    const ultIn = db.um("SELECT created_at FROM wa_messages WHERE phone=? AND direction='in' ORDER BY created_at DESC LIMIT 1", c.phone);
    if (!ultIn || Date.parse(ultIn.created_at) < Date.now() - 24 * 3600e3) fal("janela", 400, "Passaram mais de 24 h desde a última mensagem do paciente: pela regra da Meta, só modelos aprovados podem ser enviados agora.");
    // quem responde à mão assume a conversa (o robô não fala junto)
    db.run("UPDATE wa_conversas SET bot=0, estado='humano', assumido_por=?, nao_lidas=0, updated_at=? WHERE id=?", u.id, t, c.id);
    enfileirar(db, "wa_texto", null, Date.now(), { para: c.phone, texto, autor: "equipe" }, `equipe:${c.id}:${Date.now()}`);
    db.audit(u, "conversa_respondida", { tipo: "wa_conversa", id: c.id });
    return { ok: true };
  }
  fal("nao_encontrado", 404, "Não encontrado.");
}
