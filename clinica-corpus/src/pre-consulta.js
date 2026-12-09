// ============================================================================
// CORPUS INTELLIGENCE · Pré-consulta opcional (check-in rápido depois do agendamento)
// Objetivo principal, medicamentos em uso, se vai levar exames recentes e observações.
// Fica no Durable Object ligado à consulta (pre_checkins.appointment_id). Quem preenche:
//  - o visitante do site, com o link de uso restrito devolvido no agendamento (hash no banco);
//  - o paciente logado, nas próprias consultas.
// Quem lê o conteúdo: só o profissional da consulta. A recepção vê apenas se foi preenchida.
// ============================================================================

const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const agora = () => new Date().toISOString();
export const EXAMES = { sim: "Sim, vou levar exames recentes", nao: "Não tenho exames recentes", nao_sei: "Ainda não sei" };

// complemento do app do paciente (antes do retorno): rotina, preferências, aversões, saciedade e dificuldade da semana
export const ESCALA_SACIEDADE = { 1: "Fome quase o tempo todo", 2: "Fome frequente", 3: "Equilibrada", 4: "Satisfeito na maior parte do tempo", 5: "Cheio demais com frequência" };
export const ESCALA_DIFICULDADE = { 1: "Muito fácil", 2: "Fácil", 3: "Média", 4: "Difícil", 5: "Muito difícil" };
const nota = v => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };
export function validarPreConsulta(b) {
  const d = { objetivo: txt(b?.objetivo, 300), medicamentos: txt(b?.medicamentos, 600), exames: EXAMES[b?.exames] ? b.exames : "", observacoes: txt(b?.observacoes, 800) };
  const x = { acorda: /^([01]\d|2[0-3]):[0-5]\d$/.test(b?.acorda) ? b.acorda : "", dorme: /^([01]\d|2[0-3]):[0-5]\d$/.test(b?.dorme) ? b.dorme : "", rotina: txt(b?.rotina, 500),
    preferencias: txt(b?.preferencias, 400), aversoes: txt(b?.aversoes, 400), saciedade: nota(b?.saciedade), dificuldade: nota(b?.dificuldade), dificuldadeTexto: txt(b?.dificuldadeTexto, 500) };
  const temExtra = Object.values(x).some(v => v != null && v !== "");
  d.extra = temExtra ? x : null;
  if (!d.objetivo && !d.medicamentos && !d.exames && !d.observacoes && !temExtra) return { erro: "vazio" };
  return { d };
}

// fim do dia da consulta no horário de Brasília (o link deixa de valer depois disso)
export const validadeDaConsulta = data => Date.parse(data + "T23:59:59-03:00");

export function abrirPreConsulta(db, appointmentId, tokenHash, data) {
  db.run("INSERT OR IGNORE INTO pre_checkins(appointment_id, token_hash, expires) VALUES(?,?,?)", appointmentId, tokenHash, validadeDaConsulta(data));
}

export function gravarPreConsulta(db, ator, a, d, origem) {
  const t = agora(), ja = db.um("SELECT appointment_id, filled_at FROM pre_checkins WHERE appointment_id=?", a.id);
  if (!ja) db.run("INSERT INTO pre_checkins(appointment_id, expires) VALUES(?,?)", a.id, validadeDaConsulta(a.date));
  db.run("UPDATE pre_checkins SET goal=?, medications=?, brings_exams=?, notes=?, extra=COALESCE(?, extra), filled_by=?, filled_at=COALESCE(filled_at, ?), updated_at=? WHERE appointment_id=?",
    d.objetivo || null, d.medicamentos || null, d.exames || null, d.observacoes || null, d.extra ? JSON.stringify(d.extra) : null, origem, t, t, a.id);
  if (!ja?.filled_at) db.notificar(a.professional_id, "Pré-consulta preenchida", `${a.patient_id ? db.nomePaciente(a.patient_id) : a.guest_name || "Paciente"} · consulta de ${a.date.split("-").reverse().join("/")} às ${a.time}`, "agenda");
  db.audit(ator, ja?.filled_at ? "pre_consulta_atualizada" : "pre_consulta_preenchida", { tipo: "appointment", id: a.id, paciente: a.patient_id || null });
}

export function preConsultaPub(db, appointmentId) {
  const r = db.um("SELECT * FROM pre_checkins WHERE appointment_id=? AND filled_at IS NOT NULL", appointmentId);
  if (!r) return null;
  let x = null; try { x = r.extra ? JSON.parse(r.extra) : null; } catch { x = null; }
  return { objetivo: r.goal || "", medicamentos: r.medications || "", exames: r.brings_exams || "", examesTexto: EXAMES[r.brings_exams] || "", observacoes: r.notes || "",
    complemento: x ? { ...x, saciedadeTexto: ESCALA_SACIEDADE[x.saciedade] || "", dificuldadeNivel: ESCALA_DIFICULDADE[x.dificuldade] || "" } : null,
    preenchidaPor: r.filled_by === "paciente" ? "Paciente (portal)" : "Paciente (link do site)", em: r.updated_at || r.filled_at };
}
export const preConsultaFeita = (db, appointmentId) => Boolean(db.um("SELECT 1 FROM pre_checkins WHERE appointment_id=? AND filled_at IS NOT NULL", appointmentId));
