// Gera public/clinica/portal/taco-extra.js a partir dos CSVs públicos da TACO 4ª ed.
// (github.com/raulfdm/taco-api, pasta references/csv): food.csv, nutrients.csv, fatty-acids.csv.
// Uso: node clinica-corpus/ferramentas/gerar-taco-extra.mjs <pasta-dos-csv>
import fs from "node:fs";
const dir = process.argv[2]; if (!dir) throw new Error("Informe a pasta dos CSV.");
const parse = l => { const o = []; let c = "", q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === "," && !q) { o.push(c); c = ""; continue; } c += ch; } o.push(c); return o.map(x => x.trim()); };
const ler = f => { const [h, ...l] = fs.readFileSync(`${dir}/${f}`, "utf8").replace(/\r/g, "").trim().split("\n").map(parse); return l.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
const num = v => v === "" || v == null ? null : Number(v);
const food = Object.fromEntries(ler("food.csv").map(r => [r.id, r]));
const nut = Object.fromEntries(ler("nutrients.csv").map(r => [r.foodId, r]));
const fa = Object.fromEntries(ler("fatty-acids.csv").map(r => [r.foodId, r]));
const linhas = Object.keys(food).map(id => {
  const n = nut[id] || {}, f = fa[id] || {};
  const t1 = num(f["18:1t"]), t2 = num(f["18:2t"]);
  const trans = t1 == null && t2 == null ? null : Math.round(((t1 || 0) + (t2 || 0)) * 100) / 100;
  return `${id}:[${Number(food[id].categoryId)},${num(n.kJ)},${num(f.saturated)},${trans}]`;
});
const saida = `// CORPUS CONNECT · TACO 4ª ed. (NEPA/UNICAMP, 2011): dados complementares por número TACO
// [categoria TACO (1 a 15), energia kJ, ácidos graxos saturados (g), trans (g, soma 18:1t + 18:2t)]
// null = sem dado na fonte (na TACO original: não analisado ou traço). Gerado por clinica-corpus/ferramentas/gerar-taco-extra.mjs.
export const TACO_CATEGORIAS = { 1: "Cereais e derivados", 2: "Verduras, hortaliças e derivados", 3: "Frutas e derivados", 4: "Gorduras e óleos", 5: "Pescados e frutos do mar", 6: "Carnes e derivados", 7: "Leite e derivados", 8: "Bebidas", 9: "Ovos e derivados", 10: "Produtos açucarados", 11: "Miscelâneas", 12: "Outros alimentos industrializados", 13: "Alimentos preparados", 14: "Leguminosas e derivados", 15: "Nozes e sementes" };
export const TACO_EXTRA = {${linhas.join(",")}};
`.replace(/null/g, "null");
fs.writeFileSync(new URL("../../public/clinica/portal/taco-extra.js", import.meta.url), saida);
console.log("ok", linhas.length);
