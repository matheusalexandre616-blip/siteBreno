// ============================================================================
// CORPUS CONNECT · Lembretes de cuidado (retorno, água e metas)
// O profissional liga por paciente. Uma vez por dia, pelo alarme do banco, entre 10h e 20h, o sistema confere
// quem precisa de um lembrete e avisa no portal. Pelo WhatsApp só sai com a integração configurada, com o
// modelo aprovado pela Meta e com a autorização do paciente (as mesmas regras das mensagens de consulta).
// Para não cansar: água no máximo 1 por dia, metas 1 a cada 3 dias, retorno 1 a cada 15 dias (até 3 por
// atendimento). Quem não registra nada há 14 dias recebe água e metas só 1 vez por semana. O paciente
// pode silenciar quando quiser.
// ============================================================================
import { enfileirar } from "./agenda-motor.js";
import { lerJSON, numero } from "./clinico-dados.js";

export const SCHEMA_CUIDADO = `
CREATE TABLE IF NOT EXISTS care_reminders(
  patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  professional_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  water INTEGER NOT NULL DEFAULT 0, goals INTEGER NOT NULL DEFAULT 0, visit INTEGER NOT NULL DEFAULT 0,
  visit_days INTEGER NOT NULL DEFAULT 30, muted INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
  PRIMARY KEY(patient_id, professional_id));
CREATE TABLE IF NOT EXISTS care_reminder_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  professional_id TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_care_log ON care_reminder_log(patient_id, kind, day)`;

const DIA = 864e5, FUSO = 3 * 3600e3, INICIO = 10, FIM = 20;
const ABERTAS = "('agendada','aguardando_confirmacao','confirmada','chegou','em_atendimento','reagendamento_solicitado')";
const agora = () => new Date().toISOString();
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const diaBR = ms => new Date(ms - FUSO).toISOString().slice(0, 10);
const soma = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * DIA).toISOString().slice(0, 10);
const entre = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DIA);
const horario = (dia, h) => Date.parse(`${dia}T${String(h).padStart(2, "0")}:00:00-03:00`);

export function proximoCuidado(db, ms = Date.now()) {
  if (!db.um("SELECT 1 FROM care_reminders WHERE muted=0 AND (water=1 OR goals=1 OR visit=1) LIMIT 1")) return null;
  const hoje = diaBR(ms), feito = db.cfg("cuidado_ultimo_dia", "");
  if (feito < hoje && ms < horario(hoje, FIM)) return horario(hoje, INICIO);
  return horario(soma(hoje, 1), INICIO);
}

const TEXTO = {
  retorno: p => ["Hora de marcar o seu retorno", `${p} está esperando você para acompanhar a sua evolução. Agende na sua área.`, "consultas"],
  agua: p => ["Lembrete de água", `Que tal registrar a água de hoje no diário? ${p} acompanha com você.`, "diario"],
  metas: p => ["Como estão as suas metas?", `Marque o que você já fez nas metas combinadas com ${p}.`, "plano"]
};

export function lembretesCuidado(db, ms = Date.now()) {
  const prox = proximoCuidado(db, ms);
  if (prox == null || prox > ms) return 0;
  const hoje = diaBR(ms), ontem = soma(hoje, -1); let n = 0;
  db.run("INSERT OR REPLACE INTO settings VALUES('cuidado_ultimo_dia', ?)", JSON.stringify(hoje));
  const linhas = db.q(`SELECT c.* FROM care_reminders c JOIN patient_professional_relationships r ON r.patient_id=c.patient_id AND r.professional_id=c.professional_id AND r.status='ativo'
    JOIN users u ON u.id=c.patient_id WHERE c.muted=0 AND u.status IN ('active','no_access')`);
  for (const c of linhas) {
    // último envio deste tipo ao paciente, por qualquer profissional: dois profissionais não duplicam o aviso
    const ultimo = k => db.um("SELECT MAX(day) d FROM care_reminder_log WHERE patient_id=? AND kind=?", c.patient_id, k)?.d;
    const livre = (k, dias) => { const d = ultimo(k); return !d || entre(hoje, d) >= dias; };
    const mandar = k => {
      const p = db.prof(c.professional_id)?.nome || "Seu profissional", [t, corpo, secao] = TEXTO[k](p);
      db.run("INSERT INTO care_reminder_log(patient_id,professional_id,kind,day,at) VALUES(?,?,?,?,?)", c.patient_id, c.professional_id, k, hoje, new Date(ms).toISOString());
      db.notificar(c.patient_id, t, corpo, secao);
      enfileirar(db, "cuidado", c.patient_id, ms, { modelo: "cuidado_" + k, profissional: c.professional_id }, `cuidado:${k}:${c.patient_id}:${hoje}`);
      n++;
    };
    const diario = db.um("SELECT MAX(date) d FROM food_diary WHERE patient_id=?", c.patient_id)?.d, parado = !diario || entre(hoje, diario) > 14;
    const itens = tipo => lerJSON(db.um("SELECT data FROM nutrition_items WHERE patient_id=? AND professional_id=? AND kind=? AND released=1 AND removed_at IS NULL ORDER BY date DESC, updated_at DESC LIMIT 1", c.patient_id, c.professional_id, tipo)?.data, null);
    if (c.visit) {
      const enc = db.um("SELECT MAX(date) d FROM encounters WHERE patient_id=? AND professional_id=?", c.patient_id, c.professional_id)?.d;
      const marcada = db.um(`SELECT 1 FROM appointments WHERE patient_id=? AND professional_id=? AND date>=? AND status IN ${ABERTAS}`, c.patient_id, c.professional_id, hoje);
      const ja = enc ? db.um("SELECT COUNT(*) n FROM care_reminder_log WHERE patient_id=? AND professional_id=? AND kind='retorno' AND day>=?", c.patient_id, c.professional_id, enc).n : 0;
      if (enc && !marcada && entre(hoje, enc) >= c.visit_days && ja < 3 && livre("retorno", 15)) mandar("retorno");
    }
    if (c.water) {
      const alvo = numero(itens("plano")?.metasDia?.agua) || (numero(itens("metas")?.agua) || 0) * 1000 || 1500;
      const bebeu = db.um("SELECT COALESCE(SUM(water_ml),0) t FROM food_diary WHERE patient_id=? AND date=?", c.patient_id, ontem).t;
      if (bebeu < alvo * .8 && livre("agua", parado ? 7 : 1)) mandar("agua");
    }
    if (c.goals) {
      const m = itens("metas"), tem = (m?.itens || []).some(x => x?.texto);
      const fez = [0, 1, 2].some(i => Object.values(m?.checkins?.[soma(hoje, -i)] || {}).some(Boolean));
      if (tem && !fez && livre("metas", parado ? 7 : 3)) mandar("metas");
    }
  }
  // o registro de envios só serve para espaçar os lembretes: guarda 1 ano
  db.run("DELETE FROM care_reminder_log WHERE day<?", soma(hoje, -365));
  return n;
}

export function lembretesCuidadoApi(db, u, rota, met, b, falha) {
  if (u.role === "patient") {
    if (rota !== "/paciente/lembretes-cuidado") return undefined;
    if (met === "GET") {
      const l = db.q("SELECT * FROM care_reminders WHERE patient_id=? AND (water=1 OR goals=1 OR visit=1)", u.id);
      return { lembretes: l.map(c => ({ profissional: db.prof(c.professional_id)?.nome || "", agua: Boolean(c.water), metas: Boolean(c.goals), retorno: Boolean(c.visit) })), silenciado: l.length > 0 && l.every(c => c.muted) };
    }
    if (met === "PUT") {
      db.run("UPDATE care_reminders SET muted=?, updated_at=? WHERE patient_id=?", b.silenciar ? 1 : 0, agora(), u.id);
      db.audit(u, b.silenciar ? "lembretes_silenciados" : "lembretes_reativados", { tipo: "care_reminders", paciente: u.id }); db._fila = true;
      return { ok: true };
    }
    return undefined;
  }
  const m = rota.match(/^\/prof\/lembretes-cuidado\/([^/]+)$/); if (!m) return undefined;
  const pac = isId(m[1]) ? m[1] : ""; db.acessoPaciente(u, pac);
  if (met === "GET") {
    const c = db.um("SELECT * FROM care_reminders WHERE patient_id=? AND professional_id=?", pac, u.id) || {};
    return { agua: Boolean(c.water), metas: Boolean(c.goals), retorno: Boolean(c.visit), dias: c.visit_days || 30, silenciado: Boolean(c.muted),
      enviados: db.q("SELECT kind tipo, day dia FROM care_reminder_log WHERE patient_id=? AND professional_id=? ORDER BY id DESC LIMIT 5", pac, u.id) };
  }
  if (met === "PUT") {
    if (!db.vinculado(u.id, pac)) falha("proibido", 403, "Registre um atendimento com este paciente antes de ligar os lembretes.");
    const dias = Math.round(numero(b.dias) ?? 30);
    if (!(dias >= 7 && dias <= 365)) falha("dados_invalidos", 400, "O retorno precisa ser entre 7 e 365 dias.");
    // o silêncio escolhido pelo paciente continua valendo
    db.run(`INSERT INTO care_reminders(patient_id,professional_id,water,goals,visit,visit_days,muted,updated_at) VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(patient_id,professional_id) DO UPDATE SET water=excluded.water, goals=excluded.goals, visit=excluded.visit, visit_days=excluded.visit_days, updated_at=excluded.updated_at`,
      pac, u.id, b.agua ? 1 : 0, b.metas ? 1 : 0, b.retorno ? 1 : 0, dias, db.um("SELECT 1 FROM care_reminders WHERE patient_id=? AND muted=1", pac) ? 1 : 0, agora());
    db.audit(u, "lembretes_configurados", { tipo: "care_reminders", paciente: pac }); db._fila = true;
    return { ok: true };
  }
  return undefined;
}
