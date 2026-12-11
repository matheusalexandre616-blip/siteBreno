// Lembretes diários da central de exames, testados com SQLite em memória (sem servidor).
// node --test clinica-corpus/testes/exames-lembretes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_EXAMES, lembretesExames, proximoLembreteExames } from "../src/exames-fluxo.js";

function banco() {
  const s = new DatabaseSync(":memory:");
  s.exec(`CREATE TABLE nutrition_items(id TEXT PRIMARY KEY, patient_id TEXT, professional_id TEXT, kind TEXT, title TEXT, data TEXT, date TEXT, released INTEGER, created_at TEXT, updated_at TEXT, removed_at TEXT);
    CREATE TABLE documents(id TEXT PRIMARY KEY, removed_at TEXT, title TEXT, mime TEXT, size INTEGER, created_at TEXT);
    CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT)`);
  for (const st of SCHEMA_EXAMES.split(";").map(x => x.trim()).filter(Boolean)) s.exec(st);
  const avisos = [];
  const db = {
    q: (sql, ...a) => s.prepare(sql).all(...a), um: (sql, ...a) => s.prepare(sql).get(...a) || null, run: (sql, ...a) => { s.prepare(sql).run(...a); },
    cfg: (k, d) => { const r = s.prepare("SELECT value FROM settings WHERE key=?").get(k); return r ? JSON.parse(r.value) : d; },
    notificar: (u, t, c) => avisos.push({ u, t, c }), nomePaciente: () => "Paciente Teste"
  };
  return { db, avisos };
}
const DIA = 864e5, T0 = Date.parse("2026-12-20T15:00:00Z");
const item = (db, id, released, updated) => db.run("INSERT INTO nutrition_items VALUES(?,?,?,?,?,?,?,?,?,?,NULL)", id, "pac1", "prof1", "pedido_exames", "Check-up", "{}", "2026-12-01", released, updated, updated);

test("sem pedido aberto não agenda nada", () => {
  const { db } = banco();
  assert.equal(proximoLembreteExames(db), null);
  item(db, "p-rascunho-1", 0, new Date(T0 - 30 * DIA).toISOString());
  assert.equal(proximoLembreteExames(db), null, "rascunho não liberado não conta");
});

test("pedido parado há 7 dias avisa o paciente uma vez; laudo parado avisa o profissional", () => {
  const { db, avisos } = banco();
  item(db, "p-solicitado-1", 1, new Date(T0 - 8 * DIA).toISOString());
  item(db, "p-recente-0001", 1, new Date(T0 - 2 * DIA).toISOString());
  item(db, "p-laudo-00001", 1, new Date(T0 - 10 * DIA).toISOString());
  db.run("INSERT INTO exam_flow VALUES(?,?,?,?,?,?)", "p-laudo-00001", "laudo", null, null, JSON.stringify([{ quem: "paciente", acao: "laudo", em: new Date(T0 - 4 * DIA).toISOString() }]), new Date(T0 - 4 * DIA).toISOString());
  assert.equal(lembretesExames(db, T0), 2);
  assert.deepEqual(avisos.map(a => a.u).sort(), ["pac1", "prof1"]);
  assert.match(avisos.find(a => a.u === "prof1").t, /Laudo aguardando/);
  // no mesmo dia não roda de novo; no dia seguinte não repete (intervalo de 5 dias)
  assert.equal(lembretesExames(db, T0 + 3600e3), 0);
  assert.equal(lembretesExames(db, T0 + DIA + 1), 0);
  assert.equal(lembretesExames(db, T0 + 6 * DIA), 3, "os dois de antes e o recente, que agora passou de 7 dias");
  const ev = JSON.parse(db.um("SELECT events FROM exam_flow WHERE item_id='p-solicitado-1'").events);
  assert.equal(ev.filter(e => e.acao === "lembrete").length, 2);
  assert.equal(db.um("SELECT status FROM exam_flow WHERE item_id='p-solicitado-1'").status, "solicitado", "lembrete não muda a etapa");
});
