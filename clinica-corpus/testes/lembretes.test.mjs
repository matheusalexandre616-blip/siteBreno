// Corpus Connect · lembretes de refeição e água (Web Push)
// Testes de unidade, sem servidor: node --test clinica-corpus/testes/lembretes.test.mjs
// Usa um banco SQLite em memória (node:sqlite) com as mesmas tabelas que o portal usa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { cifrar, horariosDoDia, migrarLembretes, lembretesApi, enviarLembretes, proximoLembrete, configLembretes } from "../src/lembretes.js";

const enc = new TextEncoder();
const b64url = buf => Buffer.from(buf).toString("base64url");
const de64 = s => new Uint8Array(Buffer.from(s, "base64url"));
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));
const junta = (...p) => { const o = new Uint8Array(p.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

// um "navegador" de teste: par de chaves do aparelho e segredo de autenticação
async function aparelho() {
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  return { par, p256dh: b64url(pub), auth: b64url(auth), pub, authBytes: auth };
}
// decifra como o navegador faria (RFC 8291)
async function decifrar(corpo, ap) {
  const salt = corpo.slice(0, 16), idlen = corpo[20], asPub = corpo.slice(21, 21 + idlen), cifrado = corpo.slice(21 + idlen);
  assert.equal(new DataView(corpo.buffer, corpo.byteOffset + 16, 4).getUint32(0), 4096);
  const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ap.par.privateKey, 256));
  const ikm = await hkdf(ap.authBytes, ecdh, junta(enc.encode("WebPush: info\0"), ap.pub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), cifrado));
  assert.equal(claro[claro.length - 1], 2, "delimitador do último registro");
  return new TextDecoder().decode(claro.slice(0, -1));
}
// banco mínimo com a mesma interface do PortalDB
function banco() {
  const s = new DatabaseSync(":memory:");
  s.exec(`CREATE TABLE users(id TEXT PRIMARY KEY); CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE food_diary(id TEXT, patient_id TEXT, date TEXT, water_ml INTEGER);
    CREATE TABLE nutrition_items(id TEXT, patient_id TEXT, kind TEXT, data TEXT, date TEXT, released INTEGER, removed_at TEXT, updated_at TEXT);
    INSERT INTO users VALUES('pac1');`);
  const db = { auditoria: [], q: (sql, ...a) => s.prepare(sql).all(...a), um: (sql, ...a) => s.prepare(sql).get(...a) || null, run: (sql, ...a) => { s.prepare(sql).run(...a); },
    audit(u, acao) { this.auditoria.push(acao); }, limite() {} };
  migrarLembretes(db);
  return db;
}
const falha = (c, st, m) => { const e = new Error(m || c); e.status = st; throw e; };
const brt = ms => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);

test("conteúdo cifrado (aes128gcm) é decifrado pelo aparelho", async () => {
  const ap = await aparelho();
  const corpo = await cifrar('{"titulo":"Almoço"}', ap.p256dh, ap.auth);
  assert.equal(await decifrar(corpo, ap), '{"titulo":"Almoço"}');
});

test("horários do dia: refeições ligadas e água no intervalo", () => {
  const h = horariosDoDia({ refeicoes: [{ nome: "Almoço", hora: "12:30", ativo: true }, { nome: "Ceia", hora: "22:00", ativo: false }], agua: { ativo: true, de: "08:00", ate: "12:00", intervalo: 120 } });
  assert.deepEqual(h.map(x => `${x.tipo}@${x.hora}`), ["agua@08:00", "agua@10:00", "agua@12:00", "refeicao@12:30"]);
});

test("configuração usa as refeições do plano liberado e valida os dados", async () => {
  const db = banco(), u = { id: "pac1", role: "patient" };
  db.run("INSERT INTO nutrition_items VALUES('p1','pac1','plano',?,?,1,NULL,'x')", JSON.stringify({ refeicoes: [{ nome: "Café da manhã", hora: "07:00" }, { nome: "Sem hora", hora: "" }] }), "2026-12-01");
  assert.deepEqual(configLembretes(db, "pac1").refeicoes, [{ nome: "Café da manhã", hora: "07:00", ativo: false }]);
  await assert.rejects(lembretesApi(db, {}, u, "/paciente/lembretes", "PUT", { agua: { ativo: true, de: "20:00", ate: "08:00" } }, falha));
  await lembretesApi(db, {}, u, "/paciente/lembretes", "PUT", { refeicoes: [{ nome: "Almoço<script>", hora: "12:30", ativo: true }, { nome: "x", hora: "25:00", ativo: true }], agua: { ativo: true, metaMl: 99999, intervalo: 7 } }, falha);
  const c = configLembretes(db, "pac1");
  assert.equal(c.refeicoes.length, 1, "hora inválida descartada");
  assert.equal(c.agua.metaMl, 6000); assert.equal(c.agua.intervalo, 120);
  await assert.rejects(lembretesApi(db, {}, u, "/paciente/push/inscrever", "POST", { endpoint: "http://inseguro.test/x", keys: { p256dh: "a", auth: "b" } }, falha));
});

test("envio no horário: refeição sai cifrada, água para quando a meta do dia foi cumprida, nada é enviado em dobro", async () => {
  const db = banco(), u = { id: "pac1", role: "patient" }, ap = await aparelho();
  await lembretesApi(db, {}, u, "/paciente/push/inscrever", "POST", { endpoint: "https://push.exemplo.test/abc", keys: { p256dh: ap.p256dh, auth: ap.auth }, aparelho: "iPhone" }, falha);
  await lembretesApi(db, {}, u, "/paciente/lembretes", "PUT", { refeicoes: [{ nome: "Almoço", hora: "12:30", ativo: true }], agua: { ativo: true, de: "12:30", ate: "13:30", intervalo: 60, metaMl: 1000 } }, falha);
  const dia = brt(Date.now()), t = new Date(`${dia}T12:31:00-03:00`).getTime();
  const pedidos = [];
  const fetcher = async (url, init) => { pedidos.push({ url, init }); return new Response(null, { status: 201 }); };
  const r = await enviarLembretes(db, {}, t, fetcher);
  assert.deepEqual(r, ["ok", "ok"], "almoço e água das 12:30");
  assert.match(pedidos[0].init.headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.equal(pedidos[0].init.headers["content-encoding"], "aes128gcm");
  const textos = await Promise.all(pedidos.map(p => decifrar(new Uint8Array(p.init.body), ap)));
  assert.ok(textos.some(x => JSON.parse(x).titulo === "Almoço · 12:30"));
  assert.ok(!textos.join(" ").match(/kcal|peso|diagn/i), "sem dados de saúde na notificação");
  assert.deepEqual(await enviarLembretes(db, {}, t + 60e3, fetcher), [], "não repete");
  // bebeu 1 L: o lembrete das 13:30 não sai
  db.run("INSERT INTO food_diary VALUES('d1','pac1',?,1000)", dia);
  assert.deepEqual(await enviarLembretes(db, {}, new Date(`${dia}T13:30:30-03:00`).getTime(), fetcher), []);
  // próximo alarme: amanhã às 12:30
  assert.equal(proximoLembrete(db, new Date(`${dia}T13:31:00-03:00`).getTime()), new Date(`${dia}T12:30:00-03:00`).getTime() + 864e5);
  // serviço diz que a inscrição expirou: o aparelho sai da lista
  const r2 = await enviarLembretes(db, {}, new Date(`${dia}T12:30:30-03:00`).getTime() + 864e5, async () => new Response(null, { status: 410 }));
  assert.ok(r2.includes("removido"));
  assert.equal(db.um("SELECT COUNT(*) n FROM push_subs").n, 0);
  assert.equal(proximoLembrete(db), null, "sem aparelho, sem alarme");
});
