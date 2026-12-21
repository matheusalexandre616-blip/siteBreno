// Checagem de interações: módulo puro, não precisa de servidor. node --test clinica-corpus/testes/interacoes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { analisar, vezesPorDia } from "../../public/clinica/portal/interacoes.js";
const tit = r => r.map(x => x.titulo).join(" | ");

test("medicamentos, condições e alergias", () => {
  let r = analisar({ itens: [{ nome: "Vitamina K2 MK-7", dose: "100 mcg" }], medicamentos: "Marevan 5 mg" });
  assert.equal(r[0].nivel, "alta"); assert.match(tit(r), /Vitamina K e varfarina/);
  r = analisar({ itens: [{ nome: "Ferro bisglicinato", dose: "30 mg" }], medicamentos: "Puran T4 50" }); assert.match(tit(r), /Ferro e levotiroxina/);
  r = analisar({ itens: [{ nome: "Hipérico 300 mg" }], medicamentos: "Sertralina" }); assert.equal(r[0].nivel, "alta");
  r = analisar({ itens: [{ nome: "Ômega-3 (óleo de peixe)" }], alergias: "Alergia a peixe" }); assert.match(tit(r), /alergia a peixe/);
  r = analisar({ itens: [{ nome: "Ashwagandha" }], condicoes: "Gestante, 20 semanas" }); assert.match(tit(r), /gestação/);
  assert.deepEqual(analisar({ itens: [{ nome: "Creatina", dose: "5 g" }], medicamentos: "Losartana" }), []);
  assert.deepEqual(analisar({ itens: [{ nome: "", dose: "" }], medicamentos: "Marevan" }), []);
});
test("limites superiores: unidades, frequência e soma", () => {
  assert.equal(vezesPorDia("2x ao dia"), 2); assert.equal(vezesPorDia("12/12h"), 2); assert.equal(vezesPorDia("de 8 em 8 horas"), 3); assert.equal(vezesPorDia("após o almoço"), 1);
  assert.equal(Math.round(vezesPorDia("1 cápsula por semana") * 7), 1); assert.equal(vezesPorDia("dias alternados"), .5);
  const lim = (nome, dose, posologia = "") => analisar({ itens: [{ nome, dose, posologia }] }).length;
  assert.equal(lim("Vitamina D3", "10.000 UI"), 1); assert.equal(lim("Vitamina D3", "2.000 UI"), 0);
  assert.equal(lim("Vitamina D3", "7.000 UI", "1 vez por semana"), 0); assert.equal(lim("Vitamina D3 2000 UI", "3 cápsulas"), 1);
  assert.equal(lim("Zinco quelato", "25 mg", "2x ao dia"), 1); assert.equal(lim("Zinco quelato", "25 mg"), 0);
  assert.equal(lim("Selênio", "200 mcg"), 0); assert.equal(lim("Selênio", "0,5 mg"), 1); assert.equal(lim("Vitamina C", "1 g"), 0);
  // soma de dois itens e fórmula com vários ativos no nome
  assert.match(tit(analisar({ itens: [{ nome: "Zinco", dose: "25 mg" }, { nome: "Multivitamínico com zinco 20 mg + selênio 50 mcg", dose: "1 cápsula" }] })), /Zinco: 45 mg/);
  assert.match(tit(analisar({ itens: [{ nome: "Ferro", dose: "30 mg" }, { nome: "Cálcio", dose: "500 mg" }] })), /Ferro e Cálcio/);
});
test("cápsulas por tomada e fórmula manipulada", () => {
  assert.match(tit(analisar({ itens: [{ nome: "Magnésio", dose: "150 mg", posologia: "2 cápsulas 2x ao dia" }] })), /Magnésio: 600 mg/);
  assert.deepEqual(analisar({ itens: [{ nome: "Magnésio", dose: "150 mg", posologia: "2 cápsulas à noite" }] }), []);
  // cálculo renal não é doença renal
  assert.deepEqual(analisar({ itens: [{ nome: "Magnésio", dose: "100 mg" }], condicoes: "cálculo renal em 2020" }), []);
});
