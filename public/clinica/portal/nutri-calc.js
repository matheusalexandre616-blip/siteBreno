// CORPUS CONNECT · Cálculos nutricionais (funções puras, usadas pela tela e pelos testes)
// Fórmulas clássicas da literatura. Os resultados são apoio à decisão: a conduta é do profissional.

export const arred = (v, c = 1) => v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** c) / 10 ** c;
export const n = v => { if (v === "" || v == null) return null; const x = Number(String(v).replace(",", ".")); return Number.isFinite(x) ? x : null; };

// ---------- IMC e indicadores
export function imc(peso, alturaCm) { return peso && alturaCm ? peso / (alturaCm / 100) ** 2 : null; }
export function classeImc(v, idade) {
  if (v == null) return "";
  if (idade != null && idade >= 60) return v < 22 ? "Baixo peso (idoso)" : v <= 27 ? "Eutrofia (idoso)" : "Sobrepeso (idoso)"; // Lipschitz, 1994
  if (v < 18.5) return "Baixo peso";
  if (v < 25) return "Eutrofia";
  if (v < 30) return "Sobrepeso";
  if (v < 35) return "Obesidade grau I";
  if (v < 40) return "Obesidade grau II";
  return "Obesidade grau III";
}
// risco pela circunferência da cintura (OMS)
export function riscoCintura(cm, sexo) {
  if (!cm || !sexo) return "";
  const [a, b] = sexo === "M" ? [94, 102] : [80, 88];
  return cm >= b ? "Risco muito elevado" : cm >= a ? "Risco elevado" : "Sem risco aumentado";
}
export function rcq(cintura, quadril) { return cintura && quadril ? cintura / quadril : null; }
export function riscoRcq(v, sexo) { if (v == null || !sexo) return ""; return v >= (sexo === "M" ? 0.90 : 0.85) ? "Risco aumentado" : "Adequado"; }
export function rce(cintura, alturaCm) { return cintura && alturaCm ? cintura / alturaCm : null; }
export const riscoRce = v => v == null ? "" : v >= 0.5 ? "Risco aumentado" : "Adequado";
// peso ideal/ referência pelo IMC alvo
export const pesoPorImc = (alvo, alturaCm) => alturaCm ? alvo * (alturaCm / 100) ** 2 : null;

// ---------- Dobras cutâneas (mm) → densidade → % gordura (Siri)
export const DOBRAS = {
  tricipital: "Tricipital", bicipital: "Bicipital", subescapular: "Subescapular", peitoral: "Peitoral", axilar: "Axilar média",
  suprailiaca: "Suprailíaca", abdominal: "Abdominal", coxa: "Coxa", panturrilha: "Panturrilha medial"
};
export const PROTOCOLOS = {
  pollock3: { nome: "Pollock 3 dobras", dobras: { M: ["peitoral", "abdominal", "coxa"], F: ["tricipital", "suprailiaca", "coxa"] } },
  pollock7: { nome: "Pollock 7 dobras", dobras: { M: ["peitoral", "axilar", "tricipital", "subescapular", "abdominal", "suprailiaca", "coxa"], F: ["peitoral", "axilar", "tricipital", "subescapular", "abdominal", "suprailiaca", "coxa"] } },
  durnin: { nome: "Durnin & Womersley (4 dobras)", dobras: { M: ["bicipital", "tricipital", "subescapular", "suprailiaca"], F: ["bicipital", "tricipital", "subescapular", "suprailiaca"] } },
  faulkner: { nome: "Faulkner (4 dobras)", dobras: { M: ["tricipital", "subescapular", "suprailiaca", "abdominal"], F: ["tricipital", "subescapular", "suprailiaca", "abdominal"] } },
  guedes: { nome: "Guedes (3 dobras, adultos brasileiros)", dobras: { M: ["tricipital", "suprailiaca", "abdominal"], F: ["coxa", "suprailiaca", "subescapular"] } },
  slaughter: { nome: "Slaughter (crianças e adolescentes, 8 a 18 anos)", dobras: { M: ["tricipital", "panturrilha"], F: ["tricipital", "panturrilha"] } }
};
export const siri = d => d ? (4.95 / d - 4.5) * 100 : null;
const DW = { M: [[19, 1.1620, 0.0630], [29, 1.1631, 0.0632], [39, 1.1422, 0.0544], [49, 1.1620, 0.0700], [200, 1.1715, 0.0779]],
  F: [[19, 1.1549, 0.0678], [29, 1.1599, 0.0717], [39, 1.1423, 0.0632], [49, 1.1333, 0.0612], [200, 1.1339, 0.0645]] };
// retorna { gordura, densidade, soma } ou null se faltar dado
export function percentualGordura(protocolo, sexo, idade, dobras) {
  const P = PROTOCOLOS[protocolo]; if (!P || !sexo || !P.dobras[sexo]) return null;
  const lista = P.dobras[sexo].map(k => n(dobras[k]));
  if (lista.some(v => !v || v <= 0)) return null;
  const S = lista.reduce((a, b) => a + b, 0);
  let D = null;
  if (protocolo === "faulkner") return { gordura: 0.153 * S + 5.783, densidade: null, soma: S };
  // Slaughter et al. (1988), tríceps + panturrilha: % de gordura direto
  if (protocolo === "slaughter") return { gordura: sexo === "M" ? 0.735 * S + 1.0 : 0.610 * S + 5.1, densidade: null, soma: S };
  // Guedes (1985): densidade pelo logaritmo da soma
  if (protocolo === "guedes") { D = sexo === "M" ? 1.17136 - 0.06706 * Math.log10(S) : 1.16650 - 0.07063 * Math.log10(S); return { gordura: siri(D), densidade: D, soma: S }; }
  if (idade == null) return null;
  if (protocolo === "pollock3") D = sexo === "M" ? 1.10938 - 0.0008267 * S + 0.0000016 * S * S - 0.0002574 * idade : 1.0994921 - 0.0009929 * S + 0.0000023 * S * S - 0.0001392 * idade;
  if (protocolo === "pollock7") D = sexo === "M" ? 1.112 - 0.00043499 * S + 0.00000055 * S * S - 0.00028826 * idade : 1.097 - 0.00046971 * S + 0.00000056 * S * S - 0.00012828 * idade;
  if (protocolo === "durnin") { const [, c, m] = DW[sexo].find(([max]) => idade <= max); D = c - m * Math.log10(S); }
  return { gordura: siri(D), densidade: D, soma: S };
}
export function composicao(peso, gordura) {
  if (!peso || gordura == null) return null;
  const mg = peso * gordura / 100; return { massaGorda: mg, massaMagra: peso - mg };
}
// Fracionamento em 4 componentes (De Rose e Guimarães, 1980): massa óssea por Von Döbeln modificada por Rocha (1975),
// com altura e diâmetros do punho (biestiloide) e do fêmur (biepicondiliano) em metros, e massa residual de Würch (1974).
export function massaOssea(alturaCm, punhoCm, femurCm) {
  if (!alturaCm || !punhoCm || !femurCm) return null;
  const H = alturaCm / 100, R = punhoCm / 100, F = femurCm / 100;
  return 3.02 * (H * H * R * F * 400) ** 0.712;
}
export const massaResidual = (peso, sexo) => peso && sexo ? peso * (sexo === "M" ? 0.241 : 0.209) : null;
export function quatroComponentes(peso, sexo, massaGorda, ossea) {
  const res = massaResidual(peso, sexo);
  if (!peso || massaGorda == null || ossea == null || res == null) return null;
  const muscular = peso - massaGorda - ossea - res;
  return muscular > 0 ? { ossea, residual: res, muscular } : null;
}
export function classeGordura(g, sexo) {
  if (g == null || !sexo) return "";
  const [a, b, c] = sexo === "M" ? [6, 18, 25] : [14, 25, 32];
  return g < a ? "Abaixo do essencial" : g <= b ? "Adequado" : g <= c ? "Acima do adequado" : "Elevado";
}

// ---------- Gasto energético
export const EQUACOES = {
  mifflin: { nome: "Mifflin-St Jeor (1990)", precisa: ["peso", "altura", "idade", "sexo"] },
  harris: { nome: "Harris-Benedict (1919)", precisa: ["peso", "altura", "idade", "sexo"] },
  fao: { nome: "FAO/OMS (1985)", precisa: ["peso", "idade", "sexo"] },
  katch: { nome: "Katch-McArdle (massa magra)", precisa: ["massaMagra"] },
  cunningham: { nome: "Cunningham (massa magra)", precisa: ["massaMagra"] },
  tinsley: { nome: "Tinsley (2019, peso)", precisa: ["peso"] },
  tinsleyMm: { nome: "Tinsley (2019, massa magra)", precisa: ["massaMagra"] },
  eer: { nome: "EER (IOM 2005, gasto total)", precisa: ["peso", "altura", "idade", "sexo"], total: true }
};
// EER do IOM (2005) para adultos: já é o gasto total. O nível de atividade escolhido define o coeficiente PA.
const PA_EER = { M: { "1.2": 1.0, "1.375": 1.11, "1.55": 1.25, "1.725": 1.48, "1.9": 1.48 }, F: { "1.2": 1.0, "1.375": 1.12, "1.55": 1.27, "1.725": 1.45, "1.9": 1.45 } };
export function eer({ peso, altura, idade, sexo }, fa = "1.375") {
  if (!peso || !altura || idade == null || !sexo) return null;
  const pa = PA_EER[sexo][String(fa)] ?? 1.0, H = altura / 100;
  return sexo === "M" ? 662 - 9.53 * idade + pa * (15.91 * peso + 539.6 * H) : 354 - 6.91 * idade + pa * (9.36 * peso + 726 * H);
}
export const ATIVIDADE = { "1.2": "Sedentário (1,2)", "1.375": "Levemente ativo (1,375)", "1.55": "Moderadamente ativo (1,55)", "1.725": "Muito ativo (1,725)", "1.9": "Extremamente ativo (1,9)" };
export function tmb(eq, { peso, altura, idade, sexo, massaMagra }) {
  const M = sexo === "M";
  if (eq === "mifflin") return peso && altura && idade != null && sexo ? 10 * peso + 6.25 * altura - 5 * idade + (M ? 5 : -161) : null;
  if (eq === "harris") return peso && altura && idade != null && sexo ? (M ? 66.47 + 13.75 * peso + 5.003 * altura - 6.755 * idade : 655.1 + 9.563 * peso + 1.85 * altura - 4.676 * idade) : null;
  if (eq === "fao") {
    if (!peso || idade == null || !sexo) return null;
    const t = M ? [[3, 60.9, -54], [10, 22.7, 495], [18, 17.5, 651], [30, 15.3, 679], [60, 11.6, 879], [200, 13.5, 487]]
      : [[3, 61.0, -51], [10, 22.5, 499], [18, 12.2, 746], [30, 14.7, 496], [60, 8.7, 829], [200, 10.5, 596]];
    const [, a, b] = t.find(([max]) => idade < max) || t[t.length - 1]; return a * peso + b;
  }
  if (eq === "katch") return massaMagra ? 370 + 21.6 * massaMagra : null;
  if (eq === "cunningham") return massaMagra ? 500 + 22 * massaMagra : null;
  if (eq === "tinsley") return peso ? 24.8 * peso + 10 : null;
  if (eq === "tinsleyMm") return massaMagra ? 25.9 * massaMagra + 284 : null;
  return null;
}
// distribuição de macronutrientes: proteína por g/kg ou %, gordura em %, carboidrato completa o total
export function macros(kcal, { modo = "pct", ptnPct = 20, lipPct = 30, ptnGkg = 1.6, peso } = {}) {
  if (!kcal) return null;
  const ptnG = modo === "gkg" && peso ? ptnGkg * peso : kcal * ptnPct / 100 / 4;
  const lipG = kcal * lipPct / 100 / 9;
  const choG = Math.max(0, (kcal - ptnG * 4 - lipG * 9) / 4);
  return { ptnG, lipG, choG, ptnPct: ptnG * 4 / kcal * 100, lipPct: lipG * 9 / kcal * 100, choPct: choG * 4 / kcal * 100 };
}
export const agua = (peso, mlKg = 35) => peso ? peso * mlKg : null;

// ---------- Plano alimentar: soma de nutrientes
export const NUTRIENTES = [["kcal", "Energia", "kcal"], ["cho", "Carboidratos", "g"], ["ptn", "Proteínas", "g"], ["lip", "Gorduras", "g"], ["fib", "Fibras", "g"]];
export function nutrientesItem(alimento, gramas) {
  const g = n(gramas) || 0, f = g / 100, o = {};
  for (const [k] of NUTRIENTES) o[k] = (alimento?.[k] || 0) * f;
  return o;
}
export function somar(lista) {
  const o = Object.fromEntries(NUTRIENTES.map(([k]) => [k, 0]));
  for (const x of lista) for (const [k] of NUTRIENTES) o[k] += x?.[k] || 0;
  return o;
}
export function idadeEm(nasc, ref = new Date()) {
  if (!nasc) return null;
  const d = new Date(nasc + "T12:00:00"); let a = ref.getFullYear() - d.getFullYear();
  if (ref < new Date(ref.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a >= 0 && a < 130 ? a : null;
}

// ---------- Índices de composição e forma corporal
export const imm = (massaMagra, alturaCm) => massaMagra && alturaCm ? massaMagra / (alturaCm / 100) ** 2 : null;   // índice de massa magra (kg/m²)
export const img = (massaGorda, alturaCm) => massaGorda && alturaCm ? massaGorda / (alturaCm / 100) ** 2 : null;   // índice de massa gorda (kg/m²)
// índice de conicidade (Valdez, 1993): cintura (m) / (0,109 × √(peso/altura em m))
export const conicidade = (cinturaCm, peso, alturaCm) => cinturaCm && peso && alturaCm ? (cinturaCm / 100) / (0.109 * Math.sqrt(peso / (alturaCm / 100))) : null;
export const riscoConicidade = (v, sexo) => v == null || !sexo ? "" : v > (sexo === "M" ? 1.25 : 1.18) ? "Acima do ponto de corte" : "Adequado";

// ---------- Gestação: ganho de peso recomendado pelo IMC pré-gestacional (IOM, 2009)
export const GESTACAO = [
  [18.5, "Baixo peso", 12.5, 18, 0.44, 0.58], [25, "Eutrofia", 11.5, 16, 0.35, 0.50], [30, "Sobrepeso", 7, 11.5, 0.23, 0.33], [999, "Obesidade", 5, 9, 0.17, 0.27]
];
export function gestacao({ pesoPre, altura, pesoAtual, semana }) {
  const imcPre = imc(pesoPre, altura); if (!imcPre) return null;
  const [, classe, tMin, tMax, sMin, sMax] = GESTACAO.find(([lim]) => imcPre < lim);
  const s = Number(semana) || 0;
  const esperado = s ? (s <= 13 ? [0.5, 2] : [0.5 + (s - 13) * sMin, 2 + (s - 13) * sMax]) : null;
  const ganho = pesoAtual ? pesoAtual - pesoPre : null;
  const situacao = ganho == null || !esperado ? "" : ganho < esperado[0] ? "Abaixo do esperado para a semana" : ganho > esperado[1] ? "Acima do esperado para a semana" : "Dentro do esperado para a semana";
  return { imcPre, classe, totalMin: tMin, totalMax: tMax, semanalMin: sMin, semanalMax: sMax, esperado, ganho, situacao };
}
// ---------- Criança e adolescente: classificação pelo escore-z informado (curvas da OMS)
export function classeZ(indice, z, idadeAnos) {
  if (z == null || z === "") return "";
  const v = Number(z), menor5 = idadeAnos != null && idadeAnos < 5;
  if (indice === "imc") return v < -3 ? "Magreza acentuada" : v < -2 ? "Magreza" : v <= 1 ? "Eutrofia" : v <= 2 ? (menor5 ? "Risco de sobrepeso" : "Sobrepeso") : v <= 3 ? (menor5 ? "Sobrepeso" : "Obesidade") : (menor5 ? "Obesidade" : "Obesidade grave");
  if (indice === "estatura") return v < -3 ? "Muito baixa estatura" : v < -2 ? "Baixa estatura" : "Estatura adequada";
  if (indice === "peso") return v < -3 ? "Muito baixo peso" : v < -2 ? "Baixo peso" : v <= 2 ? "Peso adequado" : "Peso elevado";
  return "";
}
export function idadeMeses(nasc, ref = new Date()) { if (!nasc) return null; const d = new Date(nasc + "T12:00:00"); let m = (ref.getFullYear() - d.getFullYear()) * 12 + ref.getMonth() - d.getMonth(); if (ref.getDate() < d.getDate()) m--; return m >= 0 ? m : null; }

// ---------- Método por equivalentes: energia de referência de 1 porção por grupo (kcal)
export const EQUIV = {
  cereais: ["Cereais, pães e tubérculos", 150], leguminosas: ["Leguminosas", 55], carnes: ["Carnes e ovos", 190], laticinios: ["Leite e derivados", 120],
  frutas: ["Frutas", 70], hortalicas: ["Verduras e legumes", 15], gorduras: ["Óleos e oleaginosas", 73], outros: ["Açúcares e doces", 110]
};
// gramas de um alimento que equivalem a 1 porção do grupo
export const gramasEquivalentes = (alimento, grupo) => alimento?.kcal ? EQUIV[grupo][1] / alimento.kcal * 100 : null;

// ---------- Micronutrientes do cardápio x DRI (IOM/NASEM) para adultos
// rda: RDA ou AI do sexo e faixa de idade · ul: limite superior tolerável (só quando se aplica a alimentos)
export const MICROS = {
  ca: ["Cálcio", "mg"], fe: ["Ferro", "mg"], mg: ["Magnésio", "mg"], p: ["Fósforo", "mg"], zn: ["Zinco", "mg"], na: ["Sódio", "mg"], k: ["Potássio", "mg"],
  cu: ["Cobre", "mg"], mn: ["Manganês", "mg"], vita: ["Vitamina A (RAE)", "µg"], b1: ["Tiamina (B1)", "mg"], b2: ["Riboflavina (B2)", "mg"], b6: ["Piridoxina (B6)", "mg"],
  b3: ["Niacina (B3)", "mg"], vitc: ["Vitamina C", "mg"], col: ["Colesterol", "mg"]
};
export function dri(k, sexo, idade) {
  const M = sexo !== "F", a = idade ?? 30, v = (m, f) => M ? m : f;
  const t = {
    ca: [a > 70 || (!M && a > 50) ? 1200 : 1000, a > 50 ? 2000 : 2500], fe: [M || a > 50 ? 8 : 18, 45], mg: [a > 30 ? v(420, 320) : v(400, 310), null],
    p: [700, a > 70 ? 3000 : 4000], zn: [v(11, 8), 40], na: [1500, 2300], k: [v(3400, 2600), null], cu: [0.9, 10], mn: [v(2.3, 1.8), 11],
    vita: [v(900, 700), null], b1: [v(1.2, 1.1), null], b2: [v(1.3, 1.1), null], b6: [a > 50 ? v(1.7, 1.5) : 1.3, 100], b3: [v(16, 14), null], vitc: [v(90, 75), 2000], col: [null, null]
  }[k];
  return t ? { rda: t[0], ul: t[1] } : null;
}
// soma dos micronutrientes dos itens que têm dados (alimentos da TACO); cobre quantos itens têm informação
export function somarMicros(itens) {
  const tot = {}, com = { n: 0, total: 0 };
  for (const it of itens) { const g = n(it.g) || 0; com.total++; if (!it.b?.mi) continue; com.n++;
    for (const [k, v] of Object.entries(it.b.mi)) if (MICROS[k] && Number.isFinite(v)) tot[k] = (tot[k] || 0) + v * g / 100; }
  return { tot, com };
}
export function situacaoMicro(k, valor, sexo, idade) {
  const r = dri(k, sexo, idade); if (!r || valor == null) return "";
  if (k === "na") return valor > r.ul ? "Acima do limite recomendado" : "Dentro do limite";
  if (r.ul && valor > r.ul) return "Acima do limite superior (UL)";
  if (r.rda && valor < r.rda * 0.7) return "Abaixo da recomendação";
  return r.rda ? "Adequado" : "";
}
// substitutos isocalóricos do mesmo grupo, com perfil de macronutrientes parecido
export function substitutos(item, base, max = 6) {
  const g = item.gr, kcal = (item.b?.kcal || 0) * (n(item.g) || 0) / 100;
  if (!g || g === "outros" || kcal < 10) return [];
  const perfil = a => a.kcal ? [a.cho * 4 / a.kcal, a.ptn * 4 / a.kcal, a.lip * 9 / a.kcal] : [0, 0, 0];
  const pi = perfil(item.b), dist = a => perfil(a).reduce((t, x, i) => t + Math.abs(x - pi[i]), 0);
  return base.filter(a => a.g === g && a.kcal > 5 && a.id !== item.aid && semAcento(a.n) !== semAcento(item.nome))
    .sort((a, b) => dist(a) - dist(b)).slice(0, max)
    .map(a => { const gramas = Math.max(5, Math.round(kcal / a.kcal * 100 / 5) * 5); return { nome: a.n, g: gramas, med: a.m ? `${String(Math.max(0.5, Math.round(gramas / a.m[1] * 2) / 2)).replace(".", ",")} ${a.m[0]}` : "" }; });
}
const semAcento = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
