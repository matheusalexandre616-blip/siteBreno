// CORPUS CONNECT · Resumo do diário alimentar: o dia (energia, macros, água e passos contra as metas
// do plano) e a semana (constância). Usado na área do paciente e na ficha do profissional.
// Só mostra números do que foi registrado. Não dá conselho nem interpreta: quem orienta é o profissional.
import { h, ic, numBR, dataBR, hoje, somaDias } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";

const MACROS = [["kcal", "Energia", "kcal"], ["cho", "Carboidratos", "g"], ["ptn", "Proteínas", "g"], ["lip", "Gorduras", "g"]];
const f0 = v => numBR(Math.round(v || 0));
// a CSP do portal bloqueia o atributo style: o tamanho vai pela propriedade (CSSOM), que é permitida
const estilo = (el, props) => { Object.assign(el.style, props); return el; };

// metas do dia vindas do plano liberado: meta do plano (ou o total calculado dele), água e passos
export function metasDoPlano(c) {
  if (!c) return {};
  const m = c.meta || {}, out = {};
  for (const [k] of MACROS) { const v = C.n(m[k]); if (v) out[k] = v; }
  if (!out.kcal && c.modo === "calculado") {
    const t = C.somar((c.refeicoes || []).flatMap(r => (r.itens || []).map(i => C.nutrientesItem(i.b, i.g))));
    for (const [k] of MACROS) if (t[k]) out[k] = C.arred(t[k], 0);
  }
  const agua = C.n(c.metasDia?.agua), passos = C.n(c.metasDia?.passos);
  if (agua) out.agua = agua; if (passos) out.passos = passos;
  return out;
}

// soma de um dia: alimentos com valores (registrados pela tabela, pelo plano ou pela foto), água e passos
export function totaisDoDia(diario, dia) {
  const l = diario.filter(x => x.data === dia);
  const t = { kcal: 0, cho: 0, ptn: 0, lip: 0, fib: 0, agua: 0, passos: null, refeicoes: 0, comValores: 0 };
  for (const x of l) {
    t.agua += x.agua || 0;
    if (x.passos != null) t.passos = Math.max(t.passos || 0, x.passos);
    if (x.texto || x.foto || x.itens?.length) t.refeicoes++;
    if (x.itens?.length) { t.comValores++; for (const i of x.itens) for (const k of ["kcal", "cho", "ptn", "lip", "fib"]) t[k] += Number(i[k]) || 0; }
  }
  return t;
}

export function resumoSemana(diario, metas = {}, ate = hoje()) {
  const dias = Array.from({ length: 7 }, (_, k) => somaDias(ate, k - 6));
  const por = dias.map(d => ({ data: d, ...totaisDoDia(diario, d) }));
  const comRef = por.filter(d => d.refeicoes), comVal = por.filter(d => d.comValores), comAgua = por.filter(d => d.agua), comPassos = por.filter(d => d.passos != null);
  const media = (l, k) => l.length ? l.reduce((s, d) => s + d[k], 0) / l.length : null;
  return {
    dias: por, diasComRegistro: comRef.length,
    mediaKcal: media(comVal, "kcal"), mediaAgua: media(comAgua, "agua"), mediaPassos: media(comPassos, "passos"),
    diasMetaAgua: metas.agua ? por.filter(d => d.agua >= metas.agua).length : null,
    diasMetaPassos: metas.passos ? por.filter(d => (d.passos || 0) >= metas.passos).length : null
  };
}

function barra(rot, val, meta, un, fmt = f0) {
  const pct = meta ? Math.min(100, Math.round(val / meta * 100)) : null;
  return h("div", { class: "dm-l" }, h("div", { class: "dm-t" }, h("span", {}, rot), h("b", {}, `${fmt(val)}${meta ? ` / ${fmt(meta)}` : ""}${un ? " " + un : ""}`)),
    meta ? h("span", { class: "dm-barra", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": rot }, estilo(h("i", { class: val > meta * 1.1 && rot !== "Passos" && rot !== "Água" ? "acima" : "" }), { width: pct + "%" })) : null);
}

// painel do dia (paciente: "Hoje"; profissional: o dia escolhido)
export function painelDia(diario, metas = {}, dia = hoje(), { titulo } = {}) {
  const t = totaisDoDia(diario, dia);
  const litros = v => numBR(C.arred(v / 1000, 2));
  return h("section", { class: "card mb dia-metas" }, h("div", { class: "card-t" }, ic("grafico"), h("h3", {}, titulo || (dia === hoje() ? "Seu dia" : dataBR(dia)))),
    t.comValores ? h("div", { class: "dm-grade" }, MACROS.map(([k, r, un]) => barra(r, t[k], metas[k], un))) :
      h("p", { class: "rot" }, "Adicione os alimentos ao registrar uma refeição (pela tabela, pelo plano ou pela foto) para ver energia e macronutrientes aqui."),
    h("div", { class: "dm-grade dm-2" }, barra("Água", t.agua, metas.agua, "L", v => litros(v)), barra("Passos", t.passos || 0, metas.passos, "")),
    metas.kcal ? null : h("p", { class: "rot" }, "As metas aparecem quando o profissional liberar um plano com metas."));
}

// resumo da semana: constância em números, sem julgamento
export function painelSemana(diario, metas = {}, { paciente = true } = {}) {
  const s = resumoSemana(diario, metas);
  const voce = paciente ? "Você registrou" : "Registrou";
  const linhas = [
    `${voce} refeições em ${s.diasComRegistro} de 7 dias.`,
    s.mediaKcal != null ? `Energia média nos dias com alimentos registrados: ${f0(s.mediaKcal)} kcal${metas.kcal ? ` (meta ${f0(metas.kcal)} kcal)` : ""}.` : null,
    s.mediaAgua != null ? `Água: média de ${numBR(C.arred(s.mediaAgua / 1000, 1))} L nos dias registrados${s.diasMetaAgua != null ? `; meta atingida em ${s.diasMetaAgua} dia${s.diasMetaAgua === 1 ? "" : "s"}` : ""}.` : null,
    s.mediaPassos != null ? `Passos: média de ${f0(s.mediaPassos)} por dia registrado${s.diasMetaPassos != null ? `; meta atingida em ${s.diasMetaPassos} dia${s.diasMetaPassos === 1 ? "" : "s"}` : ""}.` : null
  ].filter(Boolean);
  const max = Math.max(metas.kcal || 0, ...s.dias.map(d => d.kcal), 1);
  return h("section", { class: "card mb sem-resumo" }, h("div", { class: "card-t" }, ic("cal"), h("h3", {}, "Últimos 7 dias")),
    h("div", { class: "sem-barras", role: "img", "aria-label": "Energia registrada por dia nos últimos 7 dias" }, s.dias.map(d => h("div", { class: "sem-col" + (d.refeicoes ? "" : " sem-vz") },
      h("span", { class: "sem-v" }, d.kcal ? f0(d.kcal) : d.refeicoes ? "✓" : ""),
      h("div", { class: "sem-area" }, estilo(h("i"), { height: Math.round(d.kcal / max * 100) + "%" }), metas.kcal ? estilo(h("em", { class: "sem-meta" }), { bottom: Math.round(metas.kcal / max * 100) + "%" }) : null),
      h("small", {}, new Date(d.data + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""))))),
    h("ul", { class: "sem-lista" }, linhas.map(l => h("li", {}, l))));
}
