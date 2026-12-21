// CORPUS CONNECT · Visualização e impressão das ferramentas de nutrição
// Usado pelo portal do profissional (pré-visualizar, imprimir) e pelo portal do paciente (o que foi liberado).
import { h, ic, dataBR, numBR, modal, grafico } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { ALIMENTOS } from "/clinica/portal/alimentos.js";
import { QUESTIONARIOS, chave, pontuacao } from "/clinica/portal/questionarios.js";
import { verResumoExames } from "/clinica/portal/exames-paciente.js";

export const TIPOS = {
  avaliacao: { nome: "Avaliação antropométrica", curto: "Avaliação", icone: "balanca", cor: "azul", desc: "Peso, circunferências, dobras, bioimpedância e composição corporal." },
  gasto: { nome: "Gasto energético", curto: "Gasto energético", icone: "grafico", cor: "verde", desc: "TMB por 5 equações, fator de atividade, VET e macronutrientes." },
  plano: { nome: "Plano alimentar", curto: "Plano alimentar", icone: "clipboard", cor: "bege", desc: "Refeições com alimentos e quantidades, cálculo automático e substituições." },
  recordatorio: { nome: "Recordatório alimentar", curto: "Recordatório", icone: "hist", cor: "roxo", desc: "O que o paciente comeu em um dia típico, com cálculo de consumo." },
  prescricao: { nome: "Prescrição de suplementos", curto: "Prescrição", icone: "editar", cor: "azul", desc: "Suplementos e fórmulas com dose, posologia e duração." },
  manipulado: { nome: "Prescrição de manipulados", curto: "Manipulados", icone: "editar", cor: "roxo", desc: "Fórmulas manipuladas: ativos e doses, forma farmacêutica, quantidade e posologia." },
  pedido_exames: { nome: "Pedido de exames", curto: "Pedido de exames", icone: "doc", cor: "verde", desc: "Solicitação de exames laboratoriais pronta para imprimir." },
  exames: { nome: "Resultados de exames", curto: "Exames", icone: "auditoria", cor: "amar", desc: "Valores com faixa de referência e evolução entre coletas." },
  metas: { nome: "Metas", curto: "Metas", icone: "ok", cor: "verde", desc: "Metas combinadas com o paciente e o acompanhamento de cada uma." },
  orientacao: { nome: "Orientações", curto: "Orientações", icone: "chat", cor: "bege", desc: "Orientações e materiais educativos para o paciente." },
  anamnese: { nome: "Anamnese", curto: "Anamnese", icone: "clipboard", cor: "roxo", desc: "Anamnese completa com o modelo da Corpus ou os seus." },
  questionario: { nome: "Questionário", curto: "Questionários", icone: "chat", cor: "azul", desc: "Rastreamento de sintomas, padrão alimentar, sono e pré-consulta, respondidos pelo paciente." },
  gestante: { nome: "Avaliação de gestante", curto: "Gestante", icone: "coracao", cor: "roxo", desc: "IMC pré-gestacional e ganho de peso esperado por semana." },
  infantil: { nome: "Avaliação infantil", curto: "Criança", icone: "user", cor: "verde", desc: "Peso, estatura, IMC e classificação pelas curvas da OMS." },
  // montado e liberado na aba "Exames" da ficha (não aparece na grade de ferramentas)
  resumo_exames: { nome: "Resumo dos exames", curto: "Resumo dos exames", icone: "coracao", cor: "verde", desc: "Seus exames explicados em linguagem simples.", fora: true }
};
export const REFEICOES = { cafe: "Café da manhã", lanche_manha: "Lanche da manhã", almoco: "Almoço", lanche_tarde: "Lanche da tarde", jantar: "Jantar", ceia: "Ceia", outro: "Outro" };
export const ROT_MEDIDAS = {
  peso: ["Peso", "kg"], altura: ["Altura", "cm"], pescoco: ["Pescoço", "cm"], braco: ["Braço", "cm"], cintura: ["Cintura", "cm"], abdomen: ["Abdômen", "cm"],
  quadril: ["Quadril", "cm"], coxa: ["Coxa", "cm"], panturrilha: ["Panturrilha", "cm"],
  bio_gordura: ["% gordura (bioimpedância)", "%"], bio_massa_magra: ["Massa magra (bioimpedância)", "kg"], bio_agua: ["Água corporal", "%"], bio_agua_l: ["Água corporal total", "L"], bio_visceral: ["Gordura visceral", "nível"], bio_tmb: ["TMB do aparelho", "kcal"],
  bio_musculo: ["Massa muscular", "kg"], bio_ossea: ["Massa óssea", "kg"], bio_proteina: ["Proteína corporal", "%"], bio_idade_met: ["Idade metabólica", "anos"], bio_impedancia: ["Impedância", "Ω"]
};
const f1 = v => v == null || v === "" ? "–" : numBR(C.arred(Number(v), 1));
const f0 = v => v == null || v === "" ? "–" : String(Math.round(Number(v)));

// ---------- linhas e blocos
const linhas = pares => h("dl", { class: "reg-campos nv-dl" }, pares.filter(([, v]) => v != null && v !== "" && v !== "–").map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))));
const texto = t => t ? h("p", { class: "nv-texto" }, t) : null;
const tit = t => h("h4", { class: "nv-sub" }, t);

export function verAvaliacao(c, opts) {
  const r = c.resultados || {};
  const med = Object.entries(ROT_MEDIDAS).filter(([k]) => c.medidas?.[k] != null && c.medidas[k] !== "").map(([k, [rot, un]]) => [rot, `${numBR(c.medidas[k])} ${un}`]);
  const dob = Object.entries(C.DOBRAS).filter(([k]) => c.dobras?.[k]).map(([k, rot]) => [rot, `${numBR(c.dobras[k])} mm`]);
  return h("div", { class: "nv" },
    h("div", { class: "nv-kpis" },
      r.imc ? kp("IMC", f1(r.imc), r.classeImc) : null,
      r.gordura != null ? kp("% gordura", f1(r.gordura), r.fonteGordura) : null,
      r.massaMagra ? kp("Massa magra", f1(r.massaMagra) + " kg", "") : null,
      r.massaGorda ? kp("Massa gorda", f1(r.massaGorda) + " kg", "") : null,
      r.rcq ? kp("Cintura/quadril", numBR(C.arred(r.rcq, 2)), r.riscoRcq) : null,
      r.rce ? kp("Cintura/altura", numBR(C.arred(r.rce, 2)), r.riscoRce) : null,
      r.imm ? kp("Índice de massa magra", f1(r.imm) + " kg/m²", "") : null,
      r.img ? kp("Índice de massa gorda", f1(r.img) + " kg/m²", "") : null,
      r.conicidade ? kp("Índice de conicidade", numBR(C.arred(r.conicidade, 2)), r.riscoConicidade || "") : null),
    opts?.fotos?.length ? h("div", { class: "nv-fotos" }, opts.fotos.map(([rot, url]) => h("figure", {}, h("img", { src: url, alt: rot }), h("figcaption", {}, rot)))) : null,
    opts?.historico?.length > 1 ? h("div", { class: "nv-hist" }, [["peso", "Histórico do peso (kg)", "kg"], ["gordura", "Histórico do % de gordura", "%"]].map(([k, t, un]) => { const g = grafico(opts.historico, k, un); return g ? h("div", {}, h("small", {}, t), g) : null; })) : null,
    med.length ? [tit("Medidas"), linhas(med)] : null,
    dob.length ? [tit(`Dobras cutâneas${c.protocolo ? " · " + (C.PROTOCOLOS[c.protocolo]?.nome || "") : ""}`), linhas(dob)] : null,
    r.riscoCintura ? h("p", { class: "nv-nota" }, `Circunferência da cintura: ${r.riscoCintura.toLowerCase()} (referência OMS).`) : null,
    texto(c.obs));
}
const kp = (rot, v, sub) => h("div", { class: "nv-kpi" }, h("small", {}, rot), h("b", {}, v), sub ? h("span", {}, sub) : null);

export function verGasto(c) {
  const r = c.resultados || {};
  return h("div", { class: "nv" },
    h("div", { class: "nv-kpis" }, r.tmb ? kp("Taxa metabólica basal", f0(r.tmb) + " kcal", C.EQUACOES[c.equacao]?.nome || "") : null,
      r.get ? kp("Gasto total (GET)", f0(r.get) + " kcal", `Fator de atividade ${numBR(c.fa)}`) : null,
      r.vet ? kp("Valor energético (VET)", f0(r.vet) + " kcal", c.ajuste ? `Ajuste ${c.ajuste > 0 ? "+" : ""}${c.ajuste} kcal` : "Sem ajuste") : null,
      r.agua ? kp("Água sugerida", numBR(C.arred(r.agua / 1000, 1)) + " L/dia", `${c.mlKg || 35} ml/kg`) : null),
    r.macros ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela nv-tab" }, h("thead", {}, h("tr", {}, ["Macronutriente", "g/dia", "% do VET", "g/kg"].map(x => h("th", {}, x)))),
      h("tbody", {}, [["Proteínas", r.macros.ptnG, r.macros.ptnPct], ["Carboidratos", r.macros.choG, r.macros.choPct], ["Gorduras", r.macros.lipG, r.macros.lipPct]].map(([n, g, p]) =>
        h("tr", {}, h("td", {}, n), h("td", { class: "num" }, f0(g)), h("td", { class: "num" }, f0(p) + "%"), h("td", { class: "num" }, c.peso ? numBR(C.arred(g / c.peso, 1)) : "–")))))) : null,
    texto(c.obs));
}

// plano alimentar e recordatório
export function totaisPlano(c) {
  const ref = (c.refeicoes || []).map(r => C.somar((r.itens || []).map(i => C.nutrientesItem(i.b, i.g))));
  return { porRefeicao: ref, dia: C.somar(ref) };
}
// cardápio de 7 dias (gerado por trocas de equivalentes e revisado pelo profissional)
export function verSemana(sem) {
  const linha = i => h("li", { class: i.trocadoDe ? "trocado" : "" }, h("span", {}, i.nome), h("em", {}, [i.med, `${numBR(i.g)} g`].filter(Boolean).join(" · ")));
  const ref = r => h("div", { class: "sem-ref" }, h("small", {}, [r.nome || REFEICOES[r.tipo] || "Refeição", r.hora].filter(Boolean).join(" · ")), h("ul", {}, r.itens.map(linha)));
  const dia = d => h("details", { class: "sem-dia", open: d.dia === 1 ? true : null }, h("summary", {}, h("b", {}, `Dia ${d.dia}`), h("small", {}, `${numBR(Math.round(d.kcal))} kcal`)), d.refeicoes.filter(r => r.itens.length).map(ref));
  return h("div", { class: "semana-card" }, sem.map(dia));
}
export function verPlano(c, opts = {}) {
  const paciente = Boolean(opts.paciente);
  const { porRefeicao, dia } = totaisPlano(c);
  const qual = c.modo === "qualitativo" || (paciente && c.kcalPaciente === false);
  const meta = c.meta || {};
  return h("div", { class: "nv" },
    c.rotina ? h("p", { class: "nv-nota" }, h("b", {}, "Rotina: "), c.rotina) : null,
    c.modo === "equivalentes" && c.eqTab?.grupos ? (() => { const t = { kcal: 0, cho: 0, ptn: 0, lip: 0 }; for (const r of c.refeicoes || []) for (const [g, n] of Object.entries(r.porcoes || {})) { const G = c.eqTab.grupos[g]; if (G) for (const k in t) t[k] += (Number(n) || 0) * (Number(G[k]) || 0); }
      return t.kcal ? h("div", { class: "nv-kpis" }, [["Energia", `${f0(t.kcal)} kcal`], ["Carboidratos", `${f0(t.cho)} g`], ["Proteínas", `${f0(t.ptn)} g`], ["Lipídios", `${f0(t.lip)} g`]].map(([r, v]) => kp(r, v, ""))) : null; })() : null,
    !qual && dia.kcal ? h("div", { class: "nv-kpis" }, C.NUTRIENTES.map(([k, rot, un]) => kp(rot, `${f0(dia[k])} ${un}`, !paciente && meta[k] ? `Meta ${f0(meta[k])} ${un}` : ""))) : null,
    (c.refeicoes || []).map((r, i) => paciente && !r.itens?.length && !r.texto && !r.subs && !Object.values(r.porcoes || {}).some(Number) ? null : h("section", { class: "nv-ref" },
      h("div", { class: "nv-ref-t" }, h("b", {}, r.nome || REFEICOES[r.tipo] || "Refeição"), r.hora ? h("span", {}, r.hora) : null, !qual && porRefeicao[i]?.kcal ? h("small", {}, `${f0(porRefeicao[i].kcal)} kcal`) : null,
        !paciente && c.reacoes?.[i] ? h("span", { class: "etq " + (c.reacoes[i] === "gostei" ? "etq-verde" : "etq-amar") }, `Paciente: ${{ gostei: "gostei", dificil: "achei difícil", trocaria: "trocaria" }[c.reacoes[i]]}`) : null),
      r.itens?.length ? h("ul", { class: "nv-itens" }, r.itens.map(it => h("li", {}, h("span", {}, it.nome), h("em", {}, [it.med, it.g ? `${numBR(it.g)} g` : ""].filter(Boolean).join(" · "))))) : null,
      c.modo === "equivalentes" && r.porcoes && Object.values(r.porcoes).some(Number) ? h("ul", { class: "nv-itens" }, Object.entries(r.porcoes).filter(([, n]) => Number(n)).map(([g, n]) => h("li", {}, h("span", {}, c.eqTab?.grupos?.[g]?.nome || C.EQUIV[g]?.[0] || g), h("em", {}, `${numBR(n)} porç${Number(n) === 1 ? "ão" : "ões"}`)))) : null,
      opts?.acoesRefeicao ? opts.acoesRefeicao(r, i) : null,
      r.texto ? h("p", { class: "nv-texto" }, r.texto) : null,
      r.subs ? h("div", { class: "nv-subs" }, h("small", {}, "Substituições"), h("p", {}, r.subs)) : null)),
    c.modo === "equivalentes" ? listaSubstituicao(c) : null,
    !paciente && c.historico?.length ? h("section", {}, tit("Histórico de trocas por equivalente"), h("ul", { class: "nv-itens" }, [...c.historico].reverse().slice(0, 30).map(x => h("li", {}, h("span", {}, `${x.refeicao ? x.refeicao + ": " : ""}${x.de.nome} → ${x.para.nome}`), h("em", {}, `${numBR(x.de.g)} g → ${numBR(x.para.g)} g · ${x.de.kcal} → ${x.para.kcal} kcal`))))) : null,
    !qual && c.modo !== "equivalentes" && dia.kcal && !paciente ? analisePlano(c, dia) : null,
    c.semana?.length ? h("section", {}, tit("Cardápio de 7 dias"), h("p", { class: "rot" }, "Opções equivalentes para variar ao longo da semana."), verSemana(c.semana)) : null,
    c.orientacoes ? [tit("Orientações gerais"), texto(c.orientacoes)] : null,
    c.recomendacoes ? [tit("Produtos e marcas recomendados"), texto(c.recomendacoes)] : null,
    (c.receitas || []).filter(r => r.titulo).length ? [tit("Receitas"), h("div", { class: "nv-receitas" }, c.receitas.filter(r => r.titulo).map(r => h("div", { class: "nv-receita" }, h("b", {}, r.titulo), r.rendimento ? h("small", {}, `Rendimento: ${r.rendimento}`) : null,
      r.ingredientes ? [h("small", { class: "nv-rot" }, "Ingredientes"), h("p", { class: "nv-texto" }, r.ingredientes)] : null, r.preparo ? [h("small", { class: "nv-rot" }, "Modo de preparo"), h("p", { class: "nv-texto" }, r.preparo)] : null)))] : null,
    c.compras && c.modo !== "qualitativo" && c.modo !== "equivalentes" ? listaCompras(c) : null,
    paciente ? null : texto(c.obs));
}
// análise do cardápio: prescrito x meta x diferença, rosca dos macronutrientes e densidade energética
export function analisePlano(c, dia) {
  const meta = c.meta || {}, gramas = (c.refeicoes || []).reduce((t, r) => t + (r.itens || []).reduce((a, it) => a + (C.n(it.g) || 0), 0), 0);
  const linhas = [["Energia (kcal)", "kcal"], ["Proteínas (g)", "ptn"], ["Carboidratos (g)", "cho"], ["Gorduras (g)", "lip"], ["Fibras (g)", "fib"]];
  const dist = dia.kcal ? [["Carboidratos", dia.cho * 4 / dia.kcal * 100, "#2F7BF0"], ["Proteínas", dia.ptn * 4 / dia.kcal * 100, "#13803D"], ["Gorduras", dia.lip * 9 / dia.kcal * 100, "#E2C59A"]] : [];
  return h("section", { class: "nv-analise" }, tit("Análise de nutrientes do cardápio"),
    h("div", { class: "nv-an-grade" },
      h("div", { class: "tab-wrap" }, h("table", { class: "tabela nv-tab" }, h("thead", {}, h("tr", {}, ["Nutriente", "Prescrito", "Meta", "Diferença"].map(x => h("th", {}, x)))),
        h("tbody", {}, linhas.map(([rot, k]) => { const dif = meta[k] ? dia[k] - meta[k] : null; return h("tr", {}, h("td", {}, rot), h("td", { class: "num" }, f0(dia[k])), h("td", { class: "num" }, meta[k] ? f0(meta[k]) : "–"),
          h("td", { class: "num " + (dif == null ? "" : Math.abs(dif) <= meta[k] * 0.1 ? "dif-ok" : "dif-fora") }, dif == null ? "–" : `${dif > 0 ? "+" : ""}${f0(dif)}`)); }),
          h("tr", {}, h("td", {}, "Densidade energética"), h("td", { class: "num" }, gramas ? `${numBR(C.arred(dia.kcal / gramas, 2))} kcal/g` : "–"), h("td", {}), h("td", {})),
          c.peso ? h("tr", {}, h("td", {}, "Proteína por kg"), h("td", { class: "num" }, `${numBR(C.arred(dia.ptn / c.peso, 1))} g/kg`), h("td", {}), h("td", {})) : null))),
      h("div", { class: "nv-rosca" }, rosca(dist), h("ul", {}, dist.map(([r, v, cor]) => { const li = h("li", {}, h("i"), `${r} ${f0(v)}%`); li.querySelector("i").style.background = cor; return li; })))));
}
export function rosca(partes) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 42 42"); svg.setAttribute("class", "rosca"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Distribuição de macronutrientes");
  let acum = 25; const R = 15.915;
  const base = document.createElementNS(NS, "circle"); Object.entries({ cx: 21, cy: 21, r: R, fill: "none", stroke: "#EAF1FD", "stroke-width": 6 }).forEach(([k, v]) => base.setAttribute(k, v)); svg.append(base);
  for (const [, v, cor] of partes) { const c = document.createElementNS(NS, "circle"); Object.entries({ cx: 21, cy: 21, r: R, fill: "none", stroke: cor, "stroke-width": 6, "stroke-dasharray": `${v} ${100 - v}`, "stroke-dashoffset": acum }).forEach(([k, x]) => c.setAttribute(k, x)); svg.append(c); acum = (acum - v + 100) % 100; }
  return svg;
}
// lista de substituição por grupo (método por equivalentes)
export function listaSubstituicao(c) {
  const grupos = [...new Set((c.refeicoes || []).flatMap(r => Object.entries(r.porcoes || {}).filter(([, n]) => Number(n)).map(([g]) => g)))];
  if (!grupos.length) return null;
  if (c.eqTab?.grupos && c.eqTab.lista) {
    const bloco = g => { const G = c.eqTab.grupos[g];
      const itens = c.eqTab.lista.filter(x => x.g === g).map(x => h("li", {}, h("span", {}, x.n), h("em", {}, [x.med, x.gr ? `${numBR(x.gr)} g` : ""].filter(Boolean).join(" · "))));
      return h("div", { class: "nv-subst-g" }, h("b", {}, `${G.nome} · ${Math.round(Number(G.kcal) || 0)} kcal`), h("ul", {}, itens)); };
    return h("section", {}, tit("Lista de substituição (1 porção de cada grupo)"), h("div", { class: "nv-subst" }, grupos.filter(g => c.eqTab.grupos[g]).map(bloco)),
      c.eqTab.fonte ? h("p", { class: "nv-nota" }, `Tabela de equivalentes: ${c.eqTab.fonte}.`) : null);
  }
  const arred5 = g => Math.max(5, Math.round(g / 5) * 5);
  return h("section", {}, tit("Lista de substituição (1 porção de cada grupo)"), h("div", { class: "nv-subst" }, grupos.map(g => h("div", { class: "nv-subst-g" }, h("b", {}, `${C.EQUIV[g][0]} · ${C.EQUIV[g][1]} kcal`),
    h("ul", {}, ALIMENTOS.filter(a => a.g === g && a.kcal > 5).slice(0, 14).map(a => { const gr = arred5(C.gramasEquivalentes(a, g)); const med = a.m ? numBR(C.arred(gr / a.m[1], 1)) + " " + a.m[0] : ""; return h("li", {}, h("span", {}, a.n), h("em", {}, [med, `${gr} g`].filter(Boolean).join(" · "))); }))))));
}
// lista de compras da semana a partir dos alimentos do plano
export function listaCompras(c) {
  const dias = Number(c.compras?.dias) || 7, soma = {};
  for (const r of c.refeicoes || []) for (const it of r.itens || []) soma[it.nome] = (soma[it.nome] || 0) + (C.n(it.g) || 0) * dias;
  const l = Object.entries(soma).filter(([, g]) => g > 0).sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  if (!l.length) return null;
  return h("section", {}, tit(`Lista de compras para ${dias} dias`), h("ul", { class: "nv-check nv-compras" }, l.map(([nome, g]) => h("li", {}, `${nome}: ${g >= 1000 ? numBR(C.arred(g / 1000, 1)) + " kg" : Math.round(g) + " g"}`))),
    h("p", { class: "nv-nota" }, "Quantidades aproximadas do alimento pronto. Ajuste conforme o preparo e o tamanho das embalagens."));
}
export function verPrescricao(c) {
  const dias = Object.keys(c.checkins || {}).sort().slice(-7);
  return h("div", { class: "nv" },
    dias.length ? h("p", { class: "nv-nota" }, `Check do paciente nos últimos registros: ${dias.map(d => `${dataBR(d).slice(0, 5)} (${Object.keys(c.checkins[d]).length})`).join(" · ")}`) : null,
    h("ol", { class: "nv-presc" }, (c.itens || []).filter(i => i.nome).map(i => h("li", {}, h("b", {}, i.nome), h("div", {}, [i.dose && `Dose: ${i.dose}`, i.posologia && `Como usar: ${i.posologia}`, i.duracao && `Duração: ${i.duracao}`].filter(Boolean).join(" · ")), i.obs ? h("small", {}, i.obs) : null))),
    c.orientacoes ? [tit("Orientações"), texto(c.orientacoes)] : null);
}
export function verManipulado(c) {
  return h("div", { class: "nv" },
    h("ol", { class: "nv-presc" }, (c.formulas || []).filter(f => (f.ativos || []).some(a => a.ativo)).map(f => h("li", {},
      h("b", {}, [f.nome, [f.forma, f.quantidade].filter(Boolean).join(" · ")].filter(Boolean).join(" — ") || "Fórmula"),
      h("ul", { class: "nv-itens" }, (f.ativos || []).filter(a => a.ativo).map(a => h("li", {}, h("span", {}, a.ativo), h("em", {}, a.dose || "")))),
      f.excipiente ? h("div", {}, `Excipiente: ${f.excipiente}`) : null,
      h("div", {}, [f.posologia && `Como usar: ${f.posologia}`, f.duracao && `Duração: ${f.duracao}`].filter(Boolean).join(" · "))))),
    c.orientacoes ? [tit("Orientações"), texto(c.orientacoes)] : null);
}
const AVS_NOMES = { antropometria: "Antropometria", bioimpedancia: "Bioimpedância", recordatorio: "Recordatório alimentar", questionario: "Questionário", fotos: "Fotos de acompanhamento" };
export function verPedido(c) {
  return h("div", { class: "nv" }, (c.exames || []).length ? [h("p", { class: "nv-nota" }, "Solicito os seguintes exames:"),
    h("ul", { class: "nv-check" }, (c.exames || []).map(e => h("li", {}, e)))] : null, c.outros ? [tit("Outros"), texto(c.outros)] : null,
    (c.avaliacoes || []).length ? [tit("Avaliações no consultório"), h("ul", { class: "nv-check" }, c.avaliacoes.map(a => h("li", {}, AVS_NOMES[a] || a)))] : null,
    c.justificativa ? [tit("Indicação clínica"), texto(c.justificativa)] : null, c.jejum ? h("p", { class: "nv-nota" }, c.jejum) : null,
    c.preparo ? [tit("Preparo"), texto(c.preparo)] : null, c.prazo ? h("p", { class: "nv-nota" }, `Realizar até ${dataBR(c.prazo)}.`) : null);
}
export const foraFaixa = r => { const v = Number(String(r.valor ?? "").replace(",", ".")), mi = r.min === "" || r.min == null ? null : Number(String(r.min).replace(",", ".")), ma = r.max === "" || r.max == null ? null : Number(String(r.max).replace(",", "."));
  if (r.valor === "" || r.valor == null || !Number.isFinite(v)) return null; if (mi != null && v < mi) return "baixo"; if (ma != null && v > ma) return "alto"; return mi != null || ma != null ? "ok" : null; };
export function verExames(c) {
  return h("div", { class: "nv" }, c.coleta ? h("p", { class: "nv-nota" }, `Coleta em ${dataBR(c.coleta)}${c.laboratorio ? " · " + c.laboratorio : ""}`) : null,
    h("div", { class: "tab-wrap" }, h("table", { class: "tabela nv-tab" }, h("thead", {}, h("tr", {}, ["Exame", "Resultado", "Referência", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, (c.itens || []).filter(i => i.exame).map(i => { const st = foraFaixa(i);
        return h("tr", {}, h("td", {}, i.exame), h("td", { class: "num" }, `${numBR(i.valor)} ${i.unidade || ""}`), h("td", { class: "num" }, refTexto(i)),
          h("td", {}, st === "alto" ? h("span", { class: "etq etq-alerta" }, "Acima") : st === "baixo" ? h("span", { class: "etq etq-amar" }, "Abaixo") : st === "ok" ? h("span", { class: "etq etq-verde" }, "Na faixa") : null)); })))),
    texto(c.obs));
}
export const refTexto = i => i.min !== "" && i.min != null && i.max !== "" && i.max != null ? `${numBR(i.min)} a ${numBR(i.max)}` : i.min !== "" && i.min != null ? `acima de ${numBR(i.min)}` : i.max !== "" && i.max != null ? `abaixo de ${numBR(i.max)}` : "–";
const ST_META = { andamento: ["Em andamento", "etq"], atingida: ["Atingida", "etq etq-verde"], ajustar: ["Ajustar", "etq etq-amar"] };
export function verMetas(c) {
  return h("div", { class: "nv" }, c.agua ? h("div", { class: "nv-kpis" }, kp("Água por dia", numBR(c.agua) + " L", "")) : null,
    h("ul", { class: "nv-metas" }, (c.itens || []).map((i, n) => [i, n]).filter(([i]) => i.texto).map(([i, n]) => h("li", {}, ic(i.status === "atingida" ? "ok" : "info"), h("div", {}, h("b", {}, i.texto), i.prazo ? h("small", {}, `Até ${dataBR(i.prazo)}`) : null,
        c.checkins ? h("small", {}, `Check-ins do paciente: ${Object.entries(c.checkins).filter(([d, x]) => x?.[n] && d >= new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)).length} nos últimos 7 dias`) : null),
      h("span", { class: (ST_META[i.status] || ST_META.andamento)[1] }, (ST_META[i.status] || ST_META.andamento)[0])))),
    texto(c.obs));
}
export function verOrientacao(c) { return h("div", { class: "nv" }, texto(c.texto)); }
export function verAnamnese(c) {
  return h("div", { class: "nv" }, (c.secoes || []).map(sec => { const l = (sec.perguntas || []).filter(p => p.r); return l.length ? [tit(sec.titulo), linhas(l.map(p => [p.p, p.r]))] : null; }));
}
export function verQuestionario(c) {
  const Q = QUESTIONARIOS[c.qid]; if (!Q) return h("div");
  const R = c.respostas || {};
  if (!c.respondidoEm) return h("div", { class: "nv" }, h("p", { class: "nv-nota" }, "Aguardando resposta do paciente."));
  const pt = Q.pontuar ? pontuacao(c.qid, R) : null;
  return h("div", { class: "nv" }, h("p", { class: "nv-nota" }, `Respondido em ${dataBR(c.respondidoEm.slice(0, 10))}`),
    pt ? h("div", { class: "nv-kpis" }, pt.rotulo ? kp(pt.rotulo, `${numBR(Math.round(pt.total))} ${pt.unidade || ""}`, pt.faixa) : kp("Pontuação", `${pt.total} de ${pt.max}`, pt.faixa),
      ...(pt.rotulo || Q.semGrupos ? [] : pt.porGrupo.filter(([, v]) => v).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, v, m]) => kp(g, `${v} de ${m}`, "")))) : null,
    Q.mg ? h("p", { class: "nv-nota" }, "Estimativa com valores médios por porção (variam por marca e preparo). \"4 ou mais\" conta como 4 porções.") : null,
    Q.grupos.map((g, gi) => { const l = g.itens.map((it, ii) => [it, R[chave(gi, ii)]]).filter(([, v]) => typeof v === "number" && v >= 0);
      return l.length ? [tit(g.titulo), linhas(l.map(([it, v]) => [it, (g.opcoes || Q.opcoes).find(([k]) => k === v)?.[1] || String(v)]))] : null; }),
    (Q.texto || []).filter(([k]) => R[k]).length ? linhas(Q.texto.filter(([k]) => R[k]).map(([k, p]) => [p, R[k]])) : null);
}
export function verGestante(c) {
  const r = c.resultados || {};
  return h("div", { class: "nv" }, h("div", { class: "nv-kpis" }, c.semana ? kp("Idade gestacional", `${c.semana} semanas`, "") : null,
    r.imcPre ? kp("IMC pré-gestacional", f1(r.imcPre), r.classe) : null, r.totalMin ? kp("Ganho total recomendado", `${numBR(r.totalMin)} a ${numBR(r.totalMax)} kg`, "IOM, 2009") : null,
    r.ganho != null ? kp("Ganho até agora", `${r.ganho > 0 ? "+" : ""}${f1(r.ganho)} kg`, r.situacao) : null,
    r.esperado ? kp("Esperado nesta semana", `${f1(r.esperado[0])} a ${f1(r.esperado[1])} kg`, "") : null), texto(c.obs));
}
export function verInfantil(c) {
  return h("div", { class: "nv" }, h("div", { class: "nv-kpis" }, c.idadeTxt ? kp("Idade", c.idadeTxt, "") : null, c.peso ? kp("Peso", `${numBR(c.peso)} kg`, c.classePeso || "") : null,
    c.estatura ? kp("Estatura", `${numBR(c.estatura)} cm`, c.classeEstatura || "") : null, c.imc ? kp("IMC", f1(c.imc), c.classeImc || "") : null, c.pc ? kp("Perímetro cefálico", `${numBR(c.pc)} cm`, "") : null),
    h("p", { class: "nv-nota" }, "Classificação pelo escore-z das curvas de crescimento da OMS informado pelo profissional."), texto(c.obs));
}

export function verItem(tipo, c, opts) {
  return ({ avaliacao: verAvaliacao, gasto: verGasto, plano: verPlano, recordatorio: verPlano, modelo_plano: verPlano, prescricao: verPrescricao, modelo_prescricao: verPrescricao, manipulado: verManipulado,
    pedido_exames: verPedido, exames: verExames, metas: verMetas, orientacao: verOrientacao, modelo_orientacao: verOrientacao,
    anamnese: verAnamnese, modelo_anamnese: verAnamnese, questionario: verQuestionario, gestante: verGestante, infantil: verInfantil, resumo_exames: verResumoExames })[tipo]?.(c || {}, opts) || h("div");
}

// ---------- impressão (folha A4 com cabeçalho da clínica e do profissional)
export function imprimir({ titulo, paciente, profissional, registro, data, corpo, assinatura = true }) {
  document.querySelector(".folha-impressao")?.remove();
  const folha = h("div", { class: "folha-impressao" },
    h("header", {}, h("img", { src: "/clinica/img/logo-corpus.svg", alt: "Clínica Corpus" }),
      h("div", {}, h("b", {}, "Clínica Corpus · Nutrição Avançada"), h("span", {}, "Rua Doutor Chassim, 395 · Centro · Sete Lagoas/MG · (31) 97169-4311"))),
    h("h1", {}, titulo),
    h("div", { class: "fi-meta" }, paciente ? h("span", {}, h("b", {}, "Paciente: "), paciente) : null, data ? h("span", {}, h("b", {}, "Data: "), dataBR(data)) : null),
    corpo,
    assinatura ? h("div", { class: "fi-ass" }, h("i"), h("b", {}, profissional || ""), registro ? h("span", {}, registro) : null) : null,
    h("footer", {}, "Documento gerado pelo Corpus Connect. Uso individual, conforme orientação profissional."));
  document.body.append(folha); document.body.classList.add("imprimindo");
  const fim = () => { document.body.classList.remove("imprimindo"); folha.remove(); removeEventListener("afterprint", fim); };
  addEventListener("afterprint", fim);
  // a folha fica oculta na tela (só aparece na impressão) e sai no "afterprint" ou na próxima impressão
  setTimeout(() => window.print(), 60);
}

// ---------- diário alimentar (item usado nas duas áreas)
export function itemDiario(x, { prof = false, aoComentar, aoConferir, remover, analisar } = {}) {
  const kcal = (x.itens || []).reduce((t, i) => t + (Number(i.kcal) || 0), 0);
  const fotoUrl = `/clinica/api/portal/${prof ? "prof" : "paciente"}/diario/${x.id}/foto`;
  return h("li", { class: "item branco diario-it" },
    x.foto ? h("button", { type: "button", class: "diario-foto", "aria-label": "Ampliar foto", onclick: () => modal(REFEICOES[x.refeicao] || "Refeição", `${dataBR(x.data)}${x.hora ? " às " + x.hora : ""}`, h("img", { class: "diario-grande", src: fotoUrl, alt: "Foto da refeição" }), { largo: true }) },
      h("img", { src: fotoUrl, alt: "", loading: "lazy" })) : h("span", { class: "ferr-ic c-bege" }, ic(x.refeicao === "outro" && !x.texto && x.agua ? "info" : "clipboard")),
    h("div", { class: "corpo" }, h("b", {}, !x.texto && !x.foto && !x.itens?.length && x.passos != null && !x.agua ? "Passos" : !x.texto && !x.foto && !x.itens?.length && !x.planoRef && x.agua ? "Água" : REFEICOES[x.refeicao] || "Refeição", x.hora ? h("small", {}, " · " + x.hora) : null),
      x.texto ? h("span", { class: "diario-tx" }, x.texto) : null,
      x.itens?.length ? h("span", { class: "diario-al" }, x.itens.map(i => `${i.nome} (${numBR(i.g)} g${i.origem === "foto" ? ", pela foto" : ""})`).join(" · ")) : null,
      h("span", { class: "meta" }, x.itens?.some(i => i.kcal != null) ? h("span", {}, `${numBR(Math.round(kcal))} kcal`) : null, x.agua ? h("span", {}, `Água: ${x.agua} ml`) : null, x.passos != null ? h("span", {}, `Passos: ${numBR(x.passos)}`) : null, x.sensacao ? h("span", {}, `Como se sentiu: ${x.sensacao}`) : null),
      x.planoRef ? h("span", { class: "etq etq-verde sem-ponto" }, "Refeição do plano concluída") : null,
      x.adesao ? h("span", { class: "etq sem-ponto " + ({ total: "etq-verde", parcial: "etq-amar", fora: "etq-alerta" })[x.adesao] }, ({ total: "Seguiu o plano 100%", parcial: "Seguiu em parte", fora: "Fora do plano" })[x.adesao]) : null,
      x.conferido ? h("div", { class: "adendo nx-conferido" }, h("small", {}, `Porções conferidas por ${x.conferido.por || "profissional"}`), h("div", {}, x.conferido.itens.map(i => `${i.nome} (${numBR(i.g)} g)`).join(" · "), x.conferido.itens.some(i => i.kcal != null) ? ` · ${Math.round(x.conferido.itens.reduce((t, i) => t + (Number(i.kcal) || 0), 0))} kcal` : "")) : null,
      x.comentario ? h("div", { class: "adendo" }, h("small", {}, `Retorno de ${x.comentadoPor || "profissional"}`), h("div", {}, x.comentario)) : null),
    h("div", { class: "dir" },
      prof ? h("button", { class: "bt bt-lin bt-xs", onclick: aoComentar }, ic("chat"), x.comentario ? "Editar retorno" : "Comentar") : null,
      aoConferir ? h("button", { class: "bt bt-lin bt-xs", onclick: aoConferir }, ic("ok"), x.conferido ? "Editar conferência" : "Conferir porções") : null,
      analisar ? h("button", { class: "bt bt-lin bt-xs", onclick: analisar }, ic("camera"), "Identificar pela foto") : null,
      remover ? h("button", { class: "bt bt-ghost bt-xs", "aria-label": "Apagar registro", onclick: remover }, ic("x")) : null));
}
