// Lembretes de retorno, água e metas, testados com SQLite em memória (sem servidor).
// node --test clinica-corpus/testes/lembretes-cuidado.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_CUIDADO, lembretesCuidado, proximoCuidado } from "../src/lembretes-cuidado.js";

const DIA = 864e5, T0 = Date.parse("2026-12-14T14:00:00Z"); // 11h em Brasília
const iso = (ms, d = 0) => new Date(ms + d * DIA - 3 * 3600e3).toISOString().slice(0, 10);
function banco() {
  const s = new DatabaseSync(":memory:"), avisos = [];
  s.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, status TEXT); CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE patient_professional_relationships(patient_id TEXT, professional_id TEXT, status TEXT);
    CREATE TABLE nutrition_items(patient_id TEXT, professional_id TEXT, kind TEXT, data TEXT, date TEXT, released INTEGER, removed_at TEXT, updated_at TEXT);
    CREATE TABLE food_diary(patient_id TEXT, date TEXT, water_ml INTEGER); CREATE TABLE encounters(patient_id TEXT, professional_id TEXT, date TEXT);
    CREATE TABLE appointments(patient_id TEXT, professional_id TEXT, date TEXT, status TEXT);
    CREATE TABLE jobs(id TEXT PRIMARY KEY, kind TEXT, ref TEXT, run_at INTEGER, status TEXT, payload TEXT, idem_key TEXT UNIQUE, attempts INTEGER DEFAULT 0, result TEXT, error TEXT, created_at TEXT, updated_at TEXT);`);
  s.exec(SCHEMA_CUIDADO);
  const db = {
    q: (sql, ...a) => s.prepare(sql).all(...a), um: (sql, ...a) => s.prepare(sql).get(...a) || null, run: (sql, ...a) => { if (/\bjobs\b/.test(sql)) return; s.prepare(sql).run(...a); },
    cfg: (k, d) => { const r = s.prepare("SELECT value FROM settings WHERE key=?").get(k); return r ? JSON.parse(r.value) : d; }, notificar: (u, t, c, onde) => avisos.push({ u, t, onde }), prof: () => ({ nome: "Profissional Teste" })
  };
  db.run("INSERT INTO users VALUES('prof1','active')");
  for (const u of ["pac1", "pac2"]) { db.run("INSERT INTO users VALUES(?,'active')", u); db.run("INSERT INTO patient_professional_relationships VALUES(?,'prof1','ativo')", u); }
  const ligar = (p, agua, metas, retorno, mudo = 0) => db.run("INSERT INTO care_reminders VALUES(?,'prof1',?,?,?,30,?,?)", p, agua, metas, retorno, mudo, "x");
  return { db, avisos, ligar };
}

test("ninguém com lembrete ligado: nada programado", () => { const { db } = banco(); assert.equal(proximoCuidado(db, T0), null); assert.equal(lembretesCuidado(db, T0), 0); });

test("água: avisa quem ficou abaixo, uma vez por dia, e respeita horário e silêncio", () => {
  const { db, avisos, ligar } = banco(); ligar("pac1", 1, 0, 0); ligar("pac2", 1, 0, 0, 1);
  db.run("INSERT INTO food_diary VALUES('pac1',?,500)", iso(T0, -1));
  assert.equal(lembretesCuidado(db, T0 - 4 * 3600e3), 0, "7h da manhã é cedo");
  assert.equal(lembretesCuidado(db, T0), 1); assert.equal(avisos[0].u, "pac1"); assert.equal(avisos[0].onde, "diario");
  assert.equal(lembretesCuidado(db, T0 + 3600e3), 0, "não repete no dia");
  db.run("INSERT INTO food_diary VALUES('pac1',?,2000)", iso(T0));
  assert.equal(lembretesCuidado(db, T0 + DIA), 0, "bateu a meta: sem aviso");
});

test("retorno: só depois do prazo e sem consulta marcada; no máximo 3", () => {
  const { db, ligar } = banco(); ligar("pac1", 0, 0, 1); ligar("pac2", 0, 0, 1);
  db.run("INSERT INTO encounters VALUES('pac1','prof1',?)", iso(T0, -40)); db.run("INSERT INTO encounters VALUES('pac2','prof1',?)", iso(T0, -40));
  db.run("INSERT INTO appointments VALUES('pac2','prof1',?,'confirmada')", iso(T0, 200));
  let n = 0; for (let d = 0; d < 120; d++) n += lembretesCuidado(db, T0 + d * DIA);
  assert.equal(n, 3);
});

test("metas: paciente que marcou nos últimos dias não recebe", () => {
  const { db, ligar } = banco(); ligar("pac1", 0, 1, 0); ligar("pac2", 0, 1, 0);
  const metas = c => JSON.stringify({ itens: [{ id: "a", texto: "Caminhar" }], checkins: c });
  db.run("INSERT INTO nutrition_items VALUES('pac1','prof1','metas',?,?,1,NULL,'x')", metas({}), iso(T0, -5));
  db.run("INSERT INTO nutrition_items VALUES('pac2','prof1','metas',?,?,1,NULL,'x')", metas({ [iso(T0, -1)]: { a: true } }), iso(T0, -5));
  assert.equal(lembretesCuidado(db, T0), 1);
});
