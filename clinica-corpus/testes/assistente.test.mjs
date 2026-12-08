// Corpus Intelligence · testes do Corpus Assistente (Fase 5), LOCAL.
// A Meta e a API da Anthropic são simuladas nesta máquina (porta 8799), como em integracoes.test.mjs.
// Testa o NOSSO lado: desligado por padrão, base legal obrigatória, ferramentas com dados reais,
// agendamento só com SIM do paciente, encaminhamento para a equipe, "assumir atendimento" e minimização de dados.
// Rode depois de integracoes.test.mjs, com o mesmo wrangler (inclua --var ANTHROPIC_API_KEY:ak-teste).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, headers = {}, corpo } = {}) {
  const h = { ...headers };
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET" && quem) h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch(API + caminho, { method: metodo, headers: h, body: corpo ?? (dados !== undefined ? JSON.stringify(dados) : undefined), redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc && quem) { const m = sc.match(/__Host-corpus_s=([^;]*)/); if (m) sess[quem] = m[1] ? `__Host-corpus_s=${m[1]}` : undefined; }
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, body: tipo.includes("json") ? await r.json() : await r.text() };
}
const diaUtil = n => { let d = new Date(Date.now() - 3 * 3600e3 + n * 864e5); while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 864e5); return d.toISOString().slice(0, 10); };
const espera = ms => new Promise(r => setTimeout(r, ms));
async function ate(cond, ms = 10000) { const fim = Date.now() + ms; while (Date.now() < fim) { const v = await cond(); if (v) return v; await espera(250); } return cond(); }
const ctx = { dia: diaUtil(25) };
const TEL = "5531990000050";

// ---------------------------------------------------------------- simulador (Meta + Anthropic)
const sim = { wa: [], ia: [] };
const servidor = http.createServer(async (req, res) => {
  let corpo = ""; for await (const c of req) corpo += c;
  const j = (o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.url === "/graph.facebook.com/v22.0/555000/messages") { sim.wa.push(JSON.parse(corpo)); return j({ messages: [{ id: "wamid.A" + sim.wa.length }] }); }
  if (req.url === "/api.anthropic.com/v1/messages") {
    const b = JSON.parse(corpo); sim.ia.push({ headers: req.headers, corpo, b });
    if (req.headers["x-api-key"] !== "ak-teste") return j({ type: "error", error: { type: "authentication_error", message: "x" } }, 401);
    const ult = b.messages[b.messages.length - 1];
    const usar = (name, input) => j({ id: "msg_" + sim.ia.length, type: "message", role: "assistant", model: b.model, stop_reason: "tool_use", content: [{ type: "tool_use", id: "tu_" + sim.ia.length, name, input }] });
    const falar = text => j({ id: "msg_" + sim.ia.length, type: "message", role: "assistant", model: b.model, stop_reason: "end_turn", content: [{ type: "text", text }] });
    if (typeof ult.content === "string") {
      if (/dieta/i.test(ult.content)) return usar("encaminhar_humano", { motivo: "Dúvida sobre alimentação" });
      const d = ult.content.match(/\d{4}-\d{2}-\d{2}/);
      if (/marcar/i.test(ult.content) && d) return usar("horarios_livres", { profissional: "breno", servico: "consulta", data: d[0] });
      return falar("Olá! Posso ajudar com informações e agendamentos.");
    }
    const tr = ult.content.find(x => x.type === "tool_result"), anterior = b.messages[b.messages.length - 2].content.find(x => x.type === "tool_use");
    const saida = JSON.parse(tr.content);
    if (anterior.name === "horarios_livres") return usar("propor_agendamento", { profissional: "breno", servico: "consulta", data: saida.data, hora: saida.horarios[0], nome: "Maria Teste Assistente" });
    if (anterior.name === "propor_agendamento") return falar(`Perfeito: ${saida.resumo}. Para confirmar, responda SIM.`);
    if (anterior.name === "encaminhar_humano") return falar("Sua dúvida vai para a equipe da clínica, que responde por aqui em breve.");
    return falar("Certo.");
  }
  j({ error: "rota simulada inexistente " + req.url }, 404);
});
await new Promise(r => servidor.listen(8799, "127.0.0.1", r));
after(() => servidor.close());

const assinar = corpo => "sha256=" + crypto.createHmac("sha256", "segredo-app-teste").update(corpo).digest("hex");
let nMsg = 0;
function recebe(texto, de = TEL) {
  const corpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { metadata: { phone_number_id: "555000" }, contacts: [{ wa_id: de, profile: { name: "Maria" } }],
    messages: [{ from: de, id: `wamid.X${Date.now()}${nMsg++}`, type: "text", text: { body: texto } }] } }] }] });
  return call(null, "/whatsapp/webhook", { metodo: "POST", corpo, headers: { "content-type": "application/json", "x-hub-signature-256": assinar(corpo) } });
}
const textos = () => sim.wa.filter(m => m.type === "text" && m.to === TEL).map(m => m.text.body);

test("X01 · desligado por padrão: a mensagem fica para a equipe, sem chamar a IA", async () => {
  let r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200);
  r = await call("breno", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `breno${R}@corpus.invalid`, senha: "Senhabreno2026x" } }); assert.equal(r.status, 200);
  r = await recebe("Oi, tudo bem?"); assert.equal(r.status, 200);
  await espera(1500);
  assert.equal(sim.ia.length, 0, "IA não é chamada com o assistente desligado");
  r = await call("admin", "/integracoes/conversas");
  assert.equal(r.status, 200);
  assert.equal(r.body.assistente.ativo, false);
  const c = r.body.conversas.find(x => x.telefone === TEL);
  assert.ok(c, "conversa criada"); assert.equal(c.naoLidas, 1); assert.equal(c.estado, "aberta"); ctx.conv = c.id;
  r = await call("breno", "/integracoes/conversas"); assert.equal(r.status, 403, "profissional não lê a central");
});

test("X02 · ligar exige confirmar a base legal (LGPD) e o contrato com o provedor de IA", async () => {
  let r = await call("admin", "/integracoes/assistente", { metodo: "PUT", dados: { ativo: true } });
  assert.equal(r.status, 400);
  r = await call("breno", "/integracoes/assistente", { metodo: "PUT", dados: { ativo: true, baseLegal: true } }); assert.equal(r.status, 403);
  r = await call("admin", "/integracoes/assistente", { metodo: "PUT", dados: { ativo: true, baseLegal: true } }); assert.equal(r.status, 200);
  r = await call("admin", "/integracoes/conversas");
  assert.equal(r.body.assistente.ativo, true); assert.deepEqual(r.body.assistente.faltando, []); assert.equal(r.body.assistente.modelo, "claude-opus-5-5");
});

test("X03 · agenda com horário real e só grava depois do SIM do paciente; a IA não recebe o telefone", async () => {
  const antes = sim.ia.length;
  let r = await recebe(`Quero marcar uma consulta com o Breno no dia ${ctx.dia}`);
  const pedido = await ate(() => textos().find(t => /responda SIM/.test(t)));
  assert.ok(pedido, "assistente propôs e pediu SIM");
  const chamadas = sim.ia.slice(antes);
  assert.ok(chamadas.length >= 3, "usou as ferramentas");
  assert.equal(chamadas[0].b.model, "claude-opus-5-5");
  assert.equal(chamadas[0].headers["anthropic-version"], "2026-10-21");
  assert.ok(chamadas[0].b.tools.some(t => t.name === "horarios_livres" && t.strict === true));
  for (const c of chamadas) { assert.ok(!c.corpo.includes("990000050"), "telefone nunca vai para a IA"); assert.ok(!/diagn|prescrev/i.test(c.b.system) || /Nunca faça diagnóstico/.test(c.b.system)); }
  const hora = pedido.match(/às (\d{2}:\d{2})/)[1];
  r = await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}`);
  assert.ok(!r.body.consultas.some(c => c.canal === "assistente"), "nada gravado antes do SIM");
  await recebe("sim");
  const marcada = await ate(async () => (await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}`)).body.consultas.find(c => c.canal === "assistente" && c.hora === hora));
  assert.ok(marcada, "consulta gravada pelo motor, canal Corpus Assistente");
  assert.equal(marcada.paciente, "Maria Teste Assistente");
  assert.ok(await ate(() => textos().some(t => /^Consulta marcada/.test(t))), "confirmação enviada");
  assert.ok(await ate(() => sim.wa.some(m => m.type === "template" && m.to === TEL)), "modelo de confirmação segue o fluxo normal");
  ctx.marcada = marcada.id;
});

test("X04 · dúvida de saúde vai para a equipe e o robô para de responder", async () => {
  const antes = sim.ia.length;
  await recebe("Qual dieta devo seguir para emagrecer?");
  assert.ok(await ate(() => textos().some(t => /equipe da clínica/.test(t))));
  let r = await call("admin", `/integracoes/conversas/${ctx.conv}`);
  assert.equal(r.body.conversa.estado, "humano"); assert.equal(r.body.conversa.robo, false);
  const n = sim.ia.length;
  assert.ok(n > antes);
  await recebe("Oi? Alguém?");
  await espera(1500);
  assert.equal(sim.ia.length, n, "com a equipe no atendimento, a IA não é chamada");
  r = await call("admin", "/integracoes/conversas?estado=humano");
  assert.ok(r.body.conversas.some(c => c.id === ctx.conv && c.naoLidas >= 1));
});

test("X05 · equipe responde, devolve ao assistente, resolve; tempo de resposta medido", async () => {
  let r = await call("admin", `/integracoes/conversas/${ctx.conv}`);
  assert.equal(r.body.janelaAberta, true);
  assert.ok(r.body.mensagens.some(m => m.tipo === "assistente"));
  r = await call("admin", `/integracoes/conversas/${ctx.conv}`);
  assert.equal(r.body.conversa.naoLidas, 0, "abrir marca como lida");
  r = await call("admin", `/integracoes/conversas/${ctx.conv}/responder`, { metodo: "POST", dados: { texto: "Olá, Maria! Aqui é a recepção. A nutricionista vai orientar na consulta." } });
  assert.equal(r.status, 200);
  assert.ok(await ate(() => textos().some(t => /Aqui é a recepção/.test(t))));
  r = await call("admin", `/integracoes/conversas/${ctx.conv}/devolver`, { metodo: "POST", dados: {} });
  r = await call("admin", `/integracoes/conversas/${ctx.conv}`);
  assert.equal(r.body.conversa.robo, true); assert.equal(r.body.conversa.estado, "aberta");
  r = await call("admin", `/integracoes/conversas/${ctx.conv}/assumir`, { metodo: "POST", dados: {} });
  r = await call("admin", `/integracoes/conversas/${ctx.conv}`); assert.equal(r.body.conversa.robo, false);
  r = await call("admin", `/integracoes/conversas/${ctx.conv}/resolver`, { metodo: "POST", dados: {} });
  r = await call("admin", "/integracoes/conversas");
  const c = r.body.conversas.find(x => x.id === ctx.conv);
  assert.equal(c.estado, "resolvida"); assert.ok(c.tempoMedioMin !== null, "tempo médio calculado"); assert.ok(r.body.tempoMedioMin !== null);
  r = await call("admin", "/integracoes/conversas/00000000-0000-0000-0000-000000000000"); assert.equal(r.status, 404);
  // desliga de novo para não afetar outras suítes
  await call("admin", "/integracoes/assistente", { metodo: "PUT", dados: { ativo: false, baseLegal: true } });
});
