// CORPUS CONNECT · Conferência do diário: o profissional ajusta alimentos e porções (o registro do paciente não muda)
import { api, h, ic, numBR, dataBR, toast, msg, enviando, modal } from "/clinica/portal/nucleo.js";
import { REFEICOES } from "/clinica/portal/nutri-ver.js";
import { buscaAlimento } from "/clinica/portal/tabelas.js";

const NUT = ["kcal", "cho", "ptn", "lip", "fib"], ar = v => Math.round(v * 10) / 10;
export function conferirDiario(x, { alimentos, aoSalvar }) {
  // guarda os nutrientes por grama para recalcular quando a porção muda
  const itens = structuredClone(x.conferido?.itens?.length ? x.conferido.itens : x.itens || []).map(i => ({ ...i, pg: Object.fromEntries(NUT.filter(k => i[k] != null && i.g > 0).map(k => [k, i[k] / i.g])) }));
  const aviso = h("div"), lista = h("ul", { class: "nx-porcoes" }), total = h("p", { class: "nx-total", role: "status" }), busca = h("div", {}, h("p", { class: "rot" }, "Carregando a tabela de alimentos…"));
  const somar = () => { const t = k => itens.reduce((s, i) => s + (i.pg[k] || 0) * (i.g || 0), 0), sem = itens.filter(i => i.pg.kcal == null).length;
    total.textContent = itens.length ? `Total: ${Math.round(t("kcal"))} kcal · carboidratos ${numBR(ar(t("cho")))} g · proteínas ${numBR(ar(t("ptn")))} g · gorduras ${numBR(ar(t("lip")))} g${sem ? ` · ${sem} item(ns) sem nutrientes, fora da soma` : ""}` : "Nenhum alimento na lista."; };
  const pintar = () => { lista.replaceChildren(...itens.map((i, n) => { const g = h("input", { inputmode: "decimal", valor: String(i.g).replace(".", ","), "aria-label": `Gramas de ${i.nome}` }); g.addEventListener("input", () => { i.g = Number(g.value.replace(",", ".")) || 0; somar(); });
    return h("li", {}, h("span", {}, i.nome, i.origem === "foto" ? h("small", {}, "estimado pela foto") : null), h("label", {}, g, " g"), h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover " + i.nome, onclick: () => { itens.splice(n, 1); pintar(); } }, ic("x"))); })); somar(); };
  const foto = x.foto ? h("img", { class: "diario-grande nx-foto", src: `/clinica/api/portal/prof/diario/${x.id}/foto`, alt: "Foto da refeição" }) : null;
  const enviar = (dados, texto) => async ev => {
    msg(aviso, ""); if (!dados.desfazer && !itens.length) return msg(aviso, "Inclua pelo menos um alimento.");
    if (!dados.desfazer && itens.some(i => !(i.g > 0))) return msg(aviso, "Informe a quantidade em gramas de cada alimento.");
    try { await enviando(ev.currentTarget, () => api(`/prof/diario/${x.id}/conferir`, { metodo: "POST", dados: dados.desfazer ? dados : { itens: itens.map(({ pg, ...i }) => ({ ...i, ...Object.fromEntries(Object.entries(pg).map(([k, v]) => [k, ar(v * i.g)])) })) } })); m.fechar(); toast(texto); aoSalvar(); }
    catch (e) { msg(aviso, e.message); }
  };
  const m = modal("Conferir refeição", `${REFEICOES[x.refeicao] || "Refeição"} · ${dataBR(x.data)}${x.texto ? ` · "${x.texto}"` : ""}`, h("div", {}, aviso, foto, lista, busca, total,
    h("p", { class: "rot" }, "Foto não mostra peso exato, óleo nem açúcar: ajuste as porções. O registro do paciente continua como ele fez, e ele vê a sua conferência."),
    h("div", { class: "modal-acoes" }, x.conferido ? h("button", { type: "button", class: "bt bt-lin", onclick: enviar({ desfazer: true }, "Conferência desfeita.") }, "Desfazer conferência") : null, h("button", { type: "button", class: "bt bt-pri", onclick: enviar({}, "Refeição conferida.") }, ic("ok"), "Salvar conferência"))), { largo: true });
  pintar();
  alimentos().then(base => busca.replaceChildren(buscaAlimento(base, a => { const g = a.m ? a.m[1] : 100; itens.push({ aid: a.id, nome: a.n, g, origem: "tabela", pg: Object.fromEntries(NUT.filter(k => a[k] != null).map(k => [k, a[k] / 100])) }); pintar(); }))).catch(() => busca.replaceChildren(h("p", { class: "rot" }, "Não foi possível carregar a tabela de alimentos.")));
}
