// CORPUS CONNECT · Bioimpedância e composição corporal
// Faixas de referência por sexo e idade, análise segmentada, importação de dados de balanças
// (CSV, JSON ou texto), comparativo entre avaliações (inicial, anterior e atual) e laudo para impressão.
// Os dados ficam no próprio item "avaliacao" (conteudo.medidas e conteudo.segmentos): nada novo no servidor.
// As faixas são apoio à leitura do profissional, nunca diagnóstico.
import { h, ic, dataBR, numBR, grafico, modal, toast } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";

const nv = v => { if (v === "" || v == null) return null; const x = Number(String(v).replace(",", ".")); return Number.isFinite(x) ? x : null; };
const f1 = v => v == null ? "–" : numBR(C.arred(v, 1));

// ------------------------------------------------------------ análise segmentada
export const SEGMENTOS = [["bd", "Braço direito"], ["be", "Braço esquerdo"], ["tr", "Tronco"], ["pd", "Perna direita"], ["pe", "Perna esquerda"]];

// ------------------------------------------------------------ faixas de referência
// % de gordura: Gallagher D. et al., Am J Clin Nutr 2000;72:694-701 (adultos de 20 a 79 anos).
const GALLAGHER = {
  F: [[20, 39, 21, 33, 39], [40, 59, 23, 34, 40], [60, 79, 24, 36, 42]],
  M: [[20, 39, 8, 20, 25], [40, 59, 11, 22, 28], [60, 79, 13, 25, 30]]
};
export const FAIXAS = { abaixo: ["Abaixo", "etq-azul"], ideal: ["Ideal", "etq-verde"], elevado: ["Elevado", "etq-amar"], risco: ["Risco", "etq-alerta"] };
export function classificar(campo, v, sexo, idade) {
  if (v == null) return null;
  if (campo === "gordura") {
    if (!sexo || idade == null) return { faixa: null, ref: "Informe sexo e idade para classificar." };
    if (idade < 20) return { faixa: null, ref: "Sem faixa de adulto para menores de 20 anos." };
    const t = GALLAGHER[sexo].find(([a, b]) => idade >= a && idade <= b) || GALLAGHER[sexo][2];
    const [, , lo, hi, ob] = t;
    return { faixa: v < lo ? "abaixo" : v < hi ? "ideal" : v < ob ? "elevado" : "risco", ref: `Ideal de ${lo}% a ${hi}% (${sexo === "F" ? "mulheres" : "homens"} de ${t[0]} a ${t[1]} anos, Gallagher 2000)${idade > 79 ? ". Acima de 79 anos usa a faixa de 60 a 79" : ""}` };
  }
  if (campo === "imc") {
    if (idade != null && idade >= 60) return { faixa: v < 22 ? "abaixo" : v <= 27 ? "ideal" : "elevado", ref: "Ideal de 22 a 27 kg/m² (idosos, Lipschitz 1994)" };
    return { faixa: v < 18.5 ? "abaixo" : v < 25 ? "ideal" : v < 30 ? "elevado" : "risco", ref: "Ideal de 18,5 a 24,9 kg/m² (OMS)" };
  }
  if (campo === "visceral") return { faixa: v <= 12 ? "ideal" : v <= 14 ? "elevado" : "risco", ref: "Ideal até 12 na escala de 1 a 59 (Tanita). Outros aparelhos podem usar outra escala" };
  if (campo === "agua") {
    if (!sexo) return { faixa: null, ref: "Informe o sexo para classificar." };
    const [lo, hi] = sexo === "F" ? [45, 60] : [50, 65];
    return { faixa: v < lo ? "abaixo" : v <= hi ? "ideal" : "elevado", ref: `Ideal de ${lo}% a ${hi}% (${sexo === "F" ? "mulheres" : "homens"}, referência Tanita)` };
  }
  if (campo === "idade_met" && idade != null) return { faixa: v <= idade ? "ideal" : "elevado", ref: `Idade cronológica: ${idade} anos` };
  return null;
}
export const etqFaixa = cl => cl?.faixa ? h("span", { class: "etq " + FAIXAS[cl.faixa][1] }, FAIXAS[cl.faixa][0]) : null;

// ------------------------------------------------------------ leitura de uma avaliação
export function dadosBio(c) {
  const m = c?.medidas || {}, r = c?.resultados || {};
  const peso = nv(m.peso), aguaPct = nv(m.bio_agua);
  return {
    peso, imc: nv(r.imc) ?? C.imc(peso, nv(m.altura)), gordura: nv(m.bio_gordura) ?? nv(r.gordura),
    massaGorda: nv(r.massaGorda) ?? (peso && nv(m.bio_gordura) != null ? peso * nv(m.bio_gordura) / 100 : null),
    massaMagra: nv(m.bio_massa_magra) ?? nv(r.massaMagra), musculo: nv(m.bio_musculo), ossea: nv(m.bio_ossea),
    aguaL: nv(m.bio_agua_l) ?? (aguaPct != null && peso ? aguaPct * peso / 100 : null), aguaPct: aguaPct ?? (nv(m.bio_agua_l) != null && peso ? nv(m.bio_agua_l) / peso * 100 : null),
    visceral: nv(m.bio_visceral), tmb: nv(m.bio_tmb), idade_met: nv(m.bio_idade_met), proteina: nv(m.bio_proteina),
    seg: Object.fromEntries(SEGMENTOS.map(([k]) => [k, { musculo: nv(c?.segmentos?.[k]?.musculo), gordura: nv(c?.segmentos?.[k]?.gordura) }]))
  };
}
const temBio = c => { const m = c?.medidas || {}; return Object.keys(m).some(k => k.startsWith("bio_") && m[k] != null && m[k] !== "") || Object.values(c?.segmentos || {}).some(s => s && (nv(s.musculo) != null || nv(s.gordura) != null)); };
const temSeg = d => Object.values(d.seg).some(s => s.musculo != null || s.gordura != null);

// ------------------------------------------------------------ resultado no editor (painel lateral)
export function linhasBio(dados) {
  const d = dadosBio(dados), sexo = dados.sexo, idade = nv(dados.idade), out = [];
  const linha = (rot, val, cl) => h("div", { class: "res-l " + (cl?.faixa === "ideal" ? "ok" : cl?.faixa ? "at" : "") }, h("span", {}, rot), h("b", {}, val), cl ? h("small", {}, [cl.faixa ? FAIXAS[cl.faixa][0] : "", cl.ref].filter(Boolean).join(" · ")) : null);
  const gb = nv(dados.medidas?.bio_gordura);
  if (gb != null) { const cl = classificar("gordura", gb, sexo, idade); if (cl?.ref) out.push(h("p", { class: "rot" }, `% de gordura: ${cl.ref}.`)); }
  if (d.aguaPct != null) out.push(linha("Água corporal", `${f1(d.aguaPct)}%${d.aguaL != null ? ` · ${f1(d.aguaL)} L` : ""}`, classificar("agua", d.aguaPct, sexo, idade)));
  if (d.visceral != null) out.push(linha("Gordura visceral", f1(d.visceral), classificar("visceral", d.visceral, sexo, idade)));
  if (d.idade_met != null) out.push(linha("Idade metabólica", `${f1(d.idade_met)} anos`, classificar("idade_met", d.idade_met, sexo, idade)));
  if (temSeg(d)) { const s = simetria(d, true); if (s) out.push(linha("Músculo, direito x esquerdo", s, null)); }
  return out;
}
function simetria(d, curto = false) {
  const dif = (a, b) => a != null && b != null && Math.max(a, b) ? Math.abs(a - b) / Math.max(a, b) * 100 : null;
  const br = dif(d.seg.bd.musculo, d.seg.be.musculo), pr = dif(d.seg.pd.musculo, d.seg.pe.musculo);
  const partes = [br != null ? `braços ${numBR(C.arred(br, 1))}%` : "", pr != null ? `pernas ${numBR(C.arred(pr, 1))}%` : ""].filter(Boolean);
  return !partes.length ? "" : curto ? partes.join(" · ") : `Diferença de massa muscular entre os lados: ${partes.join(" · ")}`;
}

// ------------------------------------------------------------ campos do editor: segmentos e importação
export function campoSegmentos(c, numIn, campo) {
  const s = c?.segmentos || {};
  const aberto = Object.values(s).some(x => x && (x.musculo != null || x.gordura != null));
  return h("details", { class: "bio-seg-ed", open: aberto || null },
    h("summary", {}, h("b", {}, "Análise segmentada"), h("small", { class: "rot" }, " para balanças com 8 eletrodos (mãos e pés)")),
    h("div", { class: "bio-seg-g" }, SEGMENTOS.map(([k, r]) => h("div", { class: "bio-seg-c" }, h("b", {}, r),
      h("div", { class: "g2" }, campo("Massa muscular (kg)", numIn(`seg_${k}_m`, s[k]?.musculo)), campo("% gordura", numIn(`seg_${k}_g`, s[k]?.gordura)))))));
}
export const lerSegmentos = (form, ler) => Object.fromEntries(SEGMENTOS.map(([k]) => [k, { musculo: ler(form, `seg_${k}_m`), gordura: ler(form, `seg_${k}_g`) }]).filter(([, v]) => v.musculo != null || v.gordura != null));

// importação: reconhece nomes de colunas comuns (português e inglês) de balanças e apps
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9%]/g, "");
const numDe = v => { if (typeof v === "number") return Number.isFinite(v) ? v : null; const m = String(v ?? "").replace(/\s/g, "").match(/-?\d+(?:[.,]\d+)?/); return m ? Number(m[0].replace(",", ".")) : null; };
function campoDe(chaveBruta, valor) {
  const k = norm(chaveBruta);
  const lado = /right|direit|^r(?=arm|leg)|^d(?=braco|perna)/.test(k) ? "d" : /left|esquerd|^l(?=arm|leg)|^e(?=braco|perna)/.test(k) ? "e" : "";
  const membro = /arm|braco/.test(k) ? "b" : /leg|perna/.test(k) ? "p" : /trunk|tronco|torso/.test(k) ? "tr" : "";
  if (membro) {
    const seg = membro === "tr" ? "tr" : lado ? membro + lado : "";
    if (!seg) return null;
    if (/fat|gord/.test(k) && !/free|livre|magra/.test(k)) return /kg|mass|massa/.test(k) && !/%|perc|pct/.test(k) ? null : `seg_${seg}_g`;
    if (/muscle|musc|lean|magra|mm/.test(k)) return `seg_${seg}_m`;
    return null;
  }
  if (/metabolicage|idademetabolica|metage|bodyage|idadecorporal/.test(k)) return "bio_idade_met";
  if (/visceral|vfl|vfat/.test(k)) return "bio_visceral";
  if (/bmr|tmb|basal/.test(k)) return "bio_tmb";
  if (/impedan|ohm/.test(k)) return "bio_impedancia";
  if (/protein|proteina/.test(k)) return "bio_proteina";
  if (/bone|ossea|osso/.test(k)) return "bio_ossea";
  if (/water|agua|tbw|hidrat/.test(k)) return /l$|litro|liter|\(l\)|kg/.test(k) ? "bio_agua_l" : /%|perc|pct/.test(k) ? "bio_agua" : (valor > 30 && valor <= 80 ? "bio_agua" : "bio_agua_l");
  if (/fatfree|ffm|leanmass|massamagra|massalivre|massamagr/.test(k)) return "bio_massa_magra";
  if (/skeletalmuscle|smm|musclemass|massamuscular|musculo|muscle/.test(k)) return "bio_musculo";
  if (/fatmass|massagorda/.test(k)) return null;
  if (/bodyfat|fat%|fatpercent|pbf|gordura|^fat$|^bf$|gorduracorporal/.test(k)) return "bio_gordura";
  if (/^(peso|weight|wt|bodyweight|massacorporal)/.test(k) && !/ideal|meta|target/.test(k)) return "peso";
  if (/height|altura|estatura/.test(k)) return "altura";
  return null;
}
function dividirCsv(linha, sep) {
  const out = []; let cur = "", q = false;
  for (const ch of linha) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ""; } else cur += ch; }
  out.push(cur); return out.map(s => s.trim());
}
const achatar = (o, p = "", out = {}) => { for (const [k, v] of Object.entries(o || {})) { if (v && typeof v === "object" && !Array.isArray(v)) achatar(v, p + k + " ", out); else out[p + k] = v; } return out; };
// devolve uma lista de registros (cada um { rotulo, pares: [[chave, valor]] })
export function lerArquivoBio(texto) {
  const t = String(texto || "").replace(/^﻿/, "").trim();
  if (!t) return [];
  if (/^[[{]/.test(t)) {
    const j = JSON.parse(t), lista = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : Array.isArray(j?.measurements) ? j.measurements : [j];
    return lista.filter(x => x && typeof x === "object").map((x, i) => { const p = achatar(x); const data = Object.entries(p).find(([k]) => /date|data/i.test(k))?.[1]; return { rotulo: data ? String(data) : `Registro ${i + 1}`, pares: Object.entries(p) }; });
  }
  const linhas = t.split(/\r?\n/).filter(l => l.trim());
  const sep = [";", "\t", ","].map(s => [s, (linhas[0].match(new RegExp(s === "\t" ? "\t" : "\\" + s, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0];
  // texto "chave: valor" (uma medida por linha)
  if (linhas.every(l => /[:=]/.test(l)) && sep[1] < 2) return [{ rotulo: "Texto colado", pares: linhas.map(l => { const i = l.search(/[:=]/); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }) }];
  if (sep[1] < 1) return [];
  const cab = dividirCsv(linhas[0], sep[0]), iData = cab.findIndex(c => /date|data|hora|time/i.test(c));
  return linhas.slice(1).map((l, i) => { const v = dividirCsv(l, sep[0]); return { rotulo: iData >= 0 && v[iData] ? v[iData] : `Linha ${i + 2}`, pares: cab.map((c, j) => [c, v[j]]) }; });
}
export function mapearRegistro(reg) {
  const ok = {}, ignorados = [];
  for (const [k, v] of reg.pares) {
    const n = numDe(v); if (n == null) { if (v !== "" && v != null && !/date|data|hora|time|name|nome|id/i.test(k)) ignorados.push(k); continue; }
    const c = campoDe(k, n);
    if (c && ok[c] == null) ok[c] = n; else if (!c) ignorados.push(k);
  }
  if (ok.altura != null && ok.altura < 3) ok.altura = C.arred(ok.altura * 100, 1); // altura em metros
  return { campos: ok, ignorados };
}
const ROTULO_CAMPO = { peso: "Peso (kg)", altura: "Altura (cm)", bio_gordura: "% gordura", bio_massa_magra: "Massa magra (kg)", bio_musculo: "Massa muscular (kg)", bio_agua: "Água corporal (%)", bio_agua_l: "Água corporal (L)", bio_visceral: "Gordura visceral", bio_ossea: "Massa óssea (kg)", bio_proteina: "Proteína (%)", bio_tmb: "TMB (kcal)", bio_idade_met: "Idade metabólica", bio_impedancia: "Impedância (Ω)" };
const rotuloCampo = c => ROTULO_CAMPO[c] || (() => { const m = c.match(/^seg_(\w+)_(m|g)$/); const s = SEGMENTOS.find(([k]) => k === m?.[1]); return s ? `${s[1]} · ${m[2] === "m" ? "músculo (kg)" : "% gordura"}` : c; })();
export function importarBio(form, aplicado) {
  const arq = h("input", { type: "file", accept: ".csv,.txt,.json,text/csv,application/json,text/plain" });
  const txt = h("textarea", { rows: 5, placeholder: "Ou cole aqui o texto exportado (CSV, JSON ou uma medida por linha, como \"Peso: 72,4\")." });
  const area = h("div"), sobrescrever = h("input", { type: "checkbox" });
  let regs = [];
  const mostrar = () => {
    if (!regs.length) return area.replaceChildren(h("p", { class: "msg" }, "Não encontrei medidas nesse conteúdo. Confira se a primeira linha tem os nomes das colunas."));
    const sel = h("select", {}, regs.map((r, i) => h("option", { value: i, selected: i === regs.length - 1 }, r.rotulo)));
    const prev = h("div");
    const pinta = () => { const { campos, ignorados } = mapearRegistro(regs[Number(sel.value)]);
      prev.replaceChildren(Object.keys(campos).length ? h("dl", { class: "reg-campos" }, Object.entries(campos).map(([c, v]) => h("div", {}, h("dt", {}, rotuloCampo(c)), h("dd", {}, numBR(v))))) : h("p", { class: "msg" }, "Nenhuma coluna reconhecida neste registro."),
        ignorados.length ? h("p", { class: "rot" }, `Não reconhecidas (ficam de fora): ${ignorados.slice(0, 12).join(", ")}${ignorados.length > 12 ? "…" : ""}`) : null);
      prev.dataset.n = Object.keys(campos).length; };
    sel.addEventListener("change", pinta); pinta();
    area.replaceChildren(regs.length > 1 ? h("label", { class: "campo" }, h("span", {}, "Qual medição?"), sel) : null, prev,
      h("label", { class: "check" }, sobrescrever, h("span", {}, "Substituir também os campos já preenchidos")),
      h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-pri", onclick: () => {
        const { campos } = mapearRegistro(regs[Number(sel.value)]); let n = 0;
        for (const [c, v] of Object.entries(campos)) { const el = form.elements[c]; if (el && (sobrescrever.checked || !el.value)) { el.value = numBR(v); n++; } }
        const det = form.querySelector(".bio-seg-ed"); if (det && Object.keys(campos).some(c => c.startsWith("seg_"))) det.open = true;
        form.dispatchEvent(new Event("input", { bubbles: true })); m.fechar(); toast(n ? `${n} campo${n > 1 ? "s" : ""} preenchido${n > 1 ? "s" : ""}. Confira antes de salvar.` : "Nenhum campo vazio para preencher."); aplicado?.(); } }, ic("ok"), "Preencher a avaliação")));
  };
  const processar = t => { try { regs = lerArquivoBio(t); } catch { regs = []; } mostrar(); };
  arq.addEventListener("change", async () => { const f = arq.files[0]; if (!f) return; if (f.size > 2e6) return toast("Arquivo acima de 2 MB.", true); processar(await f.text()); });
  txt.addEventListener("input", () => { if (txt.value.trim().length > 5) processar(txt.value); });
  const m = modal("Importar da balança", "Arquivo exportado pelo app ou software da balança (Tanita, Beurer, Omron, InBody e outros).", h("div", {},
    h("label", { class: "campo" }, h("span", {}, "Arquivo CSV, TXT ou JSON"), arq), txt, area,
    h("p", { class: "rot" }, "Cada aparelho nomeia as colunas de um jeito. O sistema reconhece os nomes mais comuns em português e inglês e mostra tudo antes de preencher. Nada é salvo até você salvar a avaliação.")), { largo: true });
}

// ------------------------------------------------------------ comparativo e painel na ficha
const LINHAS = [["peso", "Peso", "kg", 1], ["imc", "IMC", "kg/m²", 0], ["gordura", "% gordura", "%", 0], ["massaGorda", "Massa gorda", "kg", 1], ["massaMagra", "Massa magra", "kg", 1],
  ["musculo", "Massa muscular", "kg", 1], ["aguaL", "Água corporal", "L", 1], ["aguaPct", "Água corporal", "%", 0], ["ossea", "Massa óssea", "kg", 1], ["visceral", "Gordura visceral", "", 0],
  ["tmb", "TMB do aparelho", "kcal", 1], ["idade_met", "Idade metabólica", "anos", 0]];
const delta = (a, b, un, rel) => {
  if (a == null || b == null) return h("td", { class: "num rot" }, "–");
  const d = b - a, cls = Math.abs(d) < 0.05 ? "" : d > 0 ? "sobe" : "desce";
  const pct = rel && a ? ` (${d > 0 ? "+" : ""}${numBR(C.arred(d / a * 100, 1))}%)` : "";
  return h("td", { class: "num bio-d " + cls }, `${d > 0 ? "+" : ""}${numBR(C.arred(d, 1))}${un === "%" ? " p.p." : un ? " " + un : ""}${pct}`);
};
export function comparativo(avs) {
  const ord = [...avs].sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const atual = ord[ord.length - 1], ant = ord.length > 2 ? ord[ord.length - 2] : null, ini = ord.length > 1 ? ord[0] : null;
  const cols = [ini && ["Inicial", ini], ant && ["Anterior", ant], ["Atual", atual]].filter(Boolean);
  const D = new Map(cols.map(([, a]) => [a, dadosBio(a.conteudo)]));
  const sexo = atual.conteudo.sexo, idade = nv(atual.conteudo.idade);
  const linhas = LINHAS.filter(([k]) => cols.some(([, a]) => D.get(a)[k] != null));
  return h("div", { class: "tab-wrap" }, h("table", { class: "tabela bio-comp" },
    h("thead", {}, h("tr", {}, h("th", {}, "Medida"), cols.map(([r, a]) => h("th", { class: "num" }, r, h("small", {}, dataBR(a.data)))), ant ? h("th", { class: "num" }, "Δ anterior") : null, ini ? h("th", { class: "num" }, "Δ inicial") : null)),
    h("tbody", {}, linhas.map(([k, r, un, rel]) => {
      const v = a => D.get(a)[k], cl = ["gordura", "imc", "visceral", "aguaPct", "idade_met"].includes(k) ? classificar(k === "aguaPct" ? "agua" : k, v(atual), sexo, idade) : null;
      return h("tr", {}, h("td", {}, r, un ? h("small", { class: "rot" }, ` ${un}`) : null),
        cols.map(([, a]) => h("td", { class: "num" }, f1(v(a)), a === atual ? etqFaixa(cl) : null)),
        ant ? delta(v(ant), v(atual), un, rel) : null, ini ? delta(v(ini), v(atual), un, rel) : null);
    }))));
}
function corpoSegmentado(d) {
  const cel = (k, r) => { const s = d.seg[k]; return h("div", { class: `bio-seg-cel bio-${k}` }, h("small", {}, r), h("b", {}, s.musculo != null ? `${f1(s.musculo)} kg` : "–"), h("span", {}, s.gordura != null ? `${f1(s.gordura)}% gordura` : "")); };
  return h("div", { class: "bio-corpo" }, SEGMENTOS.map(([k, r]) => cel(k, r)));
}
function kpisBio(c) {
  const d = dadosBio(c), sexo = c.sexo, idade = nv(c.idade);
  const k = (rot, v, cl, sub) => v == null ? null : h("div", { class: "nv-kpi bio-kpi" }, h("small", {}, rot), h("b", {}, v), etqFaixa(cl), sub ? h("span", {}, sub) : null);
  return h("div", { class: "nv-kpis" },
    k("Peso", d.peso != null ? `${f1(d.peso)} kg` : null),
    k("IMC", d.imc != null ? f1(d.imc) : null, classificar("imc", d.imc, sexo, idade)),
    k("% gordura", d.gordura != null ? `${f1(d.gordura)}%` : null, classificar("gordura", d.gordura, sexo, idade), d.massaGorda != null ? `${f1(d.massaGorda)} kg de gordura` : ""),
    k("Massa muscular", d.musculo != null ? `${f1(d.musculo)} kg` : null),
    k("Massa magra", d.massaMagra != null ? `${f1(d.massaMagra)} kg` : null),
    k("Água corporal", d.aguaPct != null ? `${f1(d.aguaPct)}%` : d.aguaL != null ? `${f1(d.aguaL)} L` : null, classificar("agua", d.aguaPct, sexo, idade), d.aguaL != null && d.aguaPct != null ? `${f1(d.aguaL)} L` : ""),
    k("Gordura visceral", d.visceral != null ? f1(d.visceral) : null, classificar("visceral", d.visceral, sexo, idade)),
    k("TMB do aparelho", d.tmb != null ? `${numBR(Math.round(d.tmb))} kcal` : null),
    k("Idade metabólica", d.idade_met != null ? `${f1(d.idade_met)} anos` : null, classificar("idade_met", d.idade_met, sexo, idade)));
}
const NOTA = "As faixas são referências populacionais de apoio. A interpretação considera o aparelho, a hidratação e o contexto clínico, e é feita pelo profissional.";
export function painelBio(avs, { aoLaudo } = {}) {
  const com = avs.filter(a => temBio(a.conteudo));
  if (!com.length) return null;
  const ord = [...com].sort((a, b) => String(a.data).localeCompare(String(b.data))), atual = ord[ord.length - 1], d = dadosBio(atual.conteudo);
  return h("section", { class: "card mb bio-painel" },
    h("div", { class: "card-t" }, ic("balanca"), h("h3", {}, "Bioimpedância e composição corporal"), h("div", { class: "acao" }, aoLaudo ? h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => aoLaudo(ord) }, ic("baixar"), "Laudo") : null)),
    h("p", { class: "rot" }, `Última avaliação em ${dataBR(atual.data)}${ord.length > 1 ? ` · ${ord.length} avaliações com bioimpedância` : ""}.`),
    kpisBio(atual.conteudo),
    temSeg(d) ? [h("h4", { class: "exc-sub" }, "Análise segmentada"), corpoSegmentado(d), simetria(d) ? h("p", { class: "rot" }, simetria(d) + ".") : null] : null,
    ord.length > 1 ? [h("h4", { class: "exc-sub" }, "Comparativo"), comparativo(ord)] : null,
    h("p", { class: "rot" }, NOTA));
}
// corpo do laudo impresso
export function laudoBio(avs) {
  const ord = [...avs].filter(a => temBio(a.conteudo)).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const atual = ord[ord.length - 1], c = atual.conteudo, d = dadosBio(c);
  const hist = ord.map(a => ({ data: a.data, ...dadosBio(a.conteudo) }));
  const g = (k, t, un) => { const x = grafico(hist, k, un); return x ? h("div", {}, h("small", {}, t), x) : null; };
  return h("div", { class: "nv bio-laudo" },
    h("p", { class: "nv-nota" }, [c.sexo ? (c.sexo === "F" ? "Feminino" : "Masculino") : "", nv(c.idade) != null ? `${nv(c.idade)} anos` : "", c.medidas?.altura ? `${numBR(c.medidas.altura)} cm` : "", `avaliação de ${dataBR(atual.data)}`].filter(Boolean).join(" · ")),
    kpisBio(c),
    temSeg(d) ? [h("h4", { class: "nv-sub" }, "Análise segmentada"), corpoSegmentado(d), simetria(d) ? h("p", { class: "nv-nota" }, simetria(d) + ".") : null] : null,
    ord.length > 1 ? [h("h4", { class: "nv-sub" }, "Comparativo entre avaliações"), comparativo(ord)] : null,
    hist.length > 1 ? h("div", { class: "nv-hist" }, g("peso", "Peso (kg)", "kg"), g("gordura", "% de gordura", "%"), g("musculo", "Massa muscular (kg)", "kg")) : null,
    c.obs ? [h("h4", { class: "nv-sub" }, "Observações"), h("p", { class: "nv-texto" }, c.obs)] : null,
    h("p", { class: "nv-nota" }, NOTA));
}
