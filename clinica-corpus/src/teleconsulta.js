// ============================================================================
// CORPUS CONNECT · Teleconsulta
// O profissional marca uma consulta da própria agenda como online: usa a sala do portal (vídeo direto entre
// os dois navegadores, WebRTC criptografado) ou cola um link externo. O servidor só troca os convites
// técnicos de conexão: não passa, não vê e não grava vídeo nem áudio.
// A sala abre 15 minutos antes e fecha 2 horas depois do fim. Só entram o profissional e o paciente
// daquela consulta. Visitante sem cadastro usa o link externo.
// Conexões difíceis (redes de empresa, algumas operadoras) precisam de um servidor TURN: com os segredos
// TURN_KEY_ID e TURN_KEY_API_TOKEN da Cloudflare ele é usado, e sem eles a sala funciona só com STUN.
// ============================================================================
import { instante } from "../../public/clinica/js/slots.js";

export const SCHEMA_TELE = `
CREATE TABLE IF NOT EXISTS tele_rooms(
  appointment_id TEXT PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
  link TEXT, prof_session TEXT, prof_seen INTEGER NOT NULL DEFAULT 0, pat_session TEXT, pat_seen INTEGER NOT NULL DEFAULT 0,
  call_id TEXT, call_for TEXT, offer TEXT, answer TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`;

const agora = () => new Date().toISOString();
const PRESENTE = 12e3, ANTES = 15 * 60e3, DEPOIS = 2 * 3600e3, SDP_MAX = 40000;
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const FECHADAS = ["cancelada", "falta", "reagendamento_solicitado"];
const ext = (env, url) => env.PORTAL_DEV === "1" && env.TESTE_API_BASE ? env.TESTE_API_BASE + "/" + url.replace(/^https:\/\//, "") : url;

const sala = (db, id) => db.um("SELECT * FROM tele_rooms WHERE appointment_id=?", id);
function janela(a) { const i = instante(a.date, a.time).getTime(); return [i - ANTES, i + a.duration_min * 60e3 + DEPOIS]; }
export function telePub(db, a) {
  const s = sala(db, a.id); if (!s) return null;
  const [de, ate] = janela(a), t = Date.now();
  return { link: s.link || "", sala: !s.link, abre: new Date(de).toISOString(), aberta: !FECHADAS.includes(a.status) && t >= de && t <= ate, encerrada: t > ate };
}

async function servidoresIce(env) {
  const padrao = [{ urls: ["stun:stun.cloudflare.com:3478"] }];
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return { ice: padrao, turn: false };
  try {
    const r = await fetch(ext(env, `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`), {
      method: "POST", headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ ttl: 14400 }) });
    const j = await r.json();
    if (r.ok && Array.isArray(j.iceServers) && j.iceServers.length) return { ice: j.iceServers, turn: true };
    console.error("turn_erro", r.status);
  } catch (e) { console.error("turn_erro", e?.name); }
  return { ice: padrao, turn: false };
}

export async function teleconsultaApi(db, env, u, rota, met, b, falha) {
  const m = rota.match(/^\/(prof|paciente)\/teleconsulta\/([^/]+)(?:\/(entrar|sinal|sair))?$/); if (!m) return undefined;
  const prof = u.role === "professional", a = isId(m[2]) ? db.um("SELECT * FROM appointments WHERE id=?", m[2]) : null;
  if (!a || (prof ? a.professional_id : a.patient_id) !== u.id) { db.audit(u, "teleconsulta_negada", { tipo: "appointment", id: a?.id || null, resultado: "negado" }); falha("proibido", 403); }

  // o profissional define se a consulta é online
  if (!m[3] && met === "PUT") {
    if (!prof) falha("proibido", 403);
    if (["realizada", ...FECHADAS].includes(a.status)) falha("dados_invalidos", 400, "Esta consulta não pode mais ser alterada.");
    if (!b.online) { db.run("DELETE FROM tele_rooms WHERE appointment_id=?", a.id); db.audit(u, "teleconsulta_desligada", { tipo: "appointment", id: a.id, paciente: a.patient_id }); if (a.patient_id) db.notificar(a.patient_id, "Sua consulta será presencial", `${a.date.split("-").reverse().join("/")} às ${a.time}, na clínica.`, "consultas"); return { ok: true, tele: null }; }
    let link = String(b.link || "").trim().slice(0, 500);
    if (link) { let l = null; try { l = new URL(link); } catch { /* tratado abaixo */ } if (!l || l.protocol !== "https:" || l.username || l.password) falha("dados_invalidos", 400, "Cole um link completo que comece com https://"); link = l.href; }
    if (!link && !a.patient_id) falha("dados_invalidos", 400, "Este paciente não tem cadastro no portal. Cole um link externo ou faça o cadastro dele.");
    const novo = !sala(db, a.id);
    db.run("INSERT INTO tele_rooms(appointment_id,link,created_at,updated_at) VALUES(?,?,?,?) ON CONFLICT(appointment_id) DO UPDATE SET link=excluded.link, updated_at=excluded.updated_at", a.id, link || null, agora(), agora());
    if (a.patient_id && novo) db.notificar(a.patient_id, "Sua consulta será online", `${a.date.split("-").reverse().join("/")} às ${a.time}. Entre pela sua área, em Consultas, até 15 minutos antes.`, "consultas");
    db.audit(u, "teleconsulta_ligada", { tipo: "appointment", id: a.id, paciente: a.patient_id });
    return { ok: true, tele: telePub(db, a) };
  }
  const s = sala(db, a.id);
  if (!m[3] && met === "GET") return { tele: telePub(db, a), consulta: { id: a.id, data: a.date, hora: a.time, duracao: a.duration_min, profissional: db.prof(a.professional_id)?.nome || "", paciente: a.patient_id ? db.nomePaciente(a.patient_id) : a.guest_name || "" } };
  if (met !== "POST") return undefined;
  if (!s || s.link) falha("nao_encontrado", 404, "Esta consulta não tem sala de vídeo no portal.");
  const eu = prof ? "prof" : "pat", outro = prof ? "pat" : "prof", ses = String(b.sessao || "");
  if (!/^[0-9a-f-]{36}$/.test(ses)) falha("dados_invalidos");

  if (m[3] === "sair") {
    if (s[eu + "_session"] === ses) db.run(`UPDATE tele_rooms SET ${eu}_session=NULL, ${eu}_seen=0, call_id=NULL, call_for=NULL, offer=NULL, answer=NULL, updated_at=? WHERE appointment_id=?`, agora(), a.id);
    db.audit(u, "teleconsulta_saida", { tipo: "appointment", id: a.id, paciente: a.patient_id });
    return { ok: true };
  }
  const t = telePub(db, a);
  if (!t.aberta) falha("fora_do_horario", 409, t.encerrada ? "O horário desta teleconsulta já passou." : FECHADAS.includes(a.status) ? "Esta consulta não está ativa." : "A sala abre 15 minutos antes do horário marcado.");

  if (m[3] === "entrar") {
    db.limite("teleentrar:" + u.id, 60, 3600e3);
    // quem entra por último vale: outra aba da mesma pessoa é desconectada
    db.run(`UPDATE tele_rooms SET ${eu}_session=?, ${eu}_seen=?, updated_at=? WHERE appointment_id=?`, ses, Date.now(), agora(), a.id);
    db.audit(u, "teleconsulta_entrada", { tipo: "appointment", id: a.id, paciente: a.patient_id });
    if (!prof && !(Date.now() - s.pat_seen < 60e3)) db.notificar(a.professional_id, "Paciente na sala de vídeo", `${db.nomePaciente(a.patient_id)} entrou para a consulta das ${a.time}.`, "agenda");
    return { ...(await servidoresIce(env)), outro: prof ? db.nomePaciente(a.patient_id) : db.prof(a.professional_id)?.nome || "" };
  }
  // sinal: presença a cada 2 segundos e troca da oferta (profissional) e da resposta (paciente)
  if (s[eu + "_session"] !== ses) return { substituida: true };
  db.run(`UPDATE tele_rooms SET ${eu}_seen=? WHERE appointment_id=?`, Date.now(), a.id);
  if (b.sdp != null) {
    const sdp = String(b.sdp);
    if (!sdp.startsWith("v=0") || sdp.length > SDP_MAX || !/^[0-9a-f-]{36}$/.test(String(b.chamada || ""))) falha("dados_invalidos");
    if (prof) { if (b.para !== s.pat_session) return { refazer: true }; db.run("UPDATE tele_rooms SET call_id=?, call_for=?, offer=?, answer=NULL WHERE appointment_id=?", b.chamada, b.para, sdp, a.id); }
    else if (b.chamada === s.call_id && s.call_for === ses) db.run("UPDATE tele_rooms SET answer=? WHERE appointment_id=?", sdp, a.id);
  }
  const n = sala(db, a.id), presente = Date.now() - n[outro + "_seen"] < PRESENTE;
  return { presente, sessaoOutro: presente ? n[outro + "_session"] : null, chamada: n.call_id,
    sdp: prof ? n.answer : n.call_for === ses ? n.offer : null };
}
