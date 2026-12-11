// CORPUS CONNECT · Resumo dos exames em linguagem simples (visão do paciente)
// O profissional monta e revisa o resumo na aba "Exames" da ficha e só então libera.
// Usado no portal do paciente e na pré-visualização do profissional. Sem diagnóstico e sem promessa de resultado.
import { h, ic, dataBR, numBR } from "/clinica/portal/nucleo.js";

// status do resumo: rótulo simples, classe visual
export const ST_PACIENTE = {
  otimo: ["Na meta", "etq-verde"],
  subotimo: ["Quase lá", "etq-amar"],
  alterado: ["Pede atenção", "etq-alerta"],
  faixa: ["Na faixa", "etq-cinza"]
};
export const AVISO_RESUMO = "Este resumo é um apoio para acompanhar a sua evolução e não substitui a consulta. Em caso de dúvida, fale com a clínica.";

// conteúdo de um item "resumo_exames": { coleta, intro, itens: [{ nome, valor, unidade, status, frase, tend }] }
export function verResumoExames(c, { profissional, registro } = {}) {
  c = c || {};
  const itens = (c.itens || []).filter(i => i && i.nome);
  const bons = itens.filter(i => i.status === "otimo").length, comMeta = itens.filter(i => i.status === "otimo" || i.status === "subotimo").length;
  return h("div", { class: "rx" },
    h("div", { class: "rx-topo" }, h("span", { class: "rx-ic" }, ic("coracao")), h("div", {},
      h("small", {}, c.coleta ? `Exames de ${dataBR(c.coleta)}` : "Seus exames"),
      h("b", {}, comMeta ? `${bons} de ${comMeta} marcador${comMeta === 1 ? "" : "es"} na meta` : itens.length ? `${itens.length} marcador${itens.length === 1 ? "" : "es"} acompanhado${itens.length === 1 ? "" : "s"}` : "Resumo dos exames"))),
    c.intro ? h("p", { class: "rx-intro" }, c.intro) : null,
    itens.length ? h("ul", { class: "rx-lista" }, itens.map(i => {
      const st = ST_PACIENTE[i.status] || ST_PACIENTE.faixa;
      return h("li", {},
        h("div", { class: "rx-l1" }, h("b", {}, i.nome), h("span", { class: "etq " + st[1] }, st[0])),
        i.valor !== "" && i.valor != null ? h("span", { class: "rx-val" }, `${numBR(i.valor)} ${i.unidade || ""}`.trim(), i.tend === "melhora" ? h("small", { class: "rx-tend" }, " · melhorou desde o exame anterior") : null) : null,
        i.frase ? h("p", {}, i.frase) : null);
    })) : null,
    profissional ? h("p", { class: "rx-assina" }, `${profissional}${registro ? " · " + registro : ""}`) : null,
    h("p", { class: "rx-aviso" }, AVISO_RESUMO));
}

// card para a área do paciente. Recebe os itens liberados de GET /paciente/plano.
// Usa o resumo liberado mais recente; sem resumo, mostra o último resultado de exames liberado; sem nada, null.
const ordem = (a, b) => String(b.data).localeCompare(String(a.data)) || String(b.atualizadoEm || "").localeCompare(String(a.atualizadoEm || ""));
export function cardResumoExames(itens) {
  const lista = Array.isArray(itens) ? itens : [];
  const resumo = lista.filter(i => i.tipo === "resumo_exames").sort(ordem)[0];
  if (resumo) return h("section", { class: "card mb rx-card" }, h("div", { class: "card-t" }, ic("coracao"), h("h3", {}, resumo.titulo || "Resumo dos seus exames")),
    verResumoExames(resumo.conteudo, { profissional: resumo.profissional, registro: resumo.registro }));
  const ex = lista.filter(i => i.tipo === "exames").sort(ordem)[0];
  if (!ex) return null;
  const n = v => v === "" || v == null ? null : Number(String(v).replace(",", "."));
  const itensEx = (ex.conteudo?.itens || []).filter(r => r.exame && n(r.valor) != null).map(r => {
    const v = n(r.valor), mi = n(r.min), ma = n(r.max);
    const st = mi != null && v < mi ? ["Abaixo", "etq-amar"] : ma != null && v > ma ? ["Acima", "etq-amar"] : mi != null || ma != null ? ["Na faixa", "etq-verde"] : null;
    return h("li", {}, h("div", { class: "rx-l1" }, h("b", {}, r.exame), st ? h("span", { class: "etq " + st[1] }, st[0]) : null), h("span", { class: "rx-val" }, `${numBR(r.valor)} ${r.unidade || ""}`.trim()));
  });
  if (!itensEx.length) return null;
  return h("section", { class: "card mb rx-card" }, h("div", { class: "card-t" }, ic("coracao"), h("h3", {}, "Seus exames")),
    h("div", { class: "rx" }, h("div", { class: "rx-topo" }, h("span", { class: "rx-ic" }, ic("auditoria")), h("div", {}, h("small", {}, ex.conteudo?.coleta ? `Coleta em ${dataBR(ex.conteudo.coleta)}` : dataBR(ex.data)), h("b", {}, ex.profissional || "Resultados liberados"))),
      h("ul", { class: "rx-lista" }, itensEx), h("p", { class: "rx-aviso" }, AVISO_RESUMO)));
}
