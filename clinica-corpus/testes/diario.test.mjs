// Corpus Connect · diário com alimentos e passos, foto analisada por IA (simulada) e o liga/desliga do admin.
// LOCAL. Rode depois de portal.test.mjs (mesmo TESTE_R), com o wrangler dev ligado com
// --var ANTHROPIC_API_KEY:ak-teste --var TESTE_API_BASE:http://127.0.0.1:8799 (a Anthropic é simulada aqui).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, corpo, tipo } = {}) {
  const h = {};
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET") h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  if (tipo) h["content-type"] = tipo;
  const r = await fetch(API + caminho, { method: metodo, headers: h, body: corpo ?? (dados !== undefined ? JSON.stringify(dados) : undefined), redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc) { const m = sc.match(/(__Host-corpus_[a-z])=([^;]*)/); if (m) sess[quem] = m[2] ? `${m[1]}=${m[2]}` : undefined; }
  return { status: r.status, body: (r.headers.get("content-type") || "").includes("json") ? await r.json() : await r.text() };
}
const ctx = {};

// simulador da API da Anthropic: confere o pedido e devolve o JSON estruturado
const ia = [];
const servidor = http.createServer(async (req, res) => {
  let corpo = ""; for await (const c of req) corpo += c;
  const j = (o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.url !== "/api.anthropic.com/v1/messages") return j({ error: "rota" }, 404);
  const b = JSON.parse(corpo); ia.push({ headers: req.headers, b });
  if (req.headers["x-api-key"] !== "ak-teste") return j({ type: "error", error: { type: "authentication_error", message: "x" } }, 401);
  j({ id: "msg_1", type: "message", role: "assistant", model: b.model, stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify({ itens: [{ nome: "Arroz branco cozido", gramas: 120, medida: "3 colheres de sopa", confianca: "alta" }, { nome: "Feijão carioca cozido", gramas: 80.4, confianca: "media" }, { nome: "", gramas: 10 }], observacao: "Prato de almoço." }) }] });
});
await new Promise(r => servidor.listen(8799, "127.0.0.1", r));
after(() => servidor.close());

// JPEG mínimo válido (cabeçalho FF D8 FF)
const JPG = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");

test("D01 · logins", async () => {
  let r = await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "novaSenha2" } });
  assert.equal(r.status, 200);
  r = await call("breno", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `breno${R}@corpus.invalid`, senha: "Senhabreno2026x" } });
  assert.equal(r.status, 200);
  r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200, "admin de teste (criado por portal.test.mjs/integracoes)");
});

test("D02 · diário com alimentos e passos", async () => {
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  let r = await call("alfa", "/paciente/diario", { metodo: "POST", dados: { data: hoje, hora: "12:30", refeicao: "almoco", itens: [{ aid: "taco-3", nome: "Arroz, tipo 1, cozido", g: 90, kcal: 115.2, cho: 25.3, ptn: 2.3, lip: 0.2, fib: 1.4, origem: "tabela" }] } });
  assert.equal(r.status, 200); ctx.reg = r.body.id;
  r = await call("alfa", "/paciente/diario", { metodo: "POST", dados: { data: hoje, refeicao: "outro", passos: 6543 } });
  assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/diario");
  const reg = r.body.diario.find(x => x.id === ctx.reg);
  assert.equal(reg.itens[0].kcal, 115.2); assert.equal(reg.itens[0].origem, "tabela");
  assert.ok(r.body.diario.some(x => x.passos === 6543));
  assert.equal(typeof r.body.fotoIA, "boolean");
  // validação: sem gramas, lista grande, passos absurdos, NaN
  for (const dados of [{ itens: [{ nome: "x" }] }, { itens: Array.from({ length: 31 }, () => ({ nome: "a", g: 1 })) }, { passos: 200000 }, { itens: "lixo" }]) {
    r = await call("alfa", "/paciente/diario", { metodo: "POST", dados: { data: hoje, refeicao: "outro", ...dados } });
    assert.equal(r.status, 400, JSON.stringify(dados).slice(0, 60));
  }
  // valor inválido de nutriente é descartado, não vira NaN
  r = await call("alfa", `/paciente/diario/${ctx.reg}/itens`, { metodo: "POST", dados: { itens: [{ nome: "Banana", g: 70, kcal: "abc", cho: -5, ptn: 1 }] } });
  assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/diario");
  const b = r.body.diario.find(x => x.id === ctx.reg).itens[0];
  assert.equal(b.kcal, undefined); assert.equal(b.cho, undefined); assert.equal(b.ptn, 1);
  // o profissional vê os mesmos dados
  const p = await call("breno", "/prof/pacientes");
  const pac = p.body.pacientes.find(x => /alfa/i.test(x.nome) || x.email?.startsWith("alfa"))?.id;
  if (pac) { const d = await call("breno", "/prof/nutri/paciente/" + pac); if (d.status === 200) assert.ok(d.body.diario.some(x => x.passos === 6543)); }
  // outro paciente não mexe no registro
  r = await call("breno", `/paciente/diario/${ctx.reg}/itens`, { metodo: "POST", dados: { itens: [] } });
  assert.ok([401, 403].includes(r.status));
});

test("D03 · foto com IA: desligada por padrão, exige base legal, lista para conferir", async () => {
  let r = await call("alfa", "/paciente/diario/" + ctx.reg + "/foto", { metodo: "PUT", corpo: JPG, tipo: "image/jpeg" });
  assert.equal(r.status, 200);
  r = await call("admin", "/integracoes/foto-ia", { metodo: "PUT", dados: { ativo: false, baseLegal: false } });
  r = await call("alfa", `/paciente/diario/${ctx.reg}/analisar`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 409);
  r = await call("admin", "/integracoes/foto-ia", { metodo: "PUT", dados: { ativo: true } });
  assert.equal(r.status, 400);
  r = await call("alfa", "/integracoes/foto-ia", { metodo: "PUT", dados: { ativo: true, baseLegal: true } });
  assert.ok([401, 403].includes(r.status));
  r = await call("admin", "/integracoes/foto-ia", { metodo: "PUT", dados: { ativo: true, baseLegal: true } });
  assert.equal(r.status, 200);
  r = await call("admin", "/integracoes/foto-ia");
  assert.equal(r.body.ativo, true); assert.deepEqual(r.body.faltando, []);
  r = await call("alfa", `/paciente/diario/${ctx.reg}/analisar`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.itens.length, 2); // o item sem nome é descartado
  assert.equal(r.body.itens[0].gramas, 120); assert.equal(r.body.itens[1].gramas, 80);
  const pedido = ia[ia.length - 1];
  assert.equal(pedido.b.tool_choice, undefined); // o modelo recusa ferramenta forçada
  assert.equal(pedido.b.output_config.format.type, "json_schema");
  assert.equal(pedido.b.messages[0].content[0].type, "image");
  assert.equal(pedido.b.messages[0].content[0].source.media_type, "image/jpeg");
  // a análise não grava nada sozinha
  r = await call("alfa", "/paciente/diario");
  assert.equal(r.body.diario.find(x => x.id === ctx.reg).itens.length, 1);
  assert.equal(r.body.fotoIA, true);
  await call("admin", "/integracoes/foto-ia", { metodo: "PUT", dados: { ativo: false, baseLegal: false } });
});
