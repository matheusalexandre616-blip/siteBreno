// Corpus Connect · IA do profissional, painel clínico, lembretes de cuidado, conferência do diário e teleconsulta.
// LOCAL. Rode depois de portal.test.mjs (mesmo TESTE_R), com o wrangler dev ligado com
// --var ANTHROPIC_API_KEY:ak-teste --var TESTE_API_BASE:http://127.0.0.1:8799 (a Anthropic é simulada aqui).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";

const BASE = process.env.BASE || "http://127.0.0.1:8787", API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo", sess = {}, ctx = {};
async function call(quem, caminho, { metodo = "GET", dados } = {}) {
  const h = {}; if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET") { h["x-corpus"] = "1"; h["content-type"] = "application/json"; }
  const r = await fetch(API + caminho, { method: metodo, headers: h, body: dados === undefined ? undefined : JSON.stringify(dados), redirect: "manual" });
  const m = r.headers.get("set-cookie")?.match(/(__Host-corpus_[a-z])=([^;]*)/); if (m) sess[quem] = m[2] ? `${m[1]}=${m[2]}` : undefined;
  return { status: r.status, body: (r.headers.get("content-type") || "").includes("json") ? await r.json() : await r.text() };
}
const post = (q, c, dados = {}) => call(q, c, { metodo: "POST", dados }), put = (q, c, dados) => call(q, c, { metodo: "PUT", dados });
const dia = n => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);

const ia = []; let resposta = {};
const servidor = http.createServer(async (req, res) => {
  let corpo = ""; for await (const c of req) corpo += c;
  ia.push(JSON.parse(corpo)); res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(typeof resposta === "function" ? resposta(ia.at(-1)) : resposta) }] }));
});
await new Promise(r => servidor.listen(8799, "127.0.0.1", r)); after(() => servidor.close());

test("N01 · logins e paciente", async () => {
  for (const [q, portal, email, senha] of [["alfa", "paciente", `alfa${R}@teste.invalid`, "novaSenha2"], ["breno", "profissional", `breno${R}@corpus.invalid`, "Senhabreno2026x"], ["admin", "admin", `admin${R}@teste.invalid`, "SenhaAdmin1234"]])
    assert.equal((await post(q, "/auth/login", { portal, email, senha })).status, 200, q);
  const l = (await call("breno", "/prof/pacientes")).body.pacientes, p = l.find(x => /alfa/i.test(x.nome));
  assert.ok(p, "paciente alfa vinculado"); ctx.pac = p.id; ctx.nome = p.nome;
});

test("N02 · IA desligada por padrão e só o admin liga, com base legal", async () => {
  assert.equal((await call("breno", "/prof/ia")).body.ativa, false);
  assert.equal((await post("breno", "/prof/ia/material", { tipo: "receitas", tema: "lanches" })).status, 409);
  assert.equal((await put("admin", "/integracoes/nutri-ia", { ativo: true, baseLegal: false })).status, 400);
  assert.ok([401, 403].includes((await put("breno", "/integracoes/nutri-ia", { ativo: true, baseLegal: true })).status));
  assert.equal((await put("admin", "/integracoes/nutri-ia", { ativo: true, baseLegal: true })).status, 200);
  assert.equal((await call("breno", "/prof/ia")).body.ativa, true);
  assert.ok((await call("alfa", "/prof/ia")).status >= 400, "paciente não usa");
});

test("N03 · rascunho de plano usa só alimentos da tabela e não envia o nome", async () => {
  resposta = pedido => { const t = JSON.stringify(pedido); ctx.enviado = t; const ids = [...new Set(t.match(/taco-\d+/g) || [])];
    return { refeicoes: [{ tipo: "cafe", hora: "07:30", observacao: "", modo: "", itens: [{ id: ids[0] || "taco-3", g: 100, gramas: 100, medida: "4 colheres" }, { id: "inventado-9", g: 50, gramas: 50, medida: "x" }] }], orientacoes: "Beber água.", justificativa: "Simples.", alertas: [] }; };
  const r = await post("breno", "/prof/ia/plano", { paciente_id: ctx.pac, meta: { kcal: 1800, ptn: 110 }, refeicoes: ["cafe"], preferencias: `${ctx.nome} não gosta de peixe` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.refeicoes[0].itens.length, 1, "item fora da tabela é descartado"); assert.ok(r.body.total.kcal > 0);
  assert.ok(!ctx.enviado.includes(ctx.nome), "nome não vai para a IA");
  assert.equal((await post("breno", "/prof/ia/plano", { paciente_id: ctx.pac, meta: {}, refeicoes: ["cafe"] })).status, 400);
  assert.ok((await post("breno", "/prof/ia/plano", { paciente_id: randomUUID(), meta: { kcal: 1800 }, refeicoes: ["cafe"] })).status >= 403);
});

test("N04 · material com IA", async () => {
  resposta = { titulo: "Lanches", texto: "1. Fruta com iogurte.", conferir: [] };
  const r = await post("breno", "/prof/ia/material", { tipo: "receitas", tema: "lanches rápidos", paciente_id: ctx.pac });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.match(r.body.texto, /iogurte/);
});

test("N05 · resumo de consulta exige rascunho próprio e consentimento", async () => {
  const novo = await post("breno", "/prof/atendimentos", { paciente_id: ctx.pac, data: dia(0), servico: "retorno", modelo: "nutricao" });
  assert.equal(novo.status, 200, JSON.stringify(novo.body)); const id = novo.body.id || novo.body.atendimento?.id; assert.ok(id);
  const texto = "Paciente veio para retorno, relata melhor adesão ao café da manhã e peso de 72,4 kg hoje.";
  assert.equal((await post("breno", "/prof/ia/consulta", { atendimento_id: id, texto })).status, 400);
  resposta = p => { const esq = p.output_config.format.schema.properties; return { ...Object.fromEntries(Object.entries(esq).map(([k, v]) => [k, v.type === "array" ? [] : v.type === "object" ? Object.fromEntries(Object.keys(v.properties || {}).map(c => [c, c === "peso" ? 72.4 : null])) : ""])) }; };
  const r = await post("breno", "/prof/ia/consulta", { atendimento_id: id, texto, autorizado: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(r.body.campos); ctx.campos = r.body.campos;
  assert.ok(!JSON.stringify(ia.at(-1)).includes(ctx.nome));
});

test("N06 · painel clínico: exame fora da faixa com evolução", async () => {
  for (const [d, v] of [[-90, "250"], [-2, "210"]]) {
    const r = await post("breno", "/prof/nutri/paciente/" + ctx.pac, { tipo: "exames", titulo: "Exames", data: dia(d), conteudo: { coleta: dia(d), itens: [{ exame: "Triglicerídeos", valor: v, unidade: "mg/dL", min: "", max: "150" }] } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  const p = (await call("breno", "/prof/painel-clinico")).body, a = p.alertas.find(x => x.id === ctx.pac), e = a.exames.find(x => /triglic/i.test(x.exame));
  assert.equal(e.valor, 210); assert.equal(e.anterior.valor, 250); assert.equal(e.sentido, "melhora"); assert.equal(e.status, "alterado");
  assert.ok((await call("admin", "/prof/painel-clinico")).status >= 400, "admin não vê");
  const i = (await call("breno", "/prof/painel-clinico/indicadores?paciente=" + ctx.pac)).body;
  assert.equal(i.minimo, 5); assert.ok(i.metricas.every(m => m.n == null || m.n >= 5), "grupo pequeno fica escondido");
  assert.ok(!JSON.stringify(i).includes(ctx.nome));
});

test("N07 · lembretes de cuidado", async () => {
  const url = "/prof/lembretes-cuidado/" + ctx.pac;
  assert.equal((await put("breno", url, { agua: true, metas: true, retorno: true, dias: 3 })).status, 400);
  assert.equal((await put("breno", url, { agua: true, metas: false, retorno: true, dias: 45 })).status, 200);
  let g = (await call("breno", url)).body; assert.equal(g.agua, true); assert.equal(g.dias, 45);
  let p = (await call("alfa", "/paciente/lembretes-cuidado")).body; assert.equal(p.lembretes.length, 1); assert.equal(p.silenciado, false);
  assert.equal((await put("alfa", "/paciente/lembretes-cuidado", { silenciar: true })).status, 200);
  await put("breno", url, { agua: true, metas: true, retorno: true, dias: 45 });
  assert.equal((await call("breno", url)).body.silenciado, true, "o silêncio do paciente vale");
  await put("alfa", "/paciente/lembretes-cuidado", { silenciar: false });
});

test("N08 · conferência do diário não altera o registro do paciente", async () => {
  const d = await post("alfa", "/paciente/diario", { data: dia(0), hora: "12:00", refeicao: "almoco", itens: [{ nome: "Arroz", g: 100, kcal: 128, origem: "foto" }] });
  assert.equal(d.status, 200, JSON.stringify(d.body)); const url = `/prof/diario/${d.body.id}/conferir`;
  assert.equal((await post("breno", url, { itens: [] })).status, 400);
  assert.ok((await post("alfa", url, { itens: [{ nome: "x", g: 1 }] })).status >= 400);
  assert.equal((await post("breno", url, { itens: [{ nome: "Arroz", g: 150, kcal: 192 }] })).status, 200);
  const x = (await call("alfa", "/paciente/diario")).body.diario.find(y => y.id === d.body.id);
  assert.equal(x.itens[0].g, 100); assert.equal(x.conferido.itens[0].g, 150); assert.ok(x.conferido.por);
  assert.equal((await post("breno", url, { desfazer: true })).status, 200);
});

test("N09 · teleconsulta: sala, horário e troca de sinais", async () => {
  const agora = new Date(Date.now() - 3 * 3600e3 + 5 * 60e3), hora = agora.toISOString().slice(11, 16);
  const c = await post("breno", "/agenda/consultas", { paciente_id: ctx.pac, servico: "retorno", data: agora.toISOString().slice(0, 10), hora, foraDoHorario: true });
  assert.equal(c.status, 200, JSON.stringify(c.body)); const id = c.body.id || c.body.consulta?.id; assert.ok(id, JSON.stringify(c.body)); ctx.consulta = id;
  const P = "/prof/teleconsulta/" + id, A = "/paciente/teleconsulta/" + id;
  assert.equal((await post("alfa", A + "/entrar", { sessao: randomUUID() })).status, 404, "presencial não tem sala");
  assert.equal((await put("breno", P, { online: true, link: "javascript:alert(1)" })).status, 400);
  assert.ok((await put("alfa", A, { online: true })).status >= 400);
  assert.equal((await put("breno", P, { online: true })).status, 200);
  const tele = (await call("alfa", "/paciente/consultas")).body.consultas.find(x => x.id === id).tele; assert.equal(tele.aberta, true); assert.equal(tele.sala, true);
  const sp = randomUUID(), sa = randomUUID(), ch = randomUUID();
  assert.equal((await post("breno", P + "/entrar", { sessao: sp })).status, 200); assert.equal((await post("alfa", A + "/entrar", { sessao: sa })).status, 200);
  let r = (await post("breno", P + "/sinal", { sessao: sp })).body; assert.equal(r.sessaoOutro, sa);
  await post("breno", P + "/sinal", { sessao: sp, sdp: "v=0 oferta", chamada: ch, para: sa });
  r = (await post("alfa", A + "/sinal", { sessao: sa })).body; assert.equal(r.sdp, "v=0 oferta"); assert.equal(r.chamada, ch);
  await post("alfa", A + "/sinal", { sessao: sa, sdp: "v=0 resposta", chamada: ch });
  r = (await post("breno", P + "/sinal", { sessao: sp })).body; assert.equal(r.sdp, "v=0 resposta");
  assert.equal((await post("alfa", A + "/sinal", { sessao: randomUUID() })).body.substituida, true);
  assert.ok((await post("alfa", "/paciente/teleconsulta/" + randomUUID() + "/entrar", { sessao: sa })).status === 403);
  await post("alfa", A + "/sair", { sessao: sa });
  assert.equal((await put("breno", P, { online: false })).status, 200);
});
