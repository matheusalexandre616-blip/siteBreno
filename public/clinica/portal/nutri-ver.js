// CORPUS CONNECT · Visualização e impressão das ferramentas de nutrição
// Usado pelo portal do profissional (pré-visualizar, imprimir) e pelo portal do paciente (o que foi liberado).
import { h, ic, dataBR, numBR, modal } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";

export const TIPOS = {
  avaliacao: { nome: "Avaliação antropométrica", curto: "Avaliação", icone: "balanca", cor: "azul", desc: "Peso, circunferências, dobras, bioimpedância e composição corporal." },
  gasto: { nome: "Gasto energético", curto: "Gasto energético", icone: "grafico", cor: "verde", desc: "TMB por 5 equações, fator de atividade, VET e macronutrientes." },
  plano: { nome: "Plano alimentar", curto: "Plano alimentar", icone: "clipboard", cor: "bege", desc: "Refeições com alimentos e quantidades, cálculo automático e substituições." },
  recordatorio: { nome: "Recordatório alimentar", curto: "Recordatório", icone: "hist", cor: "roxo", desc: "O que o paciente comeu em um dia típico, com cálculo de consumo." },
  prescricao: { nome: "Prescrição de suplementos", curto: "Prescrição", icone: "editar", cor: "azul", desc: "Suplementos e fórmulas com dose, posologia e duração." },
  pedido_exames: { nome: "Pedido de exames", curto: "Pedido de exames", icone: "doc", cor: "verde", desc: "Solicitação de exames laboratoriais pronta para imprimir." },
  exames: { nome: "Resultados de exames", curto: "Exames", icone: "auditoria", cor: "amar", desc: "Valores com faixa de referência e evolução entre coletas." },
  metas: { nome: "Metas", curto: "Metas", icone: "ok", cor: "verde", desc: "Metas combinadas com o paciente e o acompanhamento de cada uma." },
  orientacao: { nome: "Orientações", curto: "Orientações", icone: "chat", cor: "bege", desc: "Orientações e materiais educativos para o paciente." }
};
export const REFEICOES = { cafe: "Café da manhã", lanche_manha: "Lanche da manhã", almoco: "Almoço", lanche_tarde: "Lanche da tarde", jantar: "Jantar", ceia: "Ceia", outro: "Outro" };
export const ROT_MEDIDAS = {
  peso: ["Peso", "kg"], altura: ["Altura", "cm"], pescoco: ["Pescoço", "cm"], braco: ["Braço", "cm"], cintura: ["Cintura", "cm"], abdomen: ["Abdômen", "cm"],
  quadril: ["Quadril", "cm"], coxa: ["Coxa", "cm"], panturrilha: ["Panturrilha", "cm"],
  bio_gordura: ["% gordura (bioimpedância)", "%"], bio_massa_magra: ["Massa magra (bioimpedância)", "kg"], bio_agua: ["Água corporal", "%"], bio_visceral: ["Gordura visceral", "nível"], bio_tmb: ["TMB do aparelho", "kcal"]
};
const f1 = v => v == null || v === "" ? "–" : numBR(C.arred(Number(v), 1));
const f0 = v => v == null || v === "" ? "–" : String(Math.round(Number(v)));

// ---------- linhas e blocos
const linhas = pares => h("dl", { class: "reg-campos nv-dl" }, pares.filter(([, v]) => v != null && v !== "" && v !== "–").map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))));
const texto = t => t ? h("p", { class: "nv-texto" }, t) : null;
const tit = t => h("h4", { class: "nv-sub" }, t);

export function verAvaliacao(c) {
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
      r.rce ? kp("Cintura/altura", numBR(C.arred(r.rce, 2)), r.riscoRce) : null),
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
export function verPlano(c, { paciente = false } = {}) {
  const { porRefeicao, dia } = totaisPlano(c);
  const qual = c.modo === "qualitativo";
  const meta = c.meta || {};
  return h("div", { class: "nv" },
    !qual && dia.kcal ? h("div", { class: "nv-kpis" }, C.NUTRIENTES.map(([k, rot, un]) => kp(rot, `${f0(dia[k])} ${un}`, !paciente && meta[k] ? `Meta ${f0(meta[k])} ${un}` : ""))) : null,
    (c.refeicoes || []).map((r, i) => paciente && !r.itens?.length && !r.texto && !r.subs ? null : h("section", { class: "nv-ref" },
      h("div", { class: "nv-ref-t" }, h("b", {}, r.nome || REFEICOES[r.tipo] || "Refeição"), r.hora ? h("span", {}, r.hora) : null, !qual && porRefeicao[i]?.kcal ? h("small", {}, `${f0(porRefeicao[i].kcal)} kcal`) : null),
      r.itens?.length ? h("ul", { class: "nv-itens" }, r.itens.map(it => h("li", {}, h("span", {}, it.nome), h("em", {}, [it.med, it.g ? `${numBR(it.g)} g` : ""].filter(Boolean).join(" · "))))) : null,
      r.texto ? h("p", { class: "nv-texto" }, r.texto) : null,
      r.subs ? h("div", { class: "nv-subs" }, h("small", {}, "Substituições"), h("p", {}, r.subs)) : null)),
    c.orientacoes ? [tit("Orientações gerais"), texto(c.orientacoes)] : null,
    paciente ? null : texto(c.obs));
}
export function verPrescricao(c) {
  return h("div", { class: "nv" },
    h("ol", { class: "nv-presc" }, (c.itens || []).filter(i => i.nome).map(i => h("li", {}, h("b", {}, i.nome), h("div", {}, [i.dose && `Dose: ${i.dose}`, i.posologia && `Como usar: ${i.posologia}`, i.duracao && `Duração: ${i.duracao}`].filter(Boolean).join(" · ")), i.obs ? h("small", {}, i.obs) : null))),
    c.orientacoes ? [tit("Orientações"), texto(c.orientacoes)] : null);
}
export function verPedido(c) {
  return h("div", { class: "nv" }, h("p", { class: "nv-nota" }, "Solicito os seguintes exames:"),
    h("ul", { class: "nv-check" }, (c.exames || []).map(e => h("li", {}, e))), c.outros ? [tit("Outros"), texto(c.outros)] : null,
    c.justificativa ? [tit("Indicação clínica"), texto(c.justificativa)] : null, c.jejum ? h("p", { class: "nv-nota" }, c.jejum) : null);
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
    h("ul", { class: "nv-metas" }, (c.itens || []).filter(i => i.texto).map(i => h("li", {}, ic(i.status === "atingida" ? "ok" : "info"), h("div", {}, h("b", {}, i.texto), i.prazo ? h("small", {}, `Até ${dataBR(i.prazo)}`) : null),
      h("span", { class: (ST_META[i.status] || ST_META.andamento)[1] }, (ST_META[i.status] || ST_META.andamento)[0])))),
    texto(c.obs));
}
export function verOrientacao(c) { return h("div", { class: "nv" }, texto(c.texto)); }

export function verItem(tipo, c, opts) {
  return ({ avaliacao: verAvaliacao, gasto: verGasto, plano: verPlano, recordatorio: verPlano, modelo_plano: verPlano, prescricao: verPrescricao, modelo_prescricao: verPrescricao,
    pedido_exames: verPedido, exames: verExames, metas: verMetas, orientacao: verOrientacao, modelo_orientacao: verOrientacao })[tipo]?.(c || {}, opts) || h("div");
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
export function itemDiario(x, { prof = false, aoComentar, remover } = {}) {
  const fotoUrl = `/clinica/api/portal/${prof ? "prof" : "paciente"}/diario/${x.id}/foto`;
  return h("li", { class: "item branco diario-it" },
    x.foto ? h("button", { type: "button", class: "diario-foto", "aria-label": "Ampliar foto", onclick: () => modal(REFEICOES[x.refeicao] || "Refeição", `${dataBR(x.data)}${x.hora ? " às " + x.hora : ""}`, h("img", { class: "diario-grande", src: fotoUrl, alt: "Foto da refeição" }), { largo: true }) },
      h("img", { src: fotoUrl, alt: "", loading: "lazy" })) : h("span", { class: "ferr-ic c-bege" }, ic(x.refeicao === "outro" && !x.texto && x.agua ? "info" : "clipboard")),
    h("div", { class: "corpo" }, h("b", {}, !x.texto && !x.foto && x.agua ? "Água" : REFEICOES[x.refeicao] || "Refeição", x.hora ? h("small", {}, " · " + x.hora) : null),
      x.texto ? h("span", { class: "diario-tx" }, x.texto) : null,
      h("span", { class: "meta" }, x.agua ? h("span", {}, `Água: ${x.agua} ml`) : null, x.sensacao ? h("span", {}, `Como se sentiu: ${x.sensacao}`) : null),
      x.comentario ? h("div", { class: "adendo" }, h("small", {}, `Retorno de ${x.comentadoPor || "profissional"}`), h("div", {}, x.comentario)) : null),
    h("div", { class: "dir" },
      prof ? h("button", { class: "bt bt-lin bt-xs", onclick: aoComentar }, ic("chat"), x.comentario ? "Editar retorno" : "Comentar") : null,
      remover ? h("button", { class: "bt bt-ghost bt-xs", "aria-label": "Apagar registro", onclick: remover }, ic("x")) : null));
}
