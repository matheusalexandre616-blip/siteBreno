// Motor de porções, medidas caseiras e equivalentes: testes unitários (sem servidor).
// node --test clinica-corpus/testes/motor.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as M from "../../public/clinica/portal/motor-porcoes.js";

const dados = JSON.parse(fs.readFileSync(new URL("../dados/exemplo-equivalentes.json", import.meta.url), "utf8"));
const porId = new Map(dados.alimentos.map(a => [a.id, a]));
const achar = id => porId.get(id);
const semNaN = obj => Object.values(obj).every(v => Number.isFinite(v));

test("valores especiais: Tr e NS contam 0, NA fica de fora, texto com vírgula vira número", () => {
  assert.deepEqual(M.lerValor("Tr"), { n: 0, flag: "Tr" });
  assert.deepEqual(M.lerValor("traços"), { n: 0, flag: "Tr" });
  assert.deepEqual(M.lerValor("NS"), { n: 0, flag: "NS" });
  for (const v of ["NA", "nd", "-", "", null, undefined, "abc", NaN, Infinity]) assert.equal(M.lerValor(v).n, null, String(v));
  assert.equal(M.lerValor("12,5").n, 12.5);
});

test("cálculo por gramas e por porção de medida caseira (multiplicador 0,5x a 2x)", () => {
  const arroz = achar("taco-3"); // 128 kcal / 100 g (TACO)
  assert.equal(M.calcularItem(arroz, { gramas: 100 }).valores.kcal, 128);
  assert.equal(M.calcularItem(arroz, { gramas: 50 }).valores.kcal, 64);
  const med = arroz.medidas[0]; // colher de servir 45 g
  for (const [p, g] of [[0.5, 22.5], [1, 45], [1.5, 67.5], [2, 90]]) {
    assert.equal(M.gramasDe(arroz, { porcoes: p, medida: med.nome }), g);
    assert.equal(M.calcularItem(arroz, { porcoes: p, medida: 0 }).valores.kcal, M.arred(128 * g / 100, 2));
  }
  assert.equal(M.gramasDe(arroz, { porcoes: "1,5", medida: 0 }), 67.5);
  assert.equal(M.gramasDe(arroz, { gramas: -10 }), 0);
});

test("item com traço, não significativo e indisponível não gera NaN e marca o que falta", () => {
  const p = achar("exemplo-teste-1"); // base 30 g
  const r = M.calcularItem(p, { porcoes: 2 });
  assert.equal(r.gramas, 60);
  assert.equal(r.valores.kcal, 240); assert.equal(r.valores.ptn, 0); assert.equal(r.valores.sat, 0);
  assert.ok(semNaN(r.valores));
  assert.ok(r.faltando.includes("col")); assert.ok(!r.faltando.includes("ptn"));
  assert.equal(r.especiais.ptn, "Tr"); assert.equal(r.especiais.sat, "NS");
  assert.equal(r.valores.kj, M.arred(240 * M.KCAL_KJ, 2)); // kJ calculado quando a fonte não traz
});

test("totais por refeição e do dia, com alimentos zerados e dados ausentes", () => {
  const plano = { refeicoes: [
    { nome: "Café da manhã", itens: [{ aid: "taco-53", nome: "Pão", g: 50 }, { aid: "taco-477", nome: "Chá preto", g: 200 }] },
    { nome: "Almoço", itens: [{ aid: "taco-3", nome: "Arroz", g: 100 }, { aid: "taco-410", nome: "Frango", g: 100 }] },
    { nome: "Lanche", itens: [{ aid: "nao-existe", nome: "Sem cadastro", g: 30 }, { aid: "x", nome: "Guardado no plano", g: 200, b: { kcal: 50, cho: 10 } }] }
  ] };
  const t = M.totaisDia(plano, achar);
  assert.equal(t.porRefeicao[0].valores.kcal, 150 + 4); // pão 300 kcal/100 g × 50 g + chá 2 kcal/100 mL × 200 mL
  assert.equal(t.porRefeicao[1].valores.kcal, 128 + 159);
  assert.equal(t.porRefeicao[2].valores.kcal, 100); // reserva "b" guardada no item
  assert.equal(t.dia.valores.kcal, 154 + 287 + 100);
  assert.ok(semNaN(t.dia.valores));
  assert.ok(t.dia.incompletos.includes("vitc")); // a TACO do chá não traz alguns nutrientes
});

test("trocar por equivalente: lista do mesmo grupo, ajusta gramas, recalcula e guarda histórico", () => {
  const plano = { refeicoes: [{ nome: "Almoço", itens: [{ aid: "taco-3", nome: "Arroz, tipo 1, cozido", g: 230, med: "2 porções" }] }] };
  const { grupo, porcoes, opcoes, atual } = M.opcoesTroca(plano.refeicoes[0].itens[0], dados.grupos, achar);
  assert.equal(grupo.id, "cereais");
  assert.equal(porcoes, 2); // 230 g ÷ 115 g da porção do arroz
  const pao = opcoes.find(o => o.alimentoId === "taco-53");
  assert.equal(pao.gramas, 100); assert.match(pao.medida, /^2 unidade/);
  assert.ok(!opcoes.some(o => o.alimentoId === "taco-3")); // o próprio item não aparece
  assert.ok(Math.abs(pao.valores.kcal - atual.valores.kcal) < 15); // equivalência pela energia
  const novo = M.trocarItem(plano, 0, 0, pao, { quando: "2026-12-11T12:00:00Z", autor: "breno", achar });
  assert.equal(plano.refeicoes[0].itens[0].aid, "taco-3"); // o original não muda
  assert.equal(novo.refeicoes[0].itens[0].aid, "taco-53");
  assert.equal(novo.historico.length, 1);
  assert.equal(novo.historico[0].de.nome, "Arroz, tipo 1, cozido"); assert.equal(novo.historico[0].para.g, 100);
  assert.equal(M.totaisDia(novo, achar).dia.valores.kcal, 300);
});

test("opção fora das tabelas usa o valor do grupo (estimado) sem NaN", () => {
  const grupos = [{ id: "g", nome: "Grupo", kcal: 100, cho: 20, ptn: 2, lip: 1, itens: [{ alimentoId: "taco-3", nome: "Arroz", gramas: 80 }, { alimentoId: null, nome: "Alimento só da lista", medida: "1 unidade", gramas: 40 }] }];
  const { opcoes } = M.opcoesTroca({ aid: "taco-3", nome: "Arroz", g: 80 }, grupos, achar);
  assert.equal(opcoes.length, 1); assert.equal(opcoes[0].estimado, true);
  assert.equal(opcoes[0].valores.kcal, 100); assert.ok(semNaN(opcoes[0].valores));
  const novo = M.trocarItem({ refeicoes: [{ itens: [{ aid: "taco-3", nome: "Arroz", g: 80 }] }] }, 0, 0, opcoes[0], { achar });
  assert.equal(M.totaisDia(novo, achar).dia.valores.kcal, 100);
});

test("sem grupo: nenhuma opção e nada quebra", () => {
  const r = M.opcoesTroca({ aid: "taco-471", nome: "Café", g: 100 }, dados.grupos, achar);
  assert.equal(r.grupo, null); assert.deepEqual(r.opcoes, []);
  assert.deepEqual(M.trocarItem({ refeicoes: [] }, 0, 0, null).refeicoes, []);
});

test("medida caseira escalada pela quantidade de porções", async () => {
  const { escalarMedida } = await import("../../public/clinica/portal/motor-porcoes.js");
  assert.equal(escalarMedida("2,6 colher de servir", 0.5), "1,3 colher de servir");
  assert.equal(escalarMedida("1 unidade média", 2), "2 unidade média");
  assert.equal(escalarMedida("fatia fina", 1.5), "1,5 × fatia fina");
  assert.equal(escalarMedida("", 2), "");
});

test("cardápio de 7 dias: dia 1 é o plano, os outros giram os equivalentes reais do grupo", () => {
  const plano = { refeicoes: [{ nome: "Almoço", itens: [{ aid: "taco-3", nome: "Arroz, tipo 1, cozido", g: 115, med: "1 porção" }] }] };
  const sem = M.cardapioSemana(plano, dados.grupos, achar);
  assert.equal(sem.length, 7);
  assert.equal(sem[0].refeicoes[0].itens[0].nome, "Arroz, tipo 1, cozido");
  const nomes = new Set(sem.map(d => d.refeicoes[0].itens[0].nome));
  assert.ok(nomes.size > 1);
  for (const d of sem) { assert.ok(Number.isFinite(d.kcal)); assert.ok(Math.abs(d.kcal - sem[0].kcal) < 20); }
  assert.equal(plano.refeicoes[0].itens[0].nome, "Arroz, tipo 1, cozido"); // não altera o plano
});
