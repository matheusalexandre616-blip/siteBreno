// Gera clinica-corpus/dados/exemplo-equivalentes.json: dados de EXEMPLO do motor de porções.
// Composição: TACO 4ª ed. (taco.js + taco-extra.js). Medidas caseiras: as do banco de referência da Corpus
// (alimentos.js), marcadas como exemplo para aferir na clínica. Gramas equivalentes = energia da porção de
// referência do grupo ÷ energia do alimento (TACO), arredondadas a 5 g. Nenhum valor de livro.
import fs from "node:fs";
import { TACO } from "../../public/clinica/portal/taco.js";
import { TACO_EXTRA } from "../../public/clinica/portal/taco-extra.js";
const CAT_TACO = { 8: "bebida", 10: "sobremesa", 12: "industrializado", 13: "preparacao" };
const porId = Object.fromEntries(TACO.map(a => [a.taco, a]));
const alimento = (t, medidas = []) => {
  const a = porId[t], [cat, kj, sat, trans] = TACO_EXTRA[t] || [];
  const v = x => x == null ? "NA" : x;
  return { id: "taco-" + t, nome: a.n, fonte: "TACO 4ª ed., nº " + t, categoria: CAT_TACO[cat] || "natural", grupoEq: null, unidade: cat === 8 ? "mL" : "g", base: { gramas: 100 },
    nut: { kcal: v(a.kcal), kj: v(kj), cho: v(a.cho), ptn: v(a.ptn), lip: v(a.lip), sat: v(sat), trans: v(trans), col: v(a.mi.col), fib: v(a.fib), na: v(a.mi.na), ca: v(a.mi.ca), fe: v(a.mi.fe) },
    medidas: medidas.map(([nome, gramas]) => ({ nome, gramas, exemplo: true })) };
};
const GRUPOS = [
  ["cereais", "Cereais, pães e tubérculos", [3, 45, "colher de servir"], [[53, "unidade", 50], [88, "pedaço médio", 100], [129, "pedaço médio", 100]], 150],
  ["carnes", "Carnes e ovos", [410, 100, "filé médio"], [[488, "unidade", 50], [377, "bife médio", 100]], null],
  ["frutas", "Frutas", [182, 55, "unidade média"], [[222, "unidade média", 130], [226, "meia unidade", 155]], 70],
  ["laticinios", "Leite e derivados", [448, 170, "pote"], [[449, "pote", 170], [461, "fatia média", 30]], null]
];
const r5 = g => Math.max(5, Math.round(g / 5) * 5);
const alimentos = {}, grupos = [];
for (const [id, nome, [rt, rg, rmed], eqs, kcalGrupo] of GRUPOS) {
  const ref = porId[rt];
  const refG = kcalGrupo ? r5(kcalGrupo / ref.kcal * 100) : rg;
  const kcal = Math.round(ref.kcal * refG / 100);
  alimentos[rt] = { ...alimento(rt, [[rmed, rg]]), grupoEq: id };
  const itens = [{ alimentoId: "taco-" + rt, nome: ref.n, medida: `${String(Math.round(refG / rg * 10) / 10).replace(".", ",")} ${rmed}`, gramas: refG }];
  for (const [t, med, mg] of eqs) {
    const g = r5(kcal / porId[t].kcal * 100);
    alimentos[t] = { ...alimento(t, [[med, mg]]), grupoEq: id };
    itens.push({ alimentoId: "taco-" + t, nome: porId[t].n, medida: `${String(Math.round(g / mg * 10) / 10).replace(".", ",")} ${med}`, gramas: g });
  }
  const m = k => Math.round(ref[k] * refG / 100 * 10) / 10;
  grupos.push({ id, nome, kcal, cho: m("cho"), ptn: m("ptn"), lip: m("lip"), referencia: itens[0], itens });
}
// outras categorias, casos zerados e dados ausentes (NA) da própria TACO
for (const t of [471, 480, 477, 478, 533, 551, 13]) alimentos[t] = alimento(t);
const lista = Object.values(alimentos);
// item de TESTE (não é alimento real): mostra traço (Tr), não significativo (NS) e indisponível (NA) lado a lado
lista.push({ id: "exemplo-teste-1", nome: "Produto de teste (valores fictícios só para validar o motor)", fonte: "exemplo de teste", exemplo_teste: true, categoria: "industrializado", grupoEq: null, unidade: "g", base: { gramas: 30 },
  nut: { kcal: 120, kj: "NA", cho: 20, ptn: "Tr", lip: 3.5, sat: "NS", trans: 0, col: "NA", fib: "Tr", na: 150, ca: "NA", fe: "NA" }, medidas: [{ nome: "porção do rótulo", gramas: 30, exemplo: true }] });
const saida = { _sobre: "Dados de EXEMPLO do motor de porções da Corpus. Composição da TACO 4ª ed. (NEPA/UNICAMP); medidas caseiras do banco de referência da Corpus, para aferir; gramas equivalentes calculadas pela energia. 'NA' = sem dado na fonte. O item exemplo-teste-1 é fictício e serve só para testes.", alimentos: lista, grupos };
fs.writeFileSync(new URL("../dados/exemplo-equivalentes.json", import.meta.url), JSON.stringify(saida, null, 1));
console.log("ok", lista.length, "alimentos,", grupos.length, "grupos");
