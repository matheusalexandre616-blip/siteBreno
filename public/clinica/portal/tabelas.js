// CORPUS CONNECT · Tabelas de alimentos: composição química, medidas caseiras e equivalentes
// Fontes, sempre identificadas na tela:
//  - TACO 4ª edição (NEPA/UNICAMP, 2011), tabela pública, 591 alimentos com macro e micronutrientes (taco.js).
//  - Banco de referência da Corpus (alimentos.js), com uma medida caseira sugerida por alimento.
//  - Tabelas do próprio profissional, importadas por planilha (ex.: a tabela de equivalentes e medidas
//    caseiras que ele já usa e tem licença para usar). Ficam só na biblioteca dele, no servidor da clínica.
// A lista de equivalentes padrão é CALCULADA a partir dos alimentos do sistema (gramas que dão a
// energia de referência de 1 porção do grupo). Não reproduz nenhuma tabela publicada.
import { api, h, ic, numBR, toast, msg, enviando, modal, confirmar, campo, vazio, cabecalho } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { ALIMENTOS, GRUPOS } from "/clinica/portal/alimentos.js";
import { lerValor, CATEGORIAS, ESPECIAIS } from "/clinica/portal/motor-porcoes.js";
export { CATEGORIAS };

const nv = v => C.n(v);
export const semAc = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const arred5 = g => Math.max(5, Math.round(g / 5) * 5);
const slug = s => semAc(s).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 36) || "grupo";

let TACO_MOD = null;
export async function carregarTaco() {
  if (!TACO_MOD) { const [t, x] = await Promise.all([import("/clinica/portal/taco.js"), import("/clinica/portal/taco-extra.js")]); TACO_MOD = { ...t, ...x }; }
  return TACO_MOD;
}
// categoria de composição a partir da categoria da TACO (classificação automática; o resto é "natural")
const CAT_TACO = { 8: "bebida", 10: "sobremesa", 12: "industrializado", 13: "preparacao" };
// nutrientes extras guardados nos alimentos do profissional (além de kcal, cho, ptn, lip, fib)
export const EXTRAS = [["kj", "Energia (kJ)"], ["sat", "Saturadas (g)"], ["trans", "Trans (g)"], ["col", "Colesterol (mg)"], ["na", "Sódio (mg)"]];
let BIB = null;
export async function bibliotecaTab(forcar = false) { if (!BIB || forcar) BIB = (await api("/prof/biblioteca")).itens; return BIB; }
export const limparCache = () => { BIB = null; };

// ---------------------------------------------------------------- base completa de alimentos
// Cada alimento: { id, n, g, kcal, cho, ptn, lip, fib, fonte, medidas: [[texto, gramas]], m (1ª medida), mi? (micros TACO) }
export async function baseAlimentos(bib) {
  bib ||= await bibliotecaTab().catch(() => []);
  const { TACO, TACO_EXTRA } = await carregarTaco();
  const extra = {};
  for (const i of bib.filter(i => i.tipo === "medida")) (extra[i.conteudo.aid] ||= []).push(...(i.conteudo.medidas || []).filter(m => m?.[0] && nv(m[1])).map(m => [m[0], nv(m[1]), i.id]));
  const proprios = bib.filter(i => i.tipo === "alimento").map(i => {
    const c = i.conteudo;
    const med = Array.isArray(c.medidas) && c.medidas.length ? c.medidas.filter(m => m?.[0] && nv(m[1])).map(m => [m[0], nv(m[1])]) : c.medida ? [[c.medida, nv(c.medidaG) || 100]] : [];
    const flags = c.flags && typeof c.flags === "object" ? c.flags : {};
    const extra = Object.fromEntries(EXTRAS.map(([k]) => [k, nv(c[k])]));
    return { id: "p-" + i.id, bibId: i.id, n: i.titulo, g: c.grupo || "outros", kcal: nv(c.kcal) || 0, cho: nv(c.cho) || 0, ptn: nv(c.ptn) || 0, lip: nv(c.lip) || 0, fib: nv(c.fib) || 0,
      ...extra, cat: CATEGORIAS[c.categoria] ? c.categoria : "natural", flags, baseOrig: nv(c.base) || 100,
      fonte: c.fonte || "Seu alimento", lote: c.lote || null, medidas: med, proprio: true };
  });
  // valores cadastrados por porção (ex.: 30 g do rótulo) viram valores por 100 g, que é como o plano calcula
  for (const a of proprios) if (a.baseOrig !== 100) { const f = 100 / a.baseOrig; for (const k of ["kcal", "cho", "ptn", "lip", "fib", ...EXTRAS.map(([x]) => x)]) if (a[k] != null) a[k] = C.arred(a[k] * f, 2); }
  const corpus = ALIMENTOS.map(a => ({ ...a, fonte: "Corpus", cat: "natural", medidas: a.m ? [a.m] : [] }));
  const taco = TACO.map(a => { const [ct, kj, sat, trans] = TACO_EXTRA[a.taco] || []; return { ...a, fonte: "TACO", cat: CAT_TACO[ct] || "natural", ctaco: ct, kj, sat, trans, col: a.mi.col ?? null, na: a.mi.na ?? null, medidas: [] }; });
  const todos = [...proprios, ...corpus, ...taco];
  for (const a of todos) { if (extra[a.id]) a.medidas = [...a.medidas, ...extra[a.id]]; a.m = a.medidas[0] ? [a.medidas[0][0], a.medidas[0][1]] : null; }
  return todos;
}

// ---------------------------------------------------------------- adaptadores para o motor (motor-porcoes.js)
// Converte um alimento da base para o formato do motor. Ausente vira "NA" (indisponível), nunca NaN.
export function paraMotor(a) {
  if (!a) return null;
  const nut = {};
  const val = k => { const f = a.flags?.[k]; if (f === "Tr" || f === "NS" || f === "NA") return f; const v = k in a ? a[k] : a.mi?.[k]; return v == null ? "NA" : v; };
  for (const k of ["kcal", "kj", "cho", "ptn", "lip", "sat", "trans", "col", "fib", "na"]) nut[k] = val(k);
  for (const k of ["ca", "fe", "k", "mg", "zn", "vitc", "vita"]) nut[k] = a.mi?.[k] ?? a.flags?.[k] ?? "NA";
  return { id: a.id, nome: a.n, categoria: a.cat || "natural", grupoEq: a.g, base: { gramas: a.base || 100 }, nut, medidas: (a.medidas || []).map(m => ({ nome: m[0], gramas: m[1] })) };
}
// grupos de equivalência no formato do motor; cada alimento da lista é ligado à base pelo nome
export function gruposMotor(tab, base) {
  const porNome = new Map(base.map(a => [semAc(a.n), a]));
  return Object.entries(tab.grupos).map(([g, G]) => {
    const itens = tab.lista.filter(x => x.g === g).map(x => ({ alimentoId: porNome.get(semAc(x.n))?.id || null, nome: x.n, medida: x.med || "", gramas: nv(x.gr) }));
    return { id: g, nome: G.nome, kcal: nv(G.kcal), cho: nv(G.cho), ptn: nv(G.ptn), lip: nv(G.lip), referencia: itens.find(i => i.ref) || itens[0] || null, itens };
  });
}
export const rotFlag = f => ESPECIAIS[f] || "";
// valor para mostrar: número, "Tr", "NS" ou "–" (indisponível)
export function mostraValor(a, k) { const f = a.flags?.[k]; if (f === "Tr" || f === "NS") return f; const v = k in a ? a[k] : a.mi?.[k]; return v == null ? "–" : numBR(v); }

// ---------------------------------------------------------------- equivalentes
// tabela: { origem, grupos: { chave: { nome, kcal, cho, ptn, lip } }, lista: [{ g, n, med, gr }] }
export function equivalentesPadrao() {
  const grupos = {}, lista = [];
  for (const [g, [nome, kcal]] of Object.entries(C.EQUIV)) {
    const foods = ALIMENTOS.filter(a => a.g === g && a.kcal > 5);
    const soma = { cho: 0, ptn: 0, lip: 0 };
    for (const a of foods) { const gr = kcal / a.kcal * 100; soma.cho += a.cho * gr / 100; soma.ptn += a.ptn * gr / 100; soma.lip += a.lip * gr / 100; }
    const k = foods.length || 1;
    grupos[g] = { nome, kcal, cho: C.arred(soma.cho / k, 1), ptn: C.arred(soma.ptn / k, 1), lip: C.arred(soma.lip / k, 1) };
    for (const a of foods) { const gr = arred5(C.gramasEquivalentes(a, g)); lista.push({ g, n: a.n, med: a.m ? `${numBR(C.arred(gr / a.m[1], 1))} ${a.m[0]}` : "", gr }); }
  }
  return { origem: "padrao", grupos, lista };
}
export function tabelaEquivalentes(bib) {
  const proprio = (bib || []).filter(i => i.tipo === "equivalentes").sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)))[0];
  if (proprio?.conteudo?.grupos && Object.keys(proprio.conteudo.grupos).length) return { origem: "propria", id: proprio.id, titulo: proprio.titulo, fonte: proprio.conteudo.fonte || "", grupos: proprio.conteudo.grupos, lista: proprio.conteudo.lista || [] };
  return equivalentesPadrao();
}
export function macrosPorcoes(porcoes, tab) {
  const t = { kcal: 0, cho: 0, ptn: 0, lip: 0 };
  for (const [g, n] of Object.entries(porcoes || {})) { const G = tab.grupos[g]; const q = Number(n) || 0; if (!G || !q) continue; for (const k of Object.keys(t)) t[k] += q * (nv(G[k]) || 0); }
  return t;
}
// cópia só dos grupos usados, guardada dentro do plano (o paciente e o PDF usam esta cópia)
export function snapshotEq(st, tab) {
  const usados = [...new Set((st.refeicoes || []).flatMap(r => Object.entries(r.porcoes || {}).filter(([, n]) => Number(n)).map(([g]) => g)))].filter(g => tab.grupos[g]);
  return { origem: tab.origem, fonte: tab.origem === "propria" ? tab.fonte || tab.titulo || "Tabela do profissional" : "Calculada pelo sistema a partir do banco de alimentos",
    grupos: Object.fromEntries(usados.map(g => [g, tab.grupos[g]])), lista: tab.lista.filter(x => usados.includes(x.g)).slice(0, 180) };
}

// Grade "Refeições do planejamento": refeições nas linhas, grupos nas colunas, macros e kcal somados em tempo real.
export function gradeEquivalentes(st, tab, aoMudar) {
  const grupos = Object.entries(tab.grupos);
  const resumo = h("div", { class: "eqg-resumo", role: "status" });
  const tbody = h("tbody");
  const tfoot = h("tfoot");
  const f1 = v => numBR(C.arred(v, 1));
  function totaisLinha(tr, r) { const t = macrosPorcoes(r.porcoes, tab); const c = tr.querySelectorAll("td.eqg-m"); [t.ptn, t.lip, t.cho].forEach((v, i) => { c[i].textContent = f1(v) + " g"; }); c[3].textContent = Math.round(t.kcal) + " kcal"; return t; }
  function pintarTotais() {
    const dia = { kcal: 0, cho: 0, ptn: 0, lip: 0 }, porGrupo = {};
    [...tbody.children].forEach((tr, i) => { const r = st.refeicoes[i]; if (!r) return; const t = totaisLinha(tr, r); for (const k in dia) dia[k] += t[k]; for (const [g, n] of Object.entries(r.porcoes || {})) porGrupo[g] = (porGrupo[g] || 0) + (Number(n) || 0); });
    tfoot.replaceChildren(h("tr", {}, h("th", { colspan: 2 }, "Total do dia"), grupos.map(([g]) => h("th", { class: "num" }, porGrupo[g] ? numBR(C.arred(porGrupo[g], 1)) : "–")),
      h("th", { class: "num" }, f1(dia.ptn) + " g"), h("th", { class: "num" }, f1(dia.lip) + " g"), h("th", { class: "num" }, f1(dia.cho) + " g"), h("th", { class: "num" }, Math.round(dia.kcal) + " kcal")));
    const meta = nv(st.meta?.kcal), p = meta ? Math.round(dia.kcal / meta * 100) : null;
    const dist = dia.kcal ? ` · CHO ${Math.round(dia.cho * 4 / dia.kcal * 100)}% · PTN ${Math.round(dia.ptn * 4 / dia.kcal * 100)}% · LIP ${Math.round(dia.lip * 9 / dia.kcal * 100)}%` : "";
    resumo.replaceChildren(h("b", {}, "Resumo"), ` Proteínas ${f1(dia.ptn)} g | Lipídios ${f1(dia.lip)} g | Carboidratos ${f1(dia.cho)} g | Calorias ${Math.round(dia.kcal)} kcal`,
      p != null ? h("span", { class: "eqg-pct " + (p > 110 ? "acima" : p < 90 ? "abaixo" : "ok") }, `${p}% da meta`) : null, h("small", {}, dist));
    return dia;
  }
  function pintar() {
    tbody.replaceChildren(...st.refeicoes.map((r, ri) => h("tr", {}, h("td", { class: "eqg-h" }, r.hora || "–"), h("th", { scope: "row", class: "eqg-n" }, r.nome || "Refeição"),
      grupos.map(([g, G]) => { const i = h("input", { type: "text", inputmode: "decimal", class: "eqg-in", "aria-label": `${G.nome} em ${r.nome || "refeição"} (porções)`, valor: r.porcoes?.[g] ? numBR(r.porcoes[g]) : "", placeholder: "0" });
        i.addEventListener("input", () => { (r.porcoes ||= {})[g] = nv(i.value) || 0; pintarTotais(); aoMudar?.(); }); return h("td", {}, i); }),
      h("td", { class: "num eqg-m p" }), h("td", { class: "num eqg-m l" }), h("td", { class: "num eqg-m c" }), h("td", { class: "num eqg-m k" }))));
    pintarTotais();
  }
  const thead = h("thead", {}, h("tr", {}, h("th", {}, "Hora"), h("th", {}, "Refeição"), grupos.map(([, G]) => h("th", { class: "eqg-gh", title: `${G.nome}: 1 porção = ${Math.round(nv(G.kcal) || 0)} kcal` }, h("span", {}, G.nome), h("small", {}, `${Math.round(nv(G.kcal) || 0)} kcal`))),
    h("th", { class: "eqg-p" }, "PTN"), h("th", { class: "eqg-l" }, "LIP"), h("th", { class: "eqg-c" }, "CHO"), h("th", {}, "Energia")));
  const el = h("section", { class: "card eqg" }, h("div", { class: "card-t" }, ic("grafico"), h("h3", {}, "Refeições do planejamento")),
    h("p", { class: "rot" }, "Prescreva as porções de cada grupo nas refeições. Proteínas, lipídios, carboidratos e calorias somam na hora. ",
      h("a", { href: "#alimentos/equivalentes" }, tab.origem === "propria" ? `Tabela: ${tab.fonte || tab.titulo || "sua tabela"}` : "Tabela padrão do sistema (calculada). Trocar pela sua")),
    h("div", { class: "tab-wrap" }, h("table", { class: "tabela eqg-tab" }, thead, tbody, tfoot)), resumo);
  pintar();
  return { el, pintar, pintarTotais };
}

// ---------------------------------------------------------------- planilhas (CSV)
export function lerCSV(texto) {
  texto = String(texto || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const primeira = texto.split("\n").find(l => l.trim()) || "";
  const sep = [";", "\t", ","].map(s => [s, primeira.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const linhas = []; let campoAtual = "", linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) { if (ch === '"' && texto[i + 1] === '"') { campoAtual += '"'; i++; } else if (ch === '"') aspas = false; else campoAtual += ch; continue; }
    if (ch === '"') aspas = true; else if (ch === sep) { linha.push(campoAtual); campoAtual = ""; } else if (ch === "\n") { linha.push(campoAtual); linhas.push(linha); linha = []; campoAtual = ""; } else campoAtual += ch;
  }
  if (campoAtual || linha.length) { linha.push(campoAtual); linhas.push(linha); }
  return linhas.map(l => l.map(c => c.trim())).filter(l => l.some(Boolean));
}
const COLS = {
  nome: ["nome", "alimento", "descricao", "descricao do alimento"], grupo: ["grupo", "grupo de equivalencia", "grupo equivalente"], categoria: ["categoria", "tipo", "categoria de composicao"],
  kj: ["kj", "energia kj", "energia (kj)"], sat: ["saturada", "saturadas", "gordura saturada", "gorduras saturadas", "ag saturados", "saturados"], trans: ["trans", "gordura trans", "gorduras trans"],
  col: ["colesterol", "colesterol (mg)"], na: ["sodio", "sodio (mg)"], base: ["valores por", "porcao (g)", "base (g)", "base"], ref: ["referencia", "alimento de referencia"], kcal: ["kcal", "energia", "calorias", "energia kcal", "energia (kcal)"],
  cho: ["carboidrato", "carboidratos", "cho", "carboidrato (g)", "carboidratos (g)"], ptn: ["proteina", "proteinas", "ptn", "proteina (g)", "proteinas (g)"],
  lip: ["lipidio", "lipidios", "gordura", "gorduras", "lip", "lipidios (g)", "gorduras totais"], fib: ["fibra", "fibras", "fibra alimentar", "fibra (g)"],
  medida: ["medida", "medida caseira", "porcao", "unidade"], gramas: ["gramas", "peso", "g", "peso (g)", "gramas da medida", "quantidade (g)"], fonte: ["fonte", "origem", "tabela"]
};
function mapaCab(cab) { const m = {}; cab.forEach((c, i) => { const t = semAc(c).replace(/\s+/g, " ").trim(); for (const [k, alias] of Object.entries(COLS)) if (m[k] == null && alias.includes(t)) m[k] = i; }); return m; }
const grupoDe = t => { const s = semAc(t); if (!s) return "outros"; if (GRUPOS[s]) return s;
  const pares = [["cereais", /cere|pao|paes|tuber|massa|arroz|raiz/], ["leguminosas", /legum|feij/], ["carnes", /carn|ovo|peix|frango/], ["laticinios", /leit|latic|queij|iogur/], ["frutas", /frut/], ["hortalicas", /hort|verdur|legume/], ["gorduras", /oleo|gord|oleag|azeit|castanh/]];
  return pares.find(([, re]) => re.test(s))?.[0] || "outros"; };

// linhas de alimentos/medidas -> { alimentos: [...], medidas: [...], erros: [...] }
export function interpretarAlimentos(linhas, base) {
  if (linhas.length < 2) return { alimentos: [], medidas: [], erros: ["A planilha precisa de uma linha de cabeçalho e pelo menos uma linha de dados."] };
  const m = mapaCab(linhas[0]);
  if (m.nome == null) return { alimentos: [], medidas: [], erros: ["Não encontrei a coluna com o nome do alimento (cabeçalho \"nome\" ou \"alimento\")."] };
  const porNome = new Map(base.map(a => [semAc(a.n), a]));
  const alimentos = new Map(), medidas = new Map(), erros = [];
  linhas.slice(1).forEach((l, i) => {
    const nome = l[m.nome]; if (!nome) return;
    const kcal = m.kcal != null ? nv(l[m.kcal]) : null, med = m.medida != null ? l[m.medida] : "", gr = m.gramas != null ? nv(l[m.gramas]) : null;
    if (kcal != null) {
      const k = semAc(nome);
      const flags = {}, vals = {};
      for (const c of ["cho", "ptn", "lip", "fib", "kj", "sat", "trans", "col", "na"]) { if (m[c] == null) { vals[c] = null; continue; } const lv = lerValor(l[m[c]]); vals[c] = lv.n; if (lv.flag && String(l[m[c]] ?? "").trim()) flags[c] = lv.flag; }
      const cat = m.categoria != null ? Object.keys(CATEGORIAS).find(c => semAc(CATEGORIAS[c]).includes(semAc(l[m.categoria])) || c === semAc(l[m.categoria])) : null;
      const a = alimentos.get(k) || { titulo: nome.slice(0, 120), conteudo: { grupo: grupoDe(m.grupo != null ? l[m.grupo] : ""), categoria: cat || "natural", base: (m.base != null && nv(l[m.base])) || 100, kcal, ...vals, flags, medidas: [], fonte: (m.fonte != null && l[m.fonte]) || "" } };
      if (med && gr) a.conteudo.medidas.push([med.slice(0, 60), gr]);
      alimentos.set(k, a);
    } else if (med && gr) {
      const al = porNome.get(semAc(nome));
      if (!al) { erros.push(`Linha ${i + 2}: "${nome}" não tem kcal e não existe nas tabelas. Informe a composição ou use o nome igual ao da TACO.`); return; }
      const mm = medidas.get(al.id) || { titulo: al.n, conteudo: { aid: al.id, medidas: [] } }; mm.conteudo.medidas.push([med.slice(0, 60), gr]); medidas.set(al.id, mm);
    } else erros.push(`Linha ${i + 2}: "${nome}" sem kcal e sem medida com gramas.`);
  });
  return { alimentos: [...alimentos.values()], medidas: [...medidas.values()], erros };
}
// equivalentes: colunas grupo; alimento; medida; gramas (e opcionalmente kcal/carboidratos/proteinas/lipidios do grupo)
export function interpretarEquivalentes(linhas, base) {
  if (linhas.length < 2) return { erros: ["Planilha vazia."] };
  const m = mapaCab(linhas[0]);
  if (m.grupo == null || m.nome == null) return { erros: ["Preciso das colunas \"grupo\" e \"alimento\" (e de preferência \"medida\" e \"gramas\")."] };
  const porNome = new Map(base.map(a => [semAc(a.n), a]));
  const grupos = {}, lista = [], soma = {}, erros = [];
  linhas.slice(1).forEach((l, i) => {
    const gNome = l[m.grupo], n = l[m.nome]; if (!gNome || !n) return;
    const g = C.EQUIV[semAc(gNome)] ? semAc(gNome) : (Object.entries(C.EQUIV).find(([, [nome]]) => semAc(nome) === semAc(gNome))?.[0] || slug(gNome));
    const gr = m.gramas != null ? nv(l[m.gramas]) : null;
    grupos[g] ||= { nome: gNome.slice(0, 60), kcal: null, cho: null, ptn: null, lip: null };
    for (const k of ["kcal", "cho", "ptn", "lip"]) if (m[k] != null && nv(l[m[k]]) != null && grupos[g][k] == null) grupos[g][k] = nv(l[m[k]]);
    lista.push({ g, n: n.slice(0, 120), med: m.medida != null ? (l[m.medida] || "").slice(0, 60) : "", gr, ...(m.ref != null && /^(s|sim|x|1|ref)/i.test(l[m.ref] || "") ? { ref: true } : {}) });
    const al = porNome.get(semAc(n));
    if (al && gr) { const s = soma[g] ||= { n: 0, kcal: 0, cho: 0, ptn: 0, lip: 0 }; s.n++; for (const k of ["kcal", "cho", "ptn", "lip"]) s[k] += al[k] * gr / 100; }
    else if (!gr) erros.push(`Linha ${i + 2}: "${n}" sem gramas.`);
  });
  // grupo sem valores na planilha: média dos alimentos da lista encontrados nas tabelas (o profissional confere e ajusta)
  for (const [g, G] of Object.entries(grupos)) {
    const s = soma[g];
    for (const k of ["kcal", "cho", "ptn", "lip"]) if (G[k] == null) { G[k] = s?.n ? C.arred(s[k] / s.n, 1) : null; G.calculado = true; }
    if (G.kcal == null) erros.push(`Grupo "${G.nome}": sem kcal na planilha e nenhum alimento da lista encontrado nas tabelas. Preencha os valores do grupo depois de importar.`);
  }
  return { grupos, lista, erros };
}
const baixar = (nome, texto) => { const a = h("a", { href: URL.createObjectURL(new Blob(["﻿" + texto], { type: "text/csv;charset=utf-8" })), download: nome }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
const MODELO_ALIM = "nome;grupo;categoria;valores por;kcal;carboidratos;proteinas;lipidios;saturadas;trans;colesterol;fibras;sodio;medida;gramas;fonte\nPão caseiro da padaria X;cereais;industrializado;100;280;52;8;4;1,2;0;NA;2;450;fatia;30;rótulo\nPão caseiro da padaria X;cereais;industrializado;100;280;52;8;4;1,2;0;NA;2;450;unidade;50;rótulo\nArroz, tipo 1, cozido;;;;;;;;;;;;;colher de servir cheia;45;medida da clínica\n";
const MODELO_EQ = "grupo;alimento;medida;gramas;referencia;kcal;carboidratos;proteinas;lipidios\nCereais;Arroz, tipo 1, cozido;2,5 colheres de servir;115;sim;;;;\nCereais;Pão, trigo, francês;1 unidade;50;;;;;\nFrutas;Banana, prata, crua;1 unidade média;70;sim;;;;\n";

// ---------------------------------------------------------------- TELA (#alimentos)
const FT = { q: "", fonte: "", g: "", cat: "" };
export async function telaTabelas(el, args = []) {
  const aba = ["composicao", "equivalentes", "importar"].includes(args[0]) ? args[0] : "composicao";
  const bib = await bibliotecaTab(true).catch(() => []);
  const base = await baseAlimentos(bib);
  const area = h("div");
  const nav = h("div", { class: "seg mb", role: "group", "aria-label": "Tabelas" }, [["composicao", "Composição e medidas caseiras"], ["equivalentes", "Equivalentes"], ["importar", "Importar planilha"]]
    .map(([k, r]) => h("button", { type: "button", "aria-pressed": String(aba === k), onclick: () => { location.hash = "#alimentos/" + k; } }, r)));
  el.replaceChildren(cabecalho("Tabelas de alimentos", `${base.length} alimentos: TACO completa (${base.filter(a => a.fonte === "TACO").length}), banco Corpus e os seus. Usadas no plano alimentar, no recordatório e nos equivalentes.`,
    h("button", { class: "bt bt-pri", onclick: () => formAlimento(null, () => telaTabelas(el, args)) }, ic("mais"), "Novo alimento")), nav, area);
  if (aba === "composicao") return composicao(area, base, () => telaTabelas(el, args));
  if (aba === "equivalentes") return telaEq(area, bib, base, () => telaTabelas(el, args));
  return telaImportar(area, base, () => telaTabelas(el, args));
}

function composicao(area, base, recarregar) {
  const busca = h("input", { type: "search", placeholder: "Buscar alimento (ex.: arroz cozido)", valor: FT.q, "aria-label": "Buscar alimento" });
  const fontes = h("div", { class: "chips", role: "group", "aria-label": "Fonte" }, [["", "Todas as fontes"], ["TACO", "TACO"], ["Corpus", "Banco Corpus"], ["proprio", "Meus e importados"]]
    .map(([k, r]) => h("button", { type: "button", class: "chip", "aria-pressed": String(FT.fonte === k), onclick: e => { FT.fonte = k; fontes.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); pinta(); } }, r)));
  const grupoSel = h("select", { "aria-label": "Grupo" }, h("option", { value: "" }, "Todos os grupos"), Object.entries(GRUPOS).map(([k, r]) => h("option", { value: k, selected: FT.g === k }, r)));
  grupoSel.addEventListener("change", () => { FT.g = grupoSel.value; pinta(); });
  const catSel = h("select", { "aria-label": "Categoria" }, h("option", { value: "" }, "Todas as categorias"), Object.entries(CATEGORIAS).map(([k, r]) => h("option", { value: k, selected: FT.cat === k }, r)));
  catSel.addEventListener("change", () => { FT.cat = catSel.value; pinta(); });
  const lista = h("div");
  const pinta = () => {
    const t = semAc(FT.q).trim().split(/\s+/).filter(Boolean);
    const l = base.filter(a => (!FT.fonte || (FT.fonte === "proprio" ? a.proprio : a.fonte === FT.fonte)) && (!FT.g || a.g === FT.g) && (!FT.cat || a.cat === FT.cat) && t.every(p => semAc(a.n).includes(p)));
    lista.replaceChildren(l.length ? [h("div", { class: "tab-wrap" }, h("table", { class: "tabela al-tab" },
      h("thead", {}, h("tr", {}, ["Alimento (100 g)", "kcal", "Carb.", "Prot.", "Gord.", "Fibra", "Medidas caseiras"].map(x => h("th", {}, x)))),
      h("tbody", {}, l.slice(0, 150).map(a => h("tr", { class: "click", tabindex: "0", onclick: () => detalhe(a, recarregar), onkeydown: e => { if (e.key === "Enter") detalhe(a, recarregar); } },
        h("td", {}, h("b", {}, a.n), h("small", { class: "al-g" }, `${a.fonte}${a.taco ? " nº " + a.taco : ""} · ${CATEGORIAS[a.cat] || "Alimento natural"} · ${GRUPOS[a.g] || "Outros"}`)),
        ...["kcal", "cho", "ptn", "lip", "fib"].map(k => h("td", { class: "num" }, mostraValor(a, k))),
        h("td", {}, a.medidas.length ? a.medidas.slice(0, 3).map(m => `${m[0]} (${numBR(m[1])} g)`).join(" · ") + (a.medidas.length > 3 ? ` +${a.medidas.length - 3}` : "") : h("span", { class: "rot" }, "Toque para cadastrar"))))))),
      l.length > 150 ? h("p", { class: "rot" }, `Mostrando 150 de ${l.length}. Refine a busca.`) : null]
      : vazio("lupa", "Nenhum alimento encontrado", "Tente outra palavra, ou cadastre o alimento com os valores do rótulo."));
  };
  let tb; busca.addEventListener("input", () => { clearTimeout(tb); tb = setTimeout(() => { FT.q = busca.value; pinta(); }, 180); });
  area.replaceChildren(h("section", { class: "card" }, fontes, h("div", { class: "filtros" }, h("label", { class: "busca" }, ic("lupa"), busca), catSel, grupoSel), lista,
    h("p", { class: "rot mt" }, "Fontes: TACO 4ª edição (NEPA/UNICAMP, 2011), valores por 100 g da parte comestível; banco Corpus com médias de tabelas de referência; e os alimentos que você cadastrou ou importou. \"–\" = dado indisponível na fonte (fica fora das somas e o total avisa); Tr = traço e NS = não significativo (contam como zero). A categoria dos itens da TACO é automática, pela categoria da própria tabela. Industrializados variam: confira o rótulo.")));
  pinta();
}

const MICRO_ROT = { ca: ["Cálcio", "mg"], fe: ["Ferro", "mg"], mg: ["Magnésio", "mg"], p: ["Fósforo", "mg"], zn: ["Zinco", "mg"], na: ["Sódio", "mg"], k: ["Potássio", "mg"], cu: ["Cobre", "mg"], mn: ["Manganês", "mg"],
  vita: ["Vitamina A (RAE)", "µg"], ret: ["Retinol", "µg"], b1: ["Tiamina", "mg"], b2: ["Riboflavina", "mg"], b6: ["Piridoxina", "mg"], b3: ["Niacina", "mg"], vitc: ["Vitamina C", "mg"], col: ["Colesterol", "mg"] };
function detalhe(a, recarregar) {
  const lista = h("ul", { class: "lista al-med" });
  const meus = a.medidas.filter(m => m[2]);
  const pintaLista = () => lista.replaceChildren(...(a.medidas.length ? a.medidas.map(m => h("li", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, m[0]), h("span", { class: "meta" }, `${numBR(m[1])} g · ${Math.round(a.kcal * m[1] / 100)} kcal`)),
    m[2] ? h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover medida " + m[0], onclick: async () => { await removerMedida(m[2], m[0]); limparCache(); mm.fechar(); recarregar(); } }, ic("x")) : null))
    : [h("li", { class: "rot" }, "Nenhuma medida caseira cadastrada.")]));
  pintaLista();
  const texto = h("input", { maxlength: 60, placeholder: "Ex.: colher de sopa cheia", "aria-label": "Medida caseira" });
  const gramas = h("input", { type: "text", inputmode: "decimal", placeholder: "g", "aria-label": "Gramas da medida", class: "al-g-in" });
  const aviso = h("div");
  const add = h("form", { class: "al-add" }, aviso, h("div", { class: "filtros" }, texto, gramas, h("button", { class: "bt bt-sec bt-sm", type: "submit" }, ic("mais"), "Adicionar medida")));
  add.addEventListener("submit", async e => {
    e.preventDefault(); const g = nv(gramas.value);
    if (!texto.value.trim() || !g) return msg(aviso, "Informe a medida e quantos gramas ela tem.");
    try {
      if (a.proprio) { const it = (await bibliotecaTab()).find(i => i.id === a.bibId); const c = { ...it.conteudo }; c.medidas = [...(Array.isArray(c.medidas) ? c.medidas : c.medida ? [[c.medida, nv(c.medidaG) || 100]] : []), [texto.value.trim(), g]]; await api(`/prof/nutri/item/${a.bibId}`, { metodo: "PUT", dados: { titulo: it.titulo, conteudo: c } }); }
      else await api("/prof/biblioteca", { metodo: "POST", dados: { tipo: "medida", titulo: a.n.slice(0, 120), conteudo: { aid: a.id, medidas: [[texto.value.trim(), g]] } } });
      limparCache(); toast("Medida salva."); mm.fechar(); recarregar();
    } catch (err) { msg(aviso, err.message); }
  });
  const micros = a.mi ? Object.entries(MICRO_ROT).map(([k, [r, u]]) => [r, a.mi[k] != null ? `${numBR(a.mi[k])} ${u}` : "–"]) : [];
  const mm = modal(a.n, `${a.fonte}${a.taco ? " · TACO nº " + a.taco : ""} · ${CATEGORIAS[a.cat] || "Alimento natural"} · valores por 100 g${a.baseOrig && a.baseOrig !== 100 ? ` (cadastrado por ${numBR(a.baseOrig)} g)` : ""}`, h("div", {},
    h("div", { class: "tot-grade al-kpis" }, [["Energia", `${mostraValor(a, "kcal")} kcal`], ["Energia (kJ)", a.kj != null ? `${numBR(a.kj)} kJ` : `${numBR(Math.round((a.kcal || 0) * 4.184))} kJ (calculado)`], ["Carboidratos", `${mostraValor(a, "cho")} g`], ["Proteínas", `${mostraValor(a, "ptn")} g`], ["Lipídios totais", `${mostraValor(a, "lip")} g`],
      ["Saturadas", `${mostraValor(a, "sat")} g`], ["Trans", `${mostraValor(a, "trans")} g`], ["Colesterol", `${mostraValor(a, "col")} mg`], ["Fibra", `${mostraValor(a, "fib")} g`], ["Sódio", `${mostraValor(a, "na")} mg`]]
      .map(([r, v]) => h("div", { class: "tot" }, h("small", {}, r), h("b", {}, v)))),
    micros.length ? h("details", { class: "al-micro" }, h("summary", {}, "Vitaminas e minerais (TACO)"), h("table", { class: "tabela" }, h("tbody", {}, micros.map(([r, v]) => h("tr", {}, h("td", {}, r), h("td", { class: "num" }, v)))))) : null,
    h("h4", { class: "mt" }, "Medidas caseiras"), lista, add,
    h("p", { class: "rot" }, a.proprio ? "Este alimento é seu: as medidas ficam no cadastro dele." : "As medidas que você cadastrar valem só para você, em todos os planos."),
    a.proprio ? h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: async () => { mm.fechar(); const it = (await bibliotecaTab()).find(i => i.id === a.bibId); formAlimento(it, recarregar); } }, ic("editar"), "Editar alimento")) : null), { largo: true });
  void meus;
}
async function removerMedida(itemId, texto) {
  const it = (await bibliotecaTab()).find(i => i.id === itemId); if (!it) return;
  const resto = (it.conteudo.medidas || []).filter(m => m[0] !== texto);
  if (resto.length) await api(`/prof/nutri/item/${itemId}`, { metodo: "PUT", dados: { titulo: it.titulo, conteudo: { ...it.conteudo, medidas: resto } } });
  else await api(`/prof/nutri/item/${itemId}/remover`, { metodo: "POST", dados: {} });
  toast("Medida removida.");
}
export function formAlimento(item, depois) {
  const c = item?.conteudo || {};
  const aviso = h("div");
  const fl = c.flags || {};
  const numI = (k, v) => h("input", { name: k, type: "text", inputmode: "decimal", valor: fl[k] || (v == null ? "" : String(v).replace(".", ",")), placeholder: k === "kcal" ? "" : "número, Tr, NS ou NA" });
  const meds = Array.isArray(c.medidas) ? c.medidas : c.medida ? [[c.medida, c.medidaG]] : [];
  const medTxt = h("textarea", { name: "medidas", rows: 3, maxlength: 2000, placeholder: "Uma por linha: medida; gramas\nEx.: fatia; 30\nunidade; 50" }, meds.map(m => `${m[0]}; ${numBR(m[1])}`).join("\n"));
  const f = h("form", {}, aviso, campo("Nome do alimento", h("input", { name: "titulo", required: true, maxlength: 120, valor: item?.titulo || "" })),
    h("div", { class: "g3" }, campo("Grupo de equivalência", h("select", { name: "grupo" }, Object.entries(GRUPOS).map(([k, r]) => h("option", { value: k, selected: (c.grupo || "outros") === k }, r)))),
      campo("Categoria", h("select", { name: "categoria" }, Object.entries(CATEGORIAS).map(([k, r]) => h("option", { value: k, selected: (c.categoria || "natural") === k }, r)))),
      campo("Fonte dos valores", h("input", { name: "fonte", maxlength: 80, valor: c.fonte || "", placeholder: "Ex.: rótulo, tabela X" }))),
    h("div", { class: "g2" }, campo("Valores por (g ou mL)", numI("base", c.base ?? 100)), h("p", { class: "rot" }, "Use 100 para tabelas por 100 g, ou o peso da porção do rótulo. Tr = traço, NS = não significativo, NA = não disponível.")),
    h("div", { class: "g3" }, [["kcal", "Energia (kcal)"], ["cho", "Carboidratos (g)"], ["ptn", "Proteínas (g)"], ["lip", "Lipídios totais (g)"], ["fib", "Fibras (g)"], ...EXTRAS].map(([k, r]) => campo(r, numI(k, c[k])))),
    campo("Medidas caseiras", medTxt),
    h("div", { class: "modal-acoes" }, item ? h("button", { type: "button", class: "bt bt-perigo", onclick: async () => { if (!await confirmar("Remover alimento?", "Planos já salvos continuam com os valores usados.", "Remover", true)) return; await api(`/prof/nutri/item/${item.id}/remover`, { metodo: "POST", dados: {} }); limparCache(); m.fechar(); toast("Alimento removido."); depois(); } }, "Remover") : null,
      h("button", { class: "bt bt-pri", type: "submit" }, "Salvar alimento")));
  const m = modal(item ? "Editar alimento" : "Novo alimento", "Fica disponível só para você, no plano alimentar e no recordatório.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f));
    const medidas = String(d.medidas || "").split("\n").map(l => l.split(/[;\t]/)).map(([t, g]) => [String(t || "").trim().slice(0, 60), nv(String(g || "").trim())]).filter(([t, g]) => t && g);
    const flags = {}, vals = {};
    for (const k of ["kcal", "cho", "ptn", "lip", "fib", ...EXTRAS.map(([x]) => x)]) { const t = String(d[k] ?? "").trim(); if (!t) { vals[k] = null; continue; } const { n, flag } = lerValor(t); vals[k] = n; if (flag) flags[k] = flag; }
    const conteudo = { ...c, grupo: d.grupo, categoria: d.categoria, fonte: d.fonte, base: nv(d.base) || 100, ...vals, flags, medidas, medida: medidas[0]?.[0] || "", medidaG: medidas[0]?.[1] || null };
    if (conteudo.kcal == null) return msg(aviso, "Informe a energia (kcal) com um número.");
    try { await enviando(f.querySelector("[type=submit]"), () => item ? api(`/prof/nutri/item/${item.id}`, { metodo: "PUT", dados: { titulo: d.titulo, conteudo } }) : api("/prof/biblioteca", { metodo: "POST", dados: { tipo: "alimento", titulo: d.titulo, conteudo } }));
      limparCache(); m.fechar(); toast("Alimento salvo."); depois(); } catch (err) { msg(aviso, err.message); }
  });
}

function telaEq(area, bib, base, recarregar) {
  const tab = tabelaEquivalentes(bib);
  const ed = structuredClone({ grupos: tab.grupos, lista: tab.lista });
  const aviso = h("div");
  const gruposEl = h("div", { class: "tab-wrap" });
  const listaEl = h("div", { class: "eq-listas" });
  const pintaGrupos = () => gruposEl.replaceChildren(h("table", { class: "tabela" }, h("thead", {}, h("tr", {}, ["Grupo (1 porção)", "kcal", "Carb. (g)", "Prot. (g)", "Lip. (g)"].map(x => h("th", {}, x)))),
    h("tbody", {}, Object.entries(ed.grupos).map(([g, G]) => h("tr", {}, h("td", {}, h("b", {}, G.nome), G.calculado ? h("small", { class: "al-g" }, "valores calculados pela lista: confira") : null),
      ...["kcal", "cho", "ptn", "lip"].map(k => { const i = h("input", { type: "text", inputmode: "decimal", class: "eqg-in", valor: G[k] == null ? "" : String(G[k]).replace(".", ","), "aria-label": `${G.nome} ${k}` }); i.addEventListener("input", () => { G[k] = nv(i.value); delete G.calculado; }); return h("td", {}, i); }))))));
  const pintaLista = () => listaEl.replaceChildren(...Object.entries(ed.grupos).map(([g, G]) => h("details", { class: "card eq-g" }, h("summary", {}, h("b", {}, G.nome), ` · ${ed.lista.filter(x => x.g === g).length} alimentos`),
    h("ul", { class: "nv-itens" }, ed.lista.filter(x => x.g === g).map(x => h("li", {}, h("span", {}, x.n), h("em", {}, [x.med, x.gr ? `${numBR(x.gr)} g` : ""].filter(Boolean).join(" · "))))))));
  pintaGrupos(); pintaLista();
  const salvar = h("button", { type: "button", class: "bt bt-pri" }, ic("ok"), tab.origem === "propria" ? "Salvar alterações" : "Salvar como minha tabela");
  salvar.addEventListener("click", async () => {
    try { await enviando(salvar, () => tab.origem === "propria" ? api(`/prof/nutri/item/${tab.id}`, { metodo: "PUT", dados: { titulo: tab.titulo, conteudo: { fonte: tab.fonte, grupos: ed.grupos, lista: ed.lista } } })
      : api("/prof/biblioteca", { metodo: "POST", dados: { tipo: "equivalentes", titulo: "Minha tabela de equivalentes", conteudo: { fonte: "Ajustada pelo profissional a partir da tabela do sistema", grupos: ed.grupos, lista: ed.lista } } }));
      limparCache(); toast("Tabela de equivalentes salva."); recarregar(); } catch (e) { msg(aviso, e.message); }
  });
  const restaurar = tab.origem === "propria" ? h("button", { type: "button", class: "bt bt-ghost", onclick: async () => {
    if (!await confirmar("Voltar à tabela padrão?", "Sua tabela de equivalentes sai da biblioteca. Planos já salvos guardam a cópia que usaram.", "Voltar ao padrão", true)) return;
    await api(`/prof/nutri/item/${tab.id}/remover`, { metodo: "POST", dados: {} }); limparCache(); toast("Tabela padrão restaurada."); recarregar(); } }, "Voltar à tabela padrão") : null;
  area.replaceChildren(h("section", { class: "card" }, aviso,
    h("p", { class: tab.origem === "propria" ? "msg msg-ok" : "msg msg-info" }, ic("info"), h("span", {}, tab.origem === "propria"
      ? `Em uso: ${tab.titulo}${tab.fonte ? " (" + tab.fonte + ")" : ""}. É a tabela que aparece no plano por equivalentes e na lista de substituição do paciente.`
      : "Em uso: tabela padrão do sistema. As gramas de cada alimento foram calculadas para dar a energia de referência da porção do grupo, a partir do banco de alimentos. Se você usa outra tabela (por exemplo a do livro que você segue), importe em \"Importar planilha\" ou ajuste os valores aqui.")),
    h("h4", { class: "mb" }, "Valor de 1 porção por grupo"), gruposEl,
    h("h4", { class: "mt mb" }, "Listas de substituição"), listaEl,
    h("div", { class: "modal-acoes" }, restaurar, h("a", { class: "bt bt-lin", href: "#alimentos/importar" }, ic("subir"), "Importar planilha"), salvar)));
}

function telaImportar(area, base, recarregar) {
  const tipo = h("select", { "aria-label": "O que importar" }, h("option", { value: "alimentos" }, "Alimentos e medidas caseiras"), h("option", { value: "equivalentes" }, "Tabela de equivalentes (listas de substituição)"));
  const arquivo = h("input", { type: "file", accept: ".csv,.txt,text/csv,text/plain", "aria-label": "Arquivo CSV" });
  const colar = h("textarea", { rows: 6, placeholder: "Ou cole aqui as linhas copiadas da planilha (Excel ou Google Planilhas), com o cabeçalho." });
  const previa = h("div"); const aviso = h("div");
  const fonte = h("input", { maxlength: 80, placeholder: "Ex.: Tabela do livro X, 2ª ed. (uso próprio)", "aria-label": "Fonte da tabela" });
  let pronto = null;
  const analisar = async () => {
    aviso.replaceChildren(); pronto = null;
    const texto = arquivo.files[0] ? await arquivo.files[0].text() : colar.value;
    if (!texto.trim()) return previa.replaceChildren();
    const linhas = lerCSV(texto);
    if (tipo.value === "alimentos") {
      const r = interpretarAlimentos(linhas, base);
      pronto = { tipo: "alimentos", ...r };
      previa.replaceChildren(h("div", { class: "tot-grade mb" }, [["Alimentos novos", r.alimentos.length], ["Alimentos com medidas novas", r.medidas.length], ["Linhas com problema", r.erros.length]].map(([t, v]) => h("div", { class: "tot" }, h("small", {}, t), h("b", {}, String(v))))),
        r.alimentos.length ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela" }, h("thead", {}, h("tr", {}, ["Alimento", "Grupo", "kcal", "C", "P", "L", "Medidas"].map(x => h("th", {}, x)))),
          h("tbody", {}, r.alimentos.slice(0, 30).map(a => h("tr", {}, h("td", {}, a.titulo), h("td", {}, GRUPOS[a.conteudo.grupo]), ...["kcal", "cho", "ptn", "lip"].map(k => h("td", { class: "num" }, numBR(a.conteudo[k]))), h("td", {}, a.conteudo.medidas.map(m => `${m[0]} ${numBR(m[1])} g`).join(" · "))))))) : null,
        r.medidas.length ? h("p", { class: "rot" }, "Medidas para alimentos das tabelas: " + r.medidas.slice(0, 8).map(m => `${m.titulo} (${m.conteudo.medidas.length})`).join(", ") + (r.medidas.length > 8 ? "…" : "")) : null,
        r.erros.length ? h("details", { class: "msg msg-aviso" }, h("summary", {}, `${r.erros.length} linha(s) não serão importadas`), h("ul", {}, r.erros.slice(0, 40).map(e => h("li", {}, e)))) : null);
    } else {
      const r = interpretarEquivalentes(linhas, base);
      if (!r.grupos) { previa.replaceChildren(); return msg(aviso, r.erros[0]); }
      pronto = { tipo: "equivalentes", ...r };
      previa.replaceChildren(h("div", { class: "tab-wrap" }, h("table", { class: "tabela" }, h("thead", {}, h("tr", {}, ["Grupo", "Alimentos", "kcal/porção", "C", "P", "L"].map(x => h("th", {}, x)))),
        h("tbody", {}, Object.entries(r.grupos).map(([g, G]) => h("tr", {}, h("td", {}, G.nome, G.calculado ? h("small", { class: "al-g" }, "calculado pela lista") : null), h("td", { class: "num" }, String(r.lista.filter(x => x.g === g).length)), ...["kcal", "cho", "ptn", "lip"].map(k => h("td", { class: "num" }, G[k] == null ? "–" : numBR(G[k])))))))),
        r.erros.length ? h("details", { class: "msg msg-aviso" }, h("summary", {}, `${r.erros.length} aviso(s)`), h("ul", {}, r.erros.slice(0, 40).map(e => h("li", {}, e)))) : null);
    }
  };
  arquivo.addEventListener("change", analisar); colar.addEventListener("input", () => { clearTimeout(colar._t); colar._t = setTimeout(analisar, 300); }); tipo.addEventListener("change", analisar);
  const importar = h("button", { type: "button", class: "bt bt-pri" }, ic("subir"), "Importar");
  importar.addEventListener("click", async () => {
    if (!pronto) return msg(aviso, "Escolha o arquivo ou cole as linhas primeiro.");
    const f = fonte.value.trim();
    try {
      if (pronto.tipo === "alimentos") {
        const itens = [...pronto.alimentos.map(a => ({ tipo: "alimento", titulo: a.titulo, conteudo: { ...a.conteudo, fonte: a.conteudo.fonte || f || "Planilha importada", medida: a.conteudo.medidas[0]?.[0] || "", medidaG: a.conteudo.medidas[0]?.[1] || null } })),
          ...pronto.medidas.map(m => ({ tipo: "medida", titulo: m.titulo.slice(0, 120), conteudo: { ...m.conteudo, fonte: f } }))];
        if (!itens.length) return msg(aviso, "Nada para importar.");
        let feitos = 0;
        // o servidor aceita até ~60 KB por chamada: manda em pacotes menores
        const pacotes = [[]]; let tam = 0;
        for (const it of itens) { const t = JSON.stringify(it).length; if (tam + t > 50000 || pacotes.at(-1).length >= 400) { pacotes.push([]); tam = 0; } pacotes.at(-1).push(it); tam += t; }
        await enviando(importar, async () => { for (const p of pacotes) { const r = await api("/prof/biblioteca/lote", { metodo: "POST", dados: { itens: p } }); feitos += r.criados; } });
        toast(`${feitos} registro(s) importado(s).`);
      } else {
        if (Object.values(pronto.grupos).some(G => G.kcal == null)) return msg(aviso, "Há grupo sem kcal. Inclua as colunas kcal/carboidratos/proteinas/lipidios ou alimentos com nome igual ao da TACO.");
        await enviando(importar, () => api("/prof/biblioteca", { metodo: "POST", dados: { tipo: "equivalentes", titulo: "Tabela de equivalentes importada", conteudo: { fonte: f || "Planilha importada", grupos: pronto.grupos, lista: pronto.lista } } }));
        toast("Tabela de equivalentes importada e em uso.");
      }
      limparCache(); recarregar();
    } catch (e) { msg(aviso, e.message); }
  });
  area.replaceChildren(h("section", { class: "card" },
    h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Traga a tabela que você já usa (por exemplo, de equivalentes, medidas caseiras e composição de um livro que você possui). No Excel ou Google Planilhas, use Arquivo › Salvar como/Baixar › CSV. Os dados ficam só na sua biblioteca, no servidor da clínica, e não são publicados. Importe apenas tabelas que você tem direito de usar.")),
    h("div", { class: "g2" }, campo("O que importar", tipo), campo("Fonte da tabela (aparece no plano)", fonte)),
    h("div", { class: "filtros" }, h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => baixar("modelo-alimentos-medidas.csv", MODELO_ALIM) }, ic("baixar"), "Modelo: alimentos e medidas"),
      h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => baixar("modelo-equivalentes.csv", MODELO_EQ) }, ic("baixar"), "Modelo: equivalentes")),
    campo("Arquivo CSV", arquivo), campo("Colar da planilha", colar), aviso, previa,
    h("p", { class: "rot" }, "Alimentos: colunas nome, grupo, kcal, carboidratos, proteinas, lipidios, fibras, medida, gramas (valores por 100 g). Uma linha por medida caseira. Linha só com nome + medida + gramas acrescenta a medida a um alimento que já existe (nome igual ao da TACO ou do banco). Equivalentes: grupo, alimento, medida, gramas e, se quiser, kcal/carboidratos/proteinas/lipidios de 1 porção do grupo."),
    h("div", { class: "modal-acoes" }, importar)));
}

// busca de alimento com teclado (setas, Enter, Esc); usada no plano do profissional e no diário do paciente
export function buscaAlimento(base, escolher, { placeholder = "Adicionar alimento: digite para buscar", nada = "Nenhum alimento encontrado. Cadastre em Tabelas de alimentos." } = {}) {
  const inp = h("input", { type: "search", placeholder, "aria-label": "Buscar alimento", autocomplete: "off" });
  const ul = h("ul", { class: "sugest", role: "listbox", hidden: true });
  let ativo = -1, achados = [];
  const pinta = () => {
    const t = semAc(inp.value).trim();
    const pal = t.split(/\s+/).filter(Boolean);
    achados = t.length < 2 ? [] : base.filter(a => { const n = semAc(a.n); return pal.every(p => n.includes(p)); }).sort((a, b) => (semAc(a.n).indexOf(pal[0]) - semAc(b.n).indexOf(pal[0])) || ((a.medidas?.length ? 0 : 1) - (b.medidas?.length ? 0 : 1)) || a.n.length - b.n.length).slice(0, 12);
    ul.replaceChildren(...achados.map((a, i) => h("li", { role: "option", "aria-selected": String(i === ativo), onmousedown: e => { e.preventDefault(); pegar(a); } },
      h("b", {}, a.n), h("small", {}, `${a.kcal} kcal · C ${numBR(a.cho)} · P ${numBR(a.ptn)} · G ${numBR(a.lip)} por 100 g · ${a.fonte || "Corpus"}${a.medidas?.length ? ` · ${a.medidas.length} medida${a.medidas.length > 1 ? "s" : ""}` : ""}`))));
    if (t.length >= 2 && !achados.length) ul.replaceChildren(h("li", { class: "nada" }, nada));
    ul.hidden = t.length < 2;
  };
  const pegar = a => { escolher(a); inp.value = ""; ul.hidden = true; ativo = -1; };
  inp.addEventListener("input", () => { ativo = -1; pinta(); });
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { ativo = Math.min(achados.length - 1, ativo + 1); pinta(); e.preventDefault(); }
    if (e.key === "ArrowUp") { ativo = Math.max(0, ativo - 1); pinta(); e.preventDefault(); }
    if (e.key === "Enter") { e.preventDefault(); if (achados[ativo >= 0 ? ativo : 0]) pegar(achados[ativo >= 0 ? ativo : 0]); }
    if (e.key === "Escape") ul.hidden = true;
  });
  inp.addEventListener("blur", () => setTimeout(() => { ul.hidden = true; }, 150));
  return h("div", { class: "busca-al" }, h("label", { class: "busca" }, ic("lupa"), inp), ul);
}
