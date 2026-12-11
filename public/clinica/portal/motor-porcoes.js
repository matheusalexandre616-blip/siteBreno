// CORPUS CONNECT · Motor de cálculo por porções, medidas caseiras e equivalentes
// Funções puras (sem tela e sem rede): rodam no navegador e nos testes do Node.
//
// Alimento (formato do motor):
//   { id, nome, categoria, grupoEq, unidade: "g" | "mL",
//     base: { gramas: 100 },                      // os valores de "nut" valem para esta quantidade
//     nut: { kcal: 128, cho: 28.1, fib: "Tr", sat: "NA", ... },   // número ou valor especial
//     medidas: [{ nome: "colher de sopa cheia", gramas: 25 }] }
// Valores especiais: "Tr" (traço) e "NS" (não significativo) contam como 0 no somatório;
// "NA" (não disponível / não analisado), vazio, null ou texto inválido NÃO entram na soma e o
// nutriente fica marcado como incompleto. Nenhum caminho devolve NaN.
//
// Grupo de equivalência:
//   { id, nome, kcal (1 porção), referencia: { alimentoId, nome, medida, gramas },
//     itens: [{ alimentoId, nome, medida, gramas }] }        // cada item = 1 porção do grupo

export const NUTRIENTES = [
  ["kcal", "Energia", "kcal"], ["kj", "Energia", "kJ"], ["cho", "Carboidratos", "g"], ["ptn", "Proteínas", "g"], ["lip", "Lipídios totais", "g"],
  ["sat", "Gorduras saturadas", "g"], ["trans", "Gorduras trans", "g"], ["col", "Colesterol", "mg"], ["fib", "Fibras", "g"],
  ["na", "Sódio", "mg"], ["ca", "Cálcio", "mg"], ["fe", "Ferro", "mg"], ["k", "Potássio", "mg"], ["mg", "Magnésio", "mg"], ["zn", "Zinco", "mg"], ["vitc", "Vitamina C", "mg"], ["vita", "Vitamina A (RAE)", "µg"]
];
export const CHAVES = NUTRIENTES.map(([k]) => k);
export const ESPECIAIS = { Tr: "traço", NS: "não significativo", NA: "não disponível" };
export const CATEGORIAS = { natural: "Alimento natural", preparacao: "Preparação", refeicao: "Refeição pronta", bebida: "Bebida", lanche: "Lanche", sobremesa: "Sobremesa", industrializado: "Produto industrializado" };
export const KCAL_KJ = 4.184;

const fin = x => typeof x === "number" && Number.isFinite(x);
export const arred = (v, c = 1) => fin(v) ? Math.round(v * 10 ** c) / 10 ** c : 0;

// lê um valor de tabela: número, "12,5", "Tr", "NS", "NA", "ND", "-", vazio...
export function lerValor(v) {
  if (fin(v)) return { n: v, flag: null };
  if (v == null) return { n: null, flag: "NA" };
  const s = String(v).trim().toLowerCase().replace(/\.$/, "");
  if (["tr", "traco", "traço", "tracos", "traços"].includes(s)) return { n: 0, flag: "Tr" };
  if (["ns", "n.s", "nao significativo", "não significativo"].includes(s)) return { n: 0, flag: "NS" };
  if (s === "" || ["na", "n.a", "nd", "n.d", "-", "–", "—", "*", "?"].includes(s)) return { n: null, flag: "NA" };
  const x = Number(s.replace(/\s/g, "").replace(",", "."));
  return fin(x) ? { n: x, flag: null } : { n: null, flag: "NA" };
}

// gramas (ou mL) de uma quantidade: { gramas } direto, ou { porcoes, medida } (nome ou índice da medida caseira),
// ou só { porcoes } (multiplica a porção base). Sempre devolve número ≥ 0.
export function gramasDe(alimento, qtd = {}) {
  const g = lerValor(qtd.gramas).n;
  if (g != null) return Math.max(0, g);
  const p = lerValor(qtd.porcoes ?? 1).n ?? 1;
  const meds = alimento?.medidas || [];
  const m = typeof qtd.medida === "number" ? meds[qtd.medida] : meds.find(x => x.nome === qtd.medida);
  const base = m ? lerValor(m.gramas).n : lerValor(alimento?.base?.gramas ?? 100).n;
  return Math.max(0, arred((base ?? 0) * p, 2));
}

// nutrientes de uma quantidade em gramas. Devolve { gramas, valores, faltando[], especiais{k:flag} }
export function nutrientesPorGramas(alimento, gramas) {
  const baseG = lerValor(alimento?.base?.gramas ?? 100).n || 100;
  const fator = (lerValor(gramas).n ?? 0) / baseG;
  const valores = {}, faltando = [], especiais = {};
  for (const k of CHAVES) {
    let { n, flag } = lerValor(alimento?.nut?.[k]);
    if (k === "kj" && n == null) { const kc = lerValor(alimento?.nut?.kcal).n; if (kc != null) { n = kc * KCAL_KJ; flag = null; } } // kJ calculado da kcal
    if (flag) especiais[k] = flag;
    if (n == null) { faltando.push(k); valores[k] = 0; } else valores[k] = arred(n * fator, 2);
  }
  return { gramas: arred(lerValor(gramas).n ?? 0, 2), valores, faltando, especiais };
}
export const calcularItem = (alimento, qtd) => nutrientesPorGramas(alimento, gramasDe(alimento, qtd));

// soma resultados de itens: nutriente com dado faltando em algum item fica em "incompletos"
export function somar(resultados) {
  const valores = Object.fromEntries(CHAVES.map(k => [k, 0])), incompletos = new Set();
  for (const r of resultados || []) for (const k of CHAVES) { valores[k] += fin(r?.valores?.[k]) ? r.valores[k] : 0; if (r?.faltando?.includes(k)) incompletos.add(k); }
  for (const k of CHAVES) valores[k] = arred(valores[k], 2);
  return { valores, incompletos: [...incompletos] };
}

// item de plano: { aid, nome, g, b? } onde b = valores por 100 g guardados no plano (reserva se o alimento sumir da base)
export function resultadoItem(item, achar) {
  const al = achar?.(item.aid) || (item.b ? { id: item.aid, nome: item.nome, base: { gramas: 100 }, nut: item.b } : null);
  if (!al) return nutrientesPorGramas({ nut: {} }, 0);
  return nutrientesPorGramas(al, item.g);
}
export function totaisRefeicao(refeicao, achar) { return somar((refeicao?.itens || []).map(i => resultadoItem(i, achar))); }
export function totaisDia(plano, achar) {
  const porRefeicao = (plano?.refeicoes || []).map(r => totaisRefeicao(r, achar));
  return { porRefeicao, dia: somar(porRefeicao.map(t => ({ valores: t.valores, faltando: t.incompletos }))) };
}

// ---------------------------------------------------------------- equivalentes
const normal = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
export function grupoDoItem(item, grupos, achar) {
  const al = achar?.(item.aid);
  return grupos.find(g => g.referencia?.alimentoId === item.aid || g.itens.some(i => i.alimentoId && i.alimentoId === item.aid))
    || grupos.find(g => g.itens.some(i => normal(i.nome) === normal(item.nome)))
    || (al?.grupoEq ? grupos.find(g => g.id === al.grupoEq) : null) || null;
}
// quantas porções do grupo o item atual representa
export function porcoesDoItem(item, grupo, achar) {
  const membro = grupo.itens.find(i => (i.alimentoId && i.alimentoId === item.aid) || normal(i.nome) === normal(item.nome));
  const gm = lerValor(membro?.gramas).n, gi = lerValor(item.g).n;
  if (gm && gi != null) return arred(gi / gm, 2);
  const kcal = resultadoItem(item, achar).valores.kcal, kg = lerValor(grupo.kcal).n;
  return kcal && kg ? arred(kcal / kg, 2) : 1;
}
const fmtNum = n => String(arred(n, 2)).replace(".", ",");
// lista as opções do mesmo grupo, já na quantidade equivalente à do item atual
// "2,6 colher de servir" × 0,5 → "1,3 colher de servir"; sem número na frente, mostra "0,5 × medida"
export function escalarMedida(medida, porcoes) {
  if (!medida) return "";
  if (porcoes === 1) return medida;
  const m = String(medida).match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/);
  if (m) return `${fmtNum(arred(Number(m[1].replace(",", ".")) * porcoes, 1))} ${m[2]}`;
  return `${fmtNum(porcoes)} × ${medida}`;
}
export function opcoesTroca(item, grupos, achar) {
  const grupo = grupoDoItem(item, grupos || [], achar);
  const atual = { nome: item.nome, gramas: lerValor(item.g).n ?? 0, medida: item.med || "", valores: resultadoItem(item, achar).valores };
  if (!grupo) return { grupo: null, porcoes: 0, atual, opcoes: [] };
  const porcoes = porcoesDoItem(item, grupo, achar);
  const opcoes = grupo.itens.filter(o => !((o.alimentoId && o.alimentoId === item.aid) || normal(o.nome) === normal(item.nome))).map(o => {
    const al = o.alimentoId ? achar?.(o.alimentoId) : null;
    const gramas = arred((lerValor(o.gramas).n ?? 0) * porcoes, 1);
    const r = al ? nutrientesPorGramas(al, gramas) : null;
    const medida = escalarMedida(o.medida, porcoes);
    if (r) return { alimentoId: o.alimentoId, nome: o.nome, medida, gramas, porcoes, valores: r.valores, faltando: r.faltando, difKcal: arred(r.valores.kcal - atual.valores.kcal, 0), estimado: false,
      b: Object.fromEntries(["kcal", "cho", "ptn", "lip", "fib"].map(k => [k, lerValor(al.nut?.[k]).n ?? 0])) };
    // alimento da lista que não está nas tabelas: usa o valor de 1 porção do grupo (estimado)
    const valores = Object.fromEntries(CHAVES.map(k => [k, 0])), faltando = [];
    for (const k of CHAVES) { const v = lerValor(grupo[k]).n; if (v == null) faltando.push(k); else valores[k] = arred(v * porcoes, 2); }
    if (!faltando.includes("kcal")) { valores.kj = arred(valores.kcal * KCAL_KJ, 2); faltando.splice(faltando.indexOf("kj"), faltando.includes("kj") ? 1 : 0); }
    const b = gramas > 0 ? Object.fromEntries(["kcal", "cho", "ptn", "lip", "fib"].map(k => [k, arred(valores[k] / gramas * 100, 3)])) : null;
    return { alimentoId: null, nome: o.nome, medida, gramas, porcoes, valores, faltando, difKcal: arred(valores.kcal - atual.valores.kcal, 0), estimado: true, b };
  });
  return { grupo, porcoes, atual, opcoes };
}
// troca o item ii da refeição ri pela opção escolhida. Não altera o plano recebido: devolve um novo, com o histórico.
export function trocarItem(plano, ri, ii, opcao, { quando = new Date().toISOString(), autor = null, achar } = {}) {
  const novo = structuredClone(plano);
  const ref = novo.refeicoes?.[ri], antigo = ref?.itens?.[ii];
  if (!antigo || !opcao) return novo;
  const kcalDe = resultadoItem(antigo, achar).valores.kcal;
  const item = { aid: opcao.alimentoId || null, nome: opcao.nome, g: opcao.gramas, med: opcao.medida || "", trocadoDe: antigo.nome };
  if (opcao.b) item.b = opcao.b;
  if (antigo.fonte && opcao.fonte) item.fonte = opcao.fonte;
  ref.itens[ii] = item;
  const kcalPara = resultadoItem(item, achar).valores.kcal;
  (novo.historico ||= []).push({ quando, autor, refeicao: ref.nome || "", de: { nome: antigo.nome, g: antigo.g, med: antigo.med || "", kcal: arred(kcalDe, 0) }, para: { nome: item.nome, g: item.g, med: item.med, kcal: arred(kcalPara, 0) } });
  if (novo.historico.length > 100) novo.historico = novo.historico.slice(-100);
  return novo;
}

// Cardápio de vários dias a partir do plano: em cada dia, cada alimento que tem equivalentes no
// mesmo grupo gira para a próxima opção (dia 1 = plano original). Só usa alimentos com valores
// reais da tabela (opções "estimadas" pelo valor do grupo ficam de fora). Não altera o plano.
export function cardapioSemana(plano, grupos, achar, { dias = 7 } = {}) {
  const base = (plano?.refeicoes || []).map(r => ({ r, itens: (r.itens || []).map(it => {
    const { atual, opcoes } = opcoesTroca(it, grupos, achar);
    return { it, atual, reais: opcoes.filter(o => !o.estimado) };
  }) }));
  return Array.from({ length: dias }, (_, d) => {
    const refeicoes = base.map(({ r, itens }) => ({ nome: r.nome || "", tipo: r.tipo || "", hora: r.hora || "", itens: itens.map(({ it, atual, reais }) => {
      const k = d % (reais.length + 1);
      if (!k) return { nome: it.nome, med: it.med || "", g: atual.gramas, kcal: arred(atual.valores.kcal, 0) ?? 0 };
      const o = reais[k - 1];
      return { nome: o.nome, med: o.medida || "", g: o.gramas, kcal: arred(o.valores.kcal, 0) ?? 0, trocadoDe: it.nome };
    }) }));
    return { dia: d + 1, refeicoes, kcal: refeicoes.reduce((t, r) => t + r.itens.reduce((s, i) => s + (i.kcal || 0), 0), 0) };
  });
}
