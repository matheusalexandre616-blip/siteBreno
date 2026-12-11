// Corpus Connect · tabelas de alimentos (importação em lote, medidas caseiras, equivalentes)
// e prescrição de manipulados. LOCAL. Rode depois de portal.test.mjs (mesmo TESTE_R), com o wrangler dev ligado.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, semCsrf = false } = {}) {
  const h = {};
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET" && !semCsrf) h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch(API + caminho, { method: metodo, headers: h, body: dados !== undefined ? JSON.stringify(dados) : undefined, redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc) { const m = sc.match(/(__Host-corpus_[a-z])=([^;]*)/); if (m) sess[quem] = m[2] ? `${m[1]}=${m[2]}` : undefined; }
  return { status: r.status, body: (r.headers.get("content-type") || "").includes("json") ? await r.json() : await r.text() };
}
const ctx = {};

test("T01 · logins", async () => {
  for (const s of ["breno", "valeria"]) {
    const r = await call(s, "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `${s}${R}@corpus.invalid`, senha: `Senha${s}2026x` } });
    assert.equal(r.status, 200, s);
  }
  const r = await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "novaSenha2" } });
  assert.equal(r.status, 200);
  const p = await call("breno", "/prof/pacientes");
  ctx.alfa = p.body.pacientes.find(x => /alfa/i.test(x.nome) || x.email?.startsWith("alfa"))?.id || p.body.pacientes[0]?.id;
  assert.ok(ctx.alfa);
});

test("T02 · importação em lote de alimentos e medidas caseiras", async () => {
  const itens = [
    { tipo: "alimento", titulo: "Pão caseiro teste", conteudo: { grupo: "cereais", kcal: 280, cho: 52, ptn: 8, lip: 4, fib: 2, medidas: [["fatia", 30], ["unidade", 50]], fonte: "rótulo" } },
    { tipo: "medida", titulo: "Arroz, tipo 1, cozido", conteudo: { aid: "taco-3", medidas: [["colher de servir cheia", 45]] } }
  ];
  let r = await call("breno", "/prof/biblioteca/lote", { metodo: "POST", dados: { itens } });
  assert.equal(r.status, 200); assert.equal(r.body.criados, 2);
  r = await call("breno", "/prof/biblioteca");
  const al = r.body.itens.find(i => i.tipo === "alimento" && i.titulo === "Pão caseiro teste");
  assert.ok(al); assert.deepEqual(al.conteudo.medidas[1], ["unidade", 50]);
  assert.ok(r.body.itens.some(i => i.tipo === "medida" && i.conteudo.aid === "taco-3"));
  // isolamento: outra profissional não vê
  r = await call("valeria", "/prof/biblioteca");
  assert.ok(!r.body.itens.some(i => i.titulo === "Pão caseiro teste"));
});

test("T03 · lote rejeita tipos não permitidos, excesso e chamada sem proteção CSRF", async () => {
  let r = await call("breno", "/prof/biblioteca/lote", { metodo: "POST", dados: { itens: [{ tipo: "modelo_plano", titulo: "x", conteudo: {} }] } });
  assert.equal(r.status, 400);
  r = await call("breno", "/prof/biblioteca/lote", { metodo: "POST", dados: { itens: Array.from({ length: 401 }, () => ({ tipo: "medida", titulo: "x", conteudo: {} })) } });
  assert.ok([400, 413].includes(r.status));
  r = await call("breno", "/prof/biblioteca/lote", { metodo: "POST", dados: { itens: [] } });
  assert.equal(r.status, 400);
  r = await call("breno", "/prof/biblioteca/lote", { metodo: "POST", dados: { itens: [{ tipo: "medida", titulo: "x", conteudo: {} }] }, semCsrf: true });
  assert.equal(r.status, 403);
  r = await call("alfa", "/prof/biblioteca/lote", { metodo: "POST", dados: { itens: [{ tipo: "medida", titulo: "x", conteudo: {} }] } });
  assert.ok([401, 403].includes(r.status));
});

test("T04 · tabela de equivalentes própria e plano por equivalentes com cópia da tabela", async () => {
  const grupos = { cereais: { nome: "Cereais", kcal: 150, cho: 30, ptn: 3, lip: 1.5 }, frutas: { nome: "Frutas", kcal: 70, cho: 17, ptn: 1, lip: 0.2 } };
  let r = await call("breno", "/prof/biblioteca", { metodo: "POST", dados: { tipo: "equivalentes", titulo: "Minha tabela", conteudo: { fonte: "teste", grupos, lista: [{ g: "cereais", n: "Arroz", med: "4 colheres de sopa", gr: 80 }] } } });
  assert.equal(r.status, 200);
  const plano = { modo: "equivalentes", meta: { kcal: 1500 }, refeicoes: [{ nome: "Café", hora: "07:00", porcoes: { cereais: 2, frutas: 1 } }], eqTab: { fonte: "teste", grupos, lista: [] } };
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "plano", titulo: "Plano equivalentes teste", conteudo: plano, liberar: true } });
  assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/plano");
  const meu = r.body.itens.find(i => i.titulo === "Plano equivalentes teste");
  assert.ok(meu); assert.equal(meu.conteudo.eqTab.grupos.cereais.kcal, 150);
});

test("T05 · prescrição de manipulados: salva, libera e o paciente vê", async () => {
  const conteudo = { formulas: [{ nome: "Fórmula 1", forma: "Cápsulas", quantidade: "60 cápsulas", ativos: [{ ativo: "Ativo A", dose: "100 mg" }], posologia: "1 ao dia", duracao: "60 dias" }], orientacoes: "Teste" };
  let r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "manipulado", titulo: "Manipulados teste", conteudo, liberar: true } });
  assert.equal(r.status, 200); ctx.manip = r.body.id;
  r = await call("alfa", "/paciente/plano");
  assert.ok(r.body.itens.some(i => i.tipo === "manipulado" && i.conteudo.formulas[0].ativos[0].dose === "100 mg"));
  // outra profissional não abre o item do Breno
  r = await call("valeria", `/prof/nutri/item/${ctx.manip}`, { metodo: "PUT", dados: { titulo: "x", conteudo: {} } });
  assert.equal(r.status, 403);
});
