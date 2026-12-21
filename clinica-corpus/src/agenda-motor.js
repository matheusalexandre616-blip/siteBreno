// ============================================================================
// CORPUS INTELLIGENCE · motor de agendamento (Fase 2)
//
// Fluxo único para criar, remarcar, mudar a situação e cancelar consultas, usado por todos os canais
// (site, portal do paciente, profissional, recepção e, nas próximas fases, WhatsApp e assistente).
// O banco (SQLite do Durable Object PortalDB) é a fonte principal da agenda.
//
// Garantias:
//  - verificação de disponibilidade (horário de atendimento, bloqueios, intervalo entre consultas) e de
//    conflito dentro de um trecho síncrono: no Durable Object nenhuma outra requisição entra no meio,
//    então dois pedidos simultâneos para o mesmo horário não passam os dois;
//  - idempotência: a criação aceita uma chave única (idem_key) e devolve a mesma consulta se repetida;
//  - controle de versão (version): alterações com versão antiga são recusadas (edição concorrente);
//  - fila de tarefas (tabela jobs) com chave de deduplicação, novas tentativas com espera crescente e
//    execução pelo alarme do Durable Object (sem serviço externo);
//  - histórico de cada operação (appointment_history).
// ============================================================================

import { PROFISSIONAIS, SERVICOS, REGRAS_AGENDA, CLINICA } from "../../public/clinica/js/clinica.js";
import { instante, diaSemana } from "../../public/clinica/js/slots.js";
import { emailAtivo } from "./portal-email.js";

export const SITUACOES = {
  agendada: "Agendada", aguardando_confirmacao: "Aguardando confirmação", confirmada: "Confirmada", chegou: "Paciente chegou",
  em_atendimento: "Em atendimento", realizada: "Realizada", reagendamento_solicitado: "Reagendamento", cancelada: "Cancelada", falta: "Falta"
};
export const CANAIS = { site: "Site", paciente: "Portal do paciente", profissional: "Profissional", admin: "Recepção", whatsapp: "WhatsApp", assistente: "Corpus Assistente", cuidado: "Lembrete de cuidado" };
// a realizar (ainda podem ser confirmadas, remarcadas ou canceladas)
export const ABERTAS = ["agendada", "aguardando_confirmacao", "confirmada", "reagendamento_solicitado"];
export const TRANSICOES = {
  agendada: ["aguardando_confirmacao", "confirmada", "chegou", "em_atendimento", "reagendamento_solicitado", "cancelada", "falta"],
  aguardando_confirmacao: ["confirmada", "agendada", "chegou", "em_atendimento", "reagendamento_solicitado", "cancelada", "falta"],
  confirmada: ["chegou", "em_atendimento", "reagendamento_solicitado", "cancelada", "falta", "agendada"],
  reagendamento_solicitado: ["confirmada", "agendada", "cancelada", "falta"],
  chegou: ["em_atendimento", "realizada", "confirmada", "falta"],
  em_atendimento: ["realizada", "chegou"],
  falta: ["confirmada"],
  realizada: [], cancelada: []
};

const pad = n => String(n).padStart(2, "0");
export const toMin = s => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
export const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const agora = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const dBR = d => d.split("-").reverse().join("/");

// ---------------------------------------------------------------- migração (chamada no construtor do PortalDB)
const APPT_V2 = `CREATE TABLE appointments_v2(
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES users(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  guest_name TEXT, guest_phone TEXT, guest_email TEXT,
  date TEXT NOT NULL, time TEXT NOT NULL, duration_min INTEGER NOT NULL, service TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('agendada','aguardando_confirmacao','confirmada','chegou','em_atendimento','realizada','reagendamento_solicitado','cancelada','falta')),
  notes TEXT, source TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT,
  version INTEGER NOT NULL DEFAULT 1, idem_key TEXT UNIQUE, cancel_reason TEXT, updated_by TEXT, rescheduled_from TEXT,
  google_event_id TEXT, google_etag TEXT, wa_consent INTEGER)`;
const APPT_COLS_ANTIGAS = "id,patient_id,professional_id,guest_name,guest_phone,guest_email,date,time,duration_min,service,status,notes,source,created_by,created_at,updated_at";

export function migrarAgenda(db, ctx) {
  // 1) situações novas na tabela de consultas (o CHECK do SQLite só muda recriando a tabela)
  const sql = db.um("SELECT sql FROM sqlite_master WHERE type='table' AND name='appointments'")?.sql || "";
  if (sql && !sql.includes("aguardando_confirmacao")) {
    ctx.storage.transactionSync(() => {
      // ordem importa: com a tabela nova já no lugar, a reinserção das linhas "religa" os atendimentos
      // que apontam para as consultas (o contador de chaves estrangeiras adiadas volta a zero)
      db.sql.exec("PRAGMA defer_foreign_keys = ON");
      db.sql.exec("DROP TABLE IF EXISTS appointments_v2");
      db.sql.exec("DROP TABLE IF EXISTS appointments_copia");
      db.sql.exec(APPT_V2);
      db.sql.exec(`CREATE TABLE appointments_copia AS SELECT ${APPT_COLS_ANTIGAS} FROM appointments`);
      db.sql.exec("DROP TABLE appointments");
      db.sql.exec("ALTER TABLE appointments_v2 RENAME TO appointments");
      db.sql.exec(`INSERT INTO appointments(${APPT_COLS_ANTIGAS}) SELECT ${APPT_COLS_ANTIGAS} FROM appointments_copia`);
      db.sql.exec("DROP TABLE appointments_copia");
      db.sql.exec("CREATE INDEX IF NOT EXISTS ix_appt_prof ON appointments(professional_id, date)");
      db.sql.exec("CREATE INDEX IF NOT EXISTS ix_appt_pat ON appointments(patient_id, date)");
      db.sql.exec("CREATE INDEX IF NOT EXISTS ix_appt_date ON appointments(date, status)");
    });
  }
  // 1b) autorização de WhatsApp registrada na própria consulta (Fase 4)
  if (!db.q("PRAGMA table_info(appointments)").some(c => c.name === "wa_consent")) db.sql.exec("ALTER TABLE appointments ADD COLUMN wa_consent INTEGER");
  // 2) serviços com duração e intervalo editáveis
  for (const [id, s] of Object.entries(SERVICOS))
    db.run("INSERT OR IGNORE INTO services(id,name,duration_min,buffer_min,active,updated_at) VALUES(?,?,?,?,1,?)", id, s.nome, s.min, 0, agora());
  // 3) horário de atendimento de cada profissional (parte do padrão do site, depois é editável)
  if (!db.um("SELECT 1 FROM settings WHERE key='disponibilidade_v1'")) {
    for (const p of PROFISSIONAIS) {
      const r = db.um("SELECT user_id FROM professional_profiles WHERE slug=?", p.id); if (!r) continue;
      if (db.um("SELECT 1 FROM availability WHERE professional_id=?", r.user_id)) continue;
      for (const [dia, janelas] of Object.entries(p.semana || {})) for (const [ini, fim] of janelas)
        db.run("INSERT OR IGNORE INTO availability VALUES(?,?,?,?)", r.user_id, Number(dia), ini, fim);
    }
    db.run("INSERT INTO settings VALUES('disponibilidade_v1','true')");
  }
}

// ---------------------------------------------------------------- regras e disponibilidade
export const regras = db => ({ ...REGRAS_AGENDA, lembrete24h: true, lembreteDia: true, lembreteDiaHora: "07:30", posConsulta: false, posConsultaHoras: 2, ...db.cfg("agenda_regras", {}) });
export const servico = (db, s) => db.um("SELECT * FROM services WHERE id=?", s);
export const duracao = (db, s) => servico(db, s)?.duration_min ?? SERVICOS[s]?.min ?? 60;
export const intervalo = (db, s) => servico(db, s)?.buffer_min ?? 0;
export const nomeServico = (db, s) => servico(db, s)?.name || SERVICOS[s]?.nome || s;
export const janelas = (db, profId, data) => db.q("SELECT start_time, end_time FROM availability WHERE professional_id=? AND weekday=? ORDER BY start_time", profId, diaSemana(data)).map(r => [r.start_time, r.end_time]);

// devolve null se o horário está livre, ou o motivo do conflito
// externo = considera compromissos da Google Agenda do profissional (encaixe pela equipe pode ignorar)
export function conflito(db, profId, data, hora, dur, serv, ignorar = "", { externo = true } = {}) {
  const s = toMin(hora), e = s + dur, eb = e + intervalo(db, serv);
  for (const a of db.q("SELECT id, time, duration_min, service FROM appointments WHERE professional_id=? AND date=? AND status<>'cancelada' AND id<>?", profId, data, ignorar)) {
    const as = toMin(a.time), ae = as + a.duration_min, aeb = ae + intervalo(db, a.service);
    if (s < aeb && as < eb) return { tipo: s < ae && as < e ? "consulta" : "intervalo", id: a.id };
  }
  for (const b of db.q("SELECT id, start_time, end_time, reason FROM schedule_blocks WHERE date=? AND removed_at IS NULL AND (professional_id IS NULL OR professional_id=?)", data, profId))
    if (s < toMin(b.end_time) && toMin(b.start_time) < e) return { tipo: "bloqueio", id: b.id, motivo: b.reason || "" };
  if (externo) for (const g of db.q("SELECT start_time, end_time FROM external_busy WHERE professional_id=? AND date=?", profId, data))
    if (s < toMin(g.end_time) && toMin(g.start_time) < e) return { tipo: "google" };
  return null;
}
export const dentroDoHorario = (db, profId, data, hora, dur) => janelas(db, profId, data).some(([i, f]) => toMin(hora) >= toMin(i) && toMin(hora) + dur <= toMin(f));

// horários livres de um dia (publico = aplica antecedência mínima e limite de dias, como no site)
export function livres(db, profId, serv, data, { publico = false, agoraMs = Date.now() } = {}) {
  const r = regras(db), dur = duracao(db, serv), out = [];
  const min = agoraMs + r.antecedenciaMinHoras * 3600e3, max = agoraMs + r.diasAFrente * 86400e3;
  for (const [ini, fim] of janelas(db, profId, data))
    for (let m = toMin(ini); m + dur <= toMin(fim); m += r.passoMin) {
      const t = instante(data, fromMin(m)).getTime();
      if (publico && (t < min || t > max)) continue;
      if (!publico && t < agoraMs - 15 * 60e3) continue;
      if (!conflito(db, profId, data, fromMin(m), dur, serv)) out.push(fromMin(m));
    }
  return out;
}

// ---------------------------------------------------------------- histórico e fila
export function historico(db, ator, apptId, acao, detalhe) {
  db.run("INSERT INTO appointment_history(appointment_id,at,actor_id,actor_role,action,detail) VALUES(?,?,?,?,?,?)",
    apptId, agora(), ator?.id || null, ator?.role || "sistema", acao, detalhe ? JSON.stringify(detalhe) : null);
}
export function enfileirar(db, tipo, refId, quando, payload = {}, chave) {
  const t = agora(); db._fila = true;
  db.run(`INSERT OR IGNORE INTO jobs(id,kind,ref_id,run_at,status,attempts,max_attempts,dedupe_key,payload,created_at,updated_at)
    VALUES(?,?,?,?,'pendente',0,5,?,?,?,?)`, uid(), tipo, refId, Math.max(Date.now(), quando), chave || `${tipo}:${refId}:${quando}`, JSON.stringify(payload), t, t);
}
export function cancelarTarefas(db, refId, tipos) {
  const lista = tipos ? tipos.map(x => `'${x.replace(/[^a-z_0-9]/g, "")}'`).join(",") : null;
  db.run(`UPDATE jobs SET status='cancelado', updated_at=? WHERE ref_id=? AND status='pendente'${lista ? ` AND kind IN (${lista})` : ""}`, agora(), refId);
}
export function logIntegracao(db, servico, acao, resultado, refId, detalhe) {
  db.run("INSERT INTO integration_logs(at,service,action,outcome,ref_id,detail) VALUES(?,?,?,?,?,?)", agora(), servico, acao, resultado, refId || null, detalhe ? String(detalhe).slice(0, 500) : null);
}

// programa as tarefas de uma consulta (versão atual): confirmação, lembretes, convite e sincronização
function programar(db, a, evento) {
  const r = regras(db), ini = instante(a.date, a.time).getTime(), fim = ini + a.duration_min * 60e3, v = a.version;
  const base = `${a.id}:v${v}`;
  // a tarefa guarda data, hora e profissional: muda de situação (ex.: aguardando confirmação) não invalida lembretes
  const pl = { v, d: a.date, t: a.time, p: a.professional_id };
  if (evento === "criada" || evento === "remarcada") {
    enfileirar(db, evento === "criada" ? "confirmacao" : "reagendamento", a.id, Date.now(), pl, `${evento}:${base}`);
    if (r.lembrete24h && ini - 24 * 3600e3 > Date.now() + 30 * 60e3) enfileirar(db, "lembrete_24h", a.id, ini - 24 * 3600e3, pl, `l24:${base}`);
    if (r.lembreteDia) {
      const quando = instante(a.date, r.lembreteDiaHora || "07:30").getTime();
      if (quando > Date.now() && quando < ini - 30 * 60e3) enfileirar(db, "lembrete_dia", a.id, quando, pl, `ldia:${base}`);
    }
    if (a.guest_email || a.patient_id) enfileirar(db, "convite_email", a.id, Date.now(), pl, `email:${base}`);
  }
  if (evento === "cancelada") enfileirar(db, "cancelamento", a.id, Date.now(), pl, `cancel:${base}`);
  if (evento === "realizada" && r.posConsulta) enfileirar(db, "pos_consulta", a.id, Math.max(Date.now(), fim + (r.posConsultaHoras || 2) * 3600e3), pl, `pos:${a.id}`);
  // sincronização com a agenda externa do profissional (Fase 3: só roda se a integração estiver autorizada)
  enfileirar(db, "google_sync", a.id, Date.now(), pl, `gsync:${base}:${evento}`);
}

// ---------------------------------------------------------------- operações
const fal = (codigo, status, msg) => { const e = new Error(msg); e.codigo = codigo; e.status = status; throw e; };
function msgConflito(c) {
  if (c.tipo === "google") return "O profissional tem um compromisso na Google Agenda nesse horário.";
  return c.tipo === "bloqueio" ? `Horário bloqueado${c.motivo ? ` (${c.motivo})` : ""}.` : c.tipo === "intervalo" ? "Horário colado em outra consulta: respeite o intervalo entre atendimentos." : "Já existe consulta nesse horário.";
}

export function criarConsulta(db, ator, d) {
  if (d.chave) { const ja = db.um("SELECT id, version FROM appointments WHERE idem_key=?", d.chave); if (ja) return { ok: true, id: ja.id, repetido: true }; }
  const p = db.prof(d.profId);
  if (!p || p.status === "suspended") fal("dados_invalidos", 400, "Profissional inválido.");
  if (!p.servicos.includes(d.servico) || !servico(db, d.servico)?.active) fal("dados_invalidos", 400, "Este profissional não atende esse serviço.");
  const dur = duracao(db, d.servico);
  if (d.publico) { if (!livres(db, p.id, d.servico, d.data, { publico: true }).includes(d.hora)) fal("horario_indisponivel", 409, "Horário fora da agenda ou já ocupado."); }
  else if (!d.foraDoHorario && !dentroDoHorario(db, p.id, d.data, d.hora, dur)) fal("fora_horario", 409, "Fora do horário de atendimento deste profissional.");
  const c = conflito(db, p.id, d.data, d.hora, dur, d.servico, "", { externo: !d.foraDoHorario });
  if (c) fal(c.tipo === "google" ? "conflito_google" : "conflito", 409, msgConflito(c));
  const id = uid(), t = agora();
  db.run(`INSERT INTO appointments(id,patient_id,professional_id,guest_name,guest_phone,guest_email,date,time,duration_min,service,status,notes,source,created_by,created_at,updated_at,version,idem_key,updated_by,wa_consent)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)`, id, d.pacienteId || null, p.id, d.pacienteId ? null : (d.nome || null), d.pacienteId ? null : (d.telefone || null), d.pacienteId ? null : (d.email || null),
    d.data, d.hora, dur, d.servico, d.status || "agendada", d.notas || null, d.canal, ator?.id || null, t, t, d.chave || null, ator?.id || null, d.waConsent ? 1 : null);
  const a = db.um("SELECT * FROM appointments WHERE id=?", id);
  historico(db, ator, id, "criada", { data: d.data, hora: d.hora, servico: d.servico, canal: d.canal, situacao: a.status, foraDoHorario: Boolean(d.foraDoHorario && !dentroDoHorario(db, p.id, d.data, d.hora, dur)) });
  programar(db, a, "criada");
  return { ok: true, id };
}

export function remarcar(db, ator, a, d) {
  if (d.versao != null && Number(d.versao) !== a.version) fal("versao", 409, "Esta consulta foi alterada por outra pessoa. Atualize a agenda.");
  if (!ABERTAS.includes(a.status)) fal("dados_invalidos", 400, "Só consultas a realizar podem ser remarcadas.");
  const profId = d.profId || a.professional_id, serv = d.servico || a.service, p = db.prof(profId);
  if (!p || p.status === "suspended" || !p.servicos.includes(serv)) fal("dados_invalidos", 400, "Profissional ou serviço inválido.");
  const dur = serv === a.service && profId === a.professional_id && d.manterDuracao ? a.duration_min : duracao(db, serv);
  if (d.publico) { if (!livres(db, profId, serv, d.data, { publico: true }).includes(d.hora)) fal("horario_indisponivel", 409, "Horário fora da agenda ou já ocupado."); }
  else if (!d.foraDoHorario && !dentroDoHorario(db, profId, d.data, d.hora, dur)) fal("fora_horario", 409, "Fora do horário de atendimento deste profissional.");
  const c = conflito(db, profId, d.data, d.hora, dur, serv, a.id, { externo: !d.foraDoHorario });
  if (c) fal(c.tipo === "google" ? "conflito_google" : "conflito", 409, msgConflito(c));
  const novo = d.confirmada ? "confirmada" : "agendada";
  db.run("UPDATE appointments SET date=?, time=?, duration_min=?, service=?, professional_id=?, status=?, version=version+1, rescheduled_from=?, updated_at=?, updated_by=? WHERE id=? AND version=?",
    d.data, d.hora, dur, serv, profId, novo, `${a.date} ${a.time}`, agora(), ator?.id || null, a.id, a.version);
  const b = db.um("SELECT * FROM appointments WHERE id=?", a.id);
  if (b.version === a.version) fal("versao", 409, "Esta consulta foi alterada por outra pessoa. Atualize a agenda.");
  historico(db, ator, a.id, "remarcada", { de: `${a.date} ${a.time}`, para: `${b.date} ${b.time}`, servico: serv !== a.service ? serv : undefined, profissional: profId !== a.professional_id ? db.prof(profId)?.nome : undefined, motivo: d.motivo || undefined });
  cancelarTarefas(db, a.id);
  programar(db, b, "remarcada");
  const txt = `${nomeServico(db, serv)}: ${dBR(b.date)} às ${b.time}`;
  if (b.patient_id && ator?.id !== b.patient_id) db.notificar(b.patient_id, "Consulta remarcada", `${txt} com ${p.nome}`, "consultas");
  if (ator?.id !== profId) db.notificar(profId, "Consulta remarcada", txt, "agenda");
  if (profId !== a.professional_id) db.notificar(a.professional_id, "Consulta transferida", `${dBR(a.date)} às ${a.time} passou para ${p.nome}`, "agenda");
  return { ok: true, versao: b.version };
}

export function mudarSituacao(db, ator, a, novo, { motivo = "", versao } = {}) {
  if (!SITUACOES[novo]) fal("dados_invalidos", 400, "Situação inválida.");
  if (versao != null && Number(versao) !== a.version) fal("versao", 409, "Esta consulta foi alterada por outra pessoa. Atualize a agenda.");
  if (a.status === novo) return { ok: true, versao: a.version };
  if (!TRANSICOES[a.status]?.includes(novo)) fal("transicao", 400, `Não é possível passar de "${SITUACOES[a.status]}" para "${SITUACOES[novo]}".`);
  if (["chegou", "em_atendimento", "realizada", "falta"].includes(novo) && instante(a.date, a.time).getTime() > Date.now() + 2 * 3600e3)
    fal("dados_invalidos", 400, "Esta situação só pode ser marcada no dia da consulta.");
  db.run("UPDATE appointments SET status=?, cancel_reason=?, version=version+1, updated_at=?, updated_by=? WHERE id=?",
    novo, novo === "cancelada" ? (motivo || null) : a.cancel_reason, agora(), ator?.id || null, a.id);
  const b = db.um("SELECT * FROM appointments WHERE id=?", a.id);
  historico(db, ator, a.id, "situacao", { de: a.status, para: novo, motivo: motivo || undefined });
  if (novo === "cancelada") { cancelarTarefas(db, a.id); programar(db, b, "cancelada"); }
  else if (novo === "falta") cancelarTarefas(db, a.id);
  else if (novo === "realizada") { cancelarTarefas(db, a.id, ["lembrete_24h", "lembrete_dia"]); programar(db, b, "realizada"); }
  else if (novo === "confirmada" && ABERTAS.includes(a.status)) enfileirar(db, "google_sync", a.id, Date.now(), { v: b.version }, `gsync:${a.id}:v${b.version}:conf`);
  else if (novo === "reagendamento_solicitado" || (novo === "agendada" && a.status === "reagendamento_solicitado")) enfileirar(db, "google_sync", a.id, Date.now(), { v: b.version }, `gsync:${a.id}:v${b.version}:sit`);
  return { ok: true, versao: b.version };
}

// tarefas que ficaram "executando" por mais de 10 minutos (queda do processo) voltam para a fila
export function recuperarPresas(db) {
  db.run("UPDATE jobs SET status='pendente', updated_at=? WHERE status='executando' AND updated_at < ?", agora(), new Date(Date.now() - 10 * 60e3).toISOString());
}

// ---------------------------------------------------------------- convite: arquivo ICS e link do Google Agenda
const icsEsc = t => String(t || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
const utc = (d, h, min = 0) => new Date(instante(d, h).getTime() + min * 60e3).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
// teleconsulta: o endereço da clínica não entra nos avisos nem no convite
export const ehOnline = (db, a) => Boolean(db.um("SELECT 1 FROM tele_rooms WHERE appointment_id=?", a.id));
const local = `${CLINICA.nome}, ${CLINICA.endereco.replace(" · ", ", ")}, ${CLINICA.cidade.replace(" · ", " - ")}`;
export function icsConsulta(db, a) {
  const p = db.prof(a.professional_id), s = nomeServico(db, a.service);
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clinica Corpus//Corpus Intelligence//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${a.id}@clinicacorpus`, `SEQUENCE:${a.version || 1}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${utc(a.date, a.time)}`, `DTEND:${utc(a.date, a.time, a.duration_min)}`,
    `SUMMARY:${icsEsc(`${s} · ${CLINICA.nome}`)}`, `LOCATION:${icsEsc(ehOnline(db, a) ? "Online, pela Área do Paciente" : local)}`,
    `DESCRIPTION:${icsEsc(`Profissional: ${p?.nome || ""}\nDúvidas ou remarcação: WhatsApp ${CLINICA.whatsappExibicao}`)}`,
    `STATUS:${a.status === "cancelada" ? "CANCELLED" : a.status === "confirmada" ? "CONFIRMED" : "TENTATIVE"}`];
  if (a.status !== "cancelada") linhas.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Lembrete da consulta", "TRIGGER:-PT2H", "END:VALARM");
  linhas.push("END:VEVENT", "END:VCALENDAR");
  return linhas.join("\r\n") + "\r\n";
}
export function linkGoogle(db, a) {
  const p = db.prof(a.professional_id);
  const u = new URL("https://calendar.google.com/calendar/render");
  u.searchParams.set("action", "TEMPLATE");
  u.searchParams.set("text", `${nomeServico(db, a.service)} · ${CLINICA.nome}`);
  u.searchParams.set("dates", `${utc(a.date, a.time)}/${utc(a.date, a.time, a.duration_min)}`);
  u.searchParams.set("details", `Profissional: ${p?.nome || ""}. Dúvidas ou remarcação: WhatsApp ${CLINICA.whatsappExibicao}`);
  u.searchParams.set("location", local);
  u.searchParams.set("ctz", CLINICA.tz);
  return u.toString();
}
// assinatura do link público do convite (segredo aleatório guardado no banco, criado uma vez)
async function chaveConvite(db) {
  let s = db.cfg("convite_segredo", null);
  if (!s) { s = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, "0")).join(""); db.run("INSERT OR REPLACE INTO settings VALUES('convite_segredo', ?)", JSON.stringify(s)); }
  return crypto.subtle.importKey("raw", new TextEncoder().encode(s), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
export async function assinaturaConvite(db, id) {
  const sig = await crypto.subtle.sign("HMAC", await chaveConvite(db), new TextEncoder().encode("convite:" + id));
  let s = ""; for (const b of new Uint8Array(sig).slice(0, 18)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function linkConvite(db, origem, id) { return `${origem}/clinica/api/portal/convite/${id}/${await assinaturaConvite(db, id)}.ics`; }

// ---------------------------------------------------------------- execução da fila (alarme do Durable Object)
// Cada tipo de tarefa confere, na hora de rodar, se a consulta ainda está na mesma versão e situação.
// Se mudou, a tarefa é ignorada (nunca envia lembrete de horário antigo).
const ATUAL = (db, job) => {
  const a = db.um("SELECT * FROM appointments WHERE id=?", job.ref_id), pl = JSON.parse(job.payload || "{}");
  if (!a) return null;
  if (pl.d) return a.date === pl.d && a.time === pl.t && a.professional_id === pl.p ? a : null;
  return pl.v == null || a.version === pl.v ? a : null;
};
export const EXECUTORES = {
  async confirmacao(db, job, canais) {
    const a = ATUAL(db, job); if (!a || !ABERTAS.includes(a.status)) return { ignorado: "consulta mudou" };
    return canais.mensagem(db, a, "confirmacao", job);
  },
  async reagendamento(db, job, canais) { const a = ATUAL(db, job); if (!a || !ABERTAS.includes(a.status)) return { ignorado: "consulta mudou" }; return canais.mensagem(db, a, "reagendamento", job); },
  async lembrete_24h(db, job, canais) {
    const a = ATUAL(db, job); if (!a || !ABERTAS.includes(a.status)) return { ignorado: "consulta mudou" };
    if (a.patient_id) db.notificar(a.patient_id, "Lembrete: consulta amanhã", `${nomeServico(db, a.service)} às ${a.time} com ${db.prof(a.professional_id)?.nome}. Confirme ou peça para remarcar na sua área.`, "consultas");
    return canais.mensagem(db, a, "lembrete_24h", job);
  },
  async lembrete_dia(db, job, canais) {
    const a = ATUAL(db, job); if (!a || !ABERTAS.includes(a.status)) return { ignorado: "consulta mudou" };
    if (a.patient_id) db.notificar(a.patient_id, "Sua consulta é hoje", `${nomeServico(db, a.service)} às ${a.time} · ${ehOnline(db, a) ? "online, pela sua área" : CLINICA.endereco}`, "consultas");
    return canais.mensagem(db, a, "lembrete_dia", job);
  },
  async cancelamento(db, job, canais) { const a = ATUAL(db, job); if (!a || a.status !== "cancelada") return { ignorado: "consulta mudou" }; return canais.mensagem(db, a, "cancelamento", job); },
  async pos_consulta(db, job, canais) { const a = ATUAL(db, job); if (!a || a.status !== "realizada") return { ignorado: "consulta mudou" }; return canais.mensagem(db, a, "pos_consulta", job); },
  async convite_email(db, job, canais) { const a = ATUAL(db, job); if (!a || !ABERTAS.includes(a.status)) return { ignorado: "consulta mudou" }; return canais.convite(db, a); },
  // resposta livre no WhatsApp (só dentro da janela de 24 h aberta pelo próprio paciente)
  async assistente(db, job, canais) { return canais.assistente ? canais.assistente(db, job) : { ignorado: "Corpus Assistente indisponível" }; },
  async wa_texto(db, job, canais) { return canais.texto ? canais.texto(db, job) : { ignorado: "WhatsApp Business não configurado" }; },
  // lembrete de cuidado (retorno, água, metas): o aviso no portal já saiu, aqui vai só o WhatsApp
  async cuidado(db, job, canais) { return canais.cuidado ? canais.cuidado(db, job) : { ignorado: "WhatsApp Business não configurado" }; },
  async google_sync(db, job, canais) { const a = db.um("SELECT * FROM appointments WHERE id=?", job.ref_id); if (!a) return { ignorado: "consulta removida" }; return canais.agendaExterna(db, a); }
};

// Canais de saída. Cada integração externa só age quando está configurada; caso contrário a tarefa é
// registrada como "ignorada" com o motivo, nunca como enviada.
export function canaisPadrao(env, origem) {
  return {
    async mensagem(db, a, modelo, job) { return { ignorado: "WhatsApp Business não configurado" }; },
    async convite(db, a) {
      if (!emailAtivo(env)) return { ignorado: "e-mail não configurado" };
      const para = a.patient_id ? db.um("SELECT email FROM users WHERE id=?", a.patient_id)?.email : a.guest_email;
      if (!para) return { ignorado: "paciente sem e-mail" };
      const ics = icsConsulta(db, a), p = db.prof(a.professional_id);
      const corpo = {
        from: env.EMAIL_REMETENTE, to: [para], subject: `Consulta marcada: ${dBR(a.date)} às ${a.time} · ${CLINICA.nome}`,
        text: `Sua consulta (${nomeServico(db, a.service)}) com ${p?.nome} está marcada para ${dBR(a.date)} às ${a.time}, em ${local}.\n\nAdicionar ao Google Agenda: ${linkGoogle(db, a)}\nO arquivo em anexo adiciona a consulta no Apple Calendar, Outlook e outros aplicativos.\n\nPara remarcar, fale com a clínica pelo WhatsApp ${CLINICA.whatsappExibicao}.`,
        attachments: [{ filename: "consulta-clinica-corpus.ics", content: btoa(unescape(encodeURIComponent(ics))), content_type: "text/calendar" }]
      };
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": `convite-${a.id}-v${a.version}` }, body: JSON.stringify(corpo) });
      if (!r.ok) throw new Error("resend " + r.status);
      return { enviado: "e-mail" };
    },
    async agendaExterna(db, a) { return { ignorado: "Google Agenda do profissional não conectada" }; }
  };
}

export async function processarFila(db, canais, limite = 25) {
  recuperarPresas(db);
  const devidos = db.q("SELECT * FROM jobs WHERE status='pendente' AND run_at<=? ORDER BY run_at LIMIT ?", Date.now(), limite);
  const feitos = [];
  for (const job of devidos) {
    // marca antes de executar: outra execução simultânea não pega a mesma tarefa
    db.run("UPDATE jobs SET status='executando', attempts=attempts+1, updated_at=? WHERE id=? AND status='pendente'", agora(), job.id);
    const tentativa = job.attempts + 1;
    try {
      const ex = EXECUTORES[job.kind]; if (!ex) throw new Error("tipo desconhecido");
      const r = await ex(db, job, canais) || {};
      db.run("UPDATE jobs SET status=?, result=?, last_error=NULL, updated_at=? WHERE id=?", r.ignorado ? "ignorado" : "concluido", JSON.stringify(r), agora(), job.id);
      if (r.ignorado && job.kind !== "google_sync") historicoTarefa(db, job, "ignorada", r.ignorado);
      else if (!r.ignorado) historicoTarefa(db, job, "concluida", r.enviado || "");
      feitos.push({ id: job.id, ok: true });
    } catch (e) {
      const erro = String(e?.message || e).slice(0, 300);
      // erro permanente (dado recusado pela API, modelo inexistente): não adianta tentar de novo
      const fim = tentativa >= job.max_attempts || Boolean(e?.permanente);
      db.run("UPDATE jobs SET status=?, run_at=?, last_error=?, updated_at=? WHERE id=?", fim ? "falhou" : "pendente", Date.now() + Math.min(6 * 3600e3, 60e3 * 2 ** tentativa), erro, agora(), job.id);
      logIntegracao(db, job.kind, "tarefa", fim ? "falhou" : "nova_tentativa", job.ref_id, erro);
      if (fim) historicoTarefa(db, job, "falhou", erro);
      feitos.push({ id: job.id, ok: false });
    }
  }
  return feitos;
}
const ROTULO_TAREFA = { confirmacao: "Confirmação", reagendamento: "Aviso de remarcação", lembrete_24h: "Lembrete 24 h antes", lembrete_dia: "Lembrete do dia", cancelamento: "Aviso de cancelamento", pos_consulta: "Mensagem pós-consulta", convite_email: "Convite por e-mail", google_sync: "Google Agenda", wa_texto: "Resposta no WhatsApp", assistente: "Corpus Assistente" };
export const rotuloTarefa = k => ROTULO_TAREFA[k] || k;
function historicoTarefa(db, job, resultado, det) {
  if (!db.um("SELECT 1 FROM appointments WHERE id=?", job.ref_id)) return;
  historico(db, null, job.ref_id, "tarefa", { tarefa: job.kind, resultado, detalhe: det || undefined });
}

// reprocessar com segurança: só tarefas que falharam e cuja consulta ainda está na mesma versão
export function reprocessar(db, jobId) {
  const j = db.um("SELECT * FROM jobs WHERE id=?", jobId);
  if (!j || j.status !== "falhou") fal("dados_invalidos", 400, "Só tarefas com falha podem ser reprocessadas.");
  db.run("UPDATE jobs SET status='pendente', attempts=0, run_at=?, updated_at=? WHERE id=?", Date.now(), agora(), jobId);
  db._fila = true;
  return { ok: true };
}
