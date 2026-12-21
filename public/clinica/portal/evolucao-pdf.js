// CORPUS CONNECT · Relatório de evolução corporal (duas avaliações lado a lado e gráficos do período)
import { h, ic, dataBR, numBR, modal, campo, grafico, toast } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { ROT_MEDIDAS, imprimir } from "/clinica/portal/nutri-ver.js";

const nv = v => C.n(v);
const RES = [["imc", "IMC", "kg/m²", 1], ["gordura", "Gordura corporal", "%", 1], ["massaMagra", "Massa magra", "kg", 1], ["massaGorda", "Massa gorda", "kg", 1], ["rcq", "Relação cintura/quadril", "", 2], ["rce", "Relação cintura/altura", "", 2]];
function linhas(a, b) {
  const l = (rot, un, x, y, c) => x == null && y == null ? null : { rot, un, x: C.arred(x, c), y: C.arred(y, c), d: x != null && y != null ? C.arred(y - x, c) : null };
  const med = k => l(ROT_MEDIDAS[k][0], ROT_MEDIDAS[k][1], nv(a.conteudo.medidas?.[k]), nv(b.conteudo.medidas?.[k]), 1), ks = Object.keys(ROT_MEDIDAS).filter(k => k !== "altura" && k !== "bio_impedancia");
  return [["Composição corporal", [med("peso"), ...RES.map(([k, r, u, c]) => l(r, u, nv(a.conteudo.resultados?.[k]), nv(b.conteudo.resultados?.[k]), c))]],
    ["Circunferências", ks.filter(k => k !== "peso" && !k.startsWith("bio_")).map(med)], ["Bioimpedância", ks.filter(k => k.startsWith("bio_")).map(med)],
    ["Dobras cutâneas", Object.entries(C.DOBRAS).map(([k, r]) => l(r, "mm", nv(a.conteudo.dobras?.[k]), nv(b.conteudo.dobras?.[k]), 1))]].map(([t, x]) => [t, x.filter(Boolean)]).filter(([, x]) => x.length);
}
const sinal = d => d == null ? "–" : `${d > 0 ? "+" : ""}${numBR(d)}`;
function folha(ord, a, b, fotos, obs) {
  const no = ord.filter(i => i.data >= a.data && i.data <= b.data), pts = no.map(i => ({ data: i.data, peso: nv(i.conteudo.medidas?.peso), gordura: C.arred(nv(i.conteudo.resultados?.gordura), 1), massaMagra: C.arred(nv(i.conteudo.resultados?.massaMagra), 1), cintura: nv(i.conteudo.medidas?.cintura) }));
  const g = (k, t, un) => { const x = grafico(pts, k, un); return x ? h("div", {}, h("small", {}, t), x) : null; };
  const prot = [a, b].map(x => x.conteudo.resultados?.fonteGordura || x.conteudo.protocolo || "");
  const dias = Math.round((Date.parse(b.data) - Date.parse(a.data)) / 864e5);
  return h("div", { class: "nv nx-evol" }, h("p", { class: "nv-nota" }, `De ${dataBR(a.data)} a ${dataBR(b.data)} · ${dias} dias · ${no.length} avaliações`),
    h("div", { class: "nv-hist" }, g("peso", "Peso (kg)", "kg"), g("gordura", "Gordura corporal (%)", "%"), g("massaMagra", "Massa magra (kg)", "kg"), g("cintura", "Cintura (cm)", "cm")),
    fotos.length ? [h("h4", { class: "nv-sub" }, "Fotos"), h("div", { class: "nx-pares" }, fotos.map(([rot, u1, u2]) => h("div", {}, h("b", {}, rot), h("div", { class: "cmp-fotos" }, [[u1, a], [u2, b]].map(([u, x]) => h("figure", {}, h("div", { class: "cmp-img" }, h("img", { src: u, alt: "" })), h("figcaption", {}, dataBR(x.data))))))))] : null,
    h("table", { class: "tabela nv-tab nx-comp" }, h("thead", {}, h("tr", {}, h("th", {}, "Medida"), h("th", { class: "num" }, dataBR(a.data)), h("th", { class: "num" }, dataBR(b.data)), h("th", { class: "num" }, "Diferença"))),
      linhas(a, b).map(([t, l]) => h("tbody", {}, h("tr", { class: "nx-gr" }, h("th", { colspan: 4 }, t)), l.map(x => h("tr", {}, h("td", {}, x.rot, x.un ? ` (${x.un})` : ""), h("td", { class: "num" }, numBR(x.x)), h("td", { class: "num" }, numBR(x.y)), h("td", { class: "num" }, sinal(x.d))))))),
    prot[0] && prot[1] && prot[0] !== prot[1] ? h("p", { class: "nv-nota" }, `O percentual de gordura foi medido por métodos diferentes (${prot[0]} e ${prot[1]}). A diferença entre eles não é comparável diretamente.`) : null,
    obs ? [h("h4", { class: "nv-sub" }, "Comentário do profissional"), h("p", { class: "nv-texto" }, obs)] : null,
    h("p", { class: "nv-nota" }, "Variações pequenas podem vir de hidratação, horário e técnica de medida. A leitura do conjunto é feita pelo profissional."));
}
export function botaoEvolucaoPDF(l, { paciente, prof, urlFoto }) {
  return h("button", { type: "button", class: "bt bt-sec bt-sm mb", onclick: () => {
    const ord = [...l].sort((x, y) => String(x.data).localeCompare(String(y.data)) || String(x.criadoEm || "").localeCompare(String(y.criadoEm || "")));
    const sel = ini => h("select", {}, ord.map((x, i) => h("option", { value: i, selected: i === ini }, `${dataBR(x.data)} · ${x.titulo}`))), s1 = sel(0), s2 = sel(ord.length - 1);
    const temFoto = ord.some(i => Object.values(i.conteudo.fotos || {}).some(Boolean)), fo = h("input", { type: "checkbox" }), obs = h("textarea", { rows: 3, maxlength: 1500, placeholder: "Opcional. Ex.: boa preservação de massa magra no período." }), previa = h("div", { class: "nx-previa" });
    const par = () => { const i = Number(s1.value), j = Number(s2.value); return i === j ? null : [ord[Math.min(i, j)], ord[Math.max(i, j)]]; };
    const pintar = () => { const p = par(); previa.replaceChildren(p ? folha(ord, p[0], p[1], [], "") : h("p", { class: "rot" }, "Escolha duas avaliações diferentes.")); };
    s1.addEventListener("change", pintar); s2.addEventListener("change", pintar);
    modal("Relatório de evolução corporal", "Compare duas avaliações e gere o PDF com a marca da clínica.", h("div", {}, h("div", { class: "g2" }, campo("De", s1), campo("Até", s2)), campo("Comentário no relatório", obs), temFoto ? h("label", { class: "check" }, fo, h("span", {}, "Incluir as fotos das duas datas no PDF")) : null, previa,
      h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-pri", onclick: async () => {
        const p = par(); if (!p) return toast("Escolha duas avaliações diferentes.", true);
        const fotos = []; if (fo.checked) for (const [k, r] of [["frente", "Frente"], ["lado", "Lado"], ["costas", "Costas"]]) { const [x, y] = p.map(i => i.conteudo.fotos?.[k]); if (x && y) try { fotos.push([r, await urlFoto(x), await urlFoto(y)]); } catch { toast("Uma das fotos não abriu e ficou fora do relatório.", true); } }
        imprimir({ titulo: "Evolução corporal", paciente, profissional: prof?.nome, registro: prof?.registro, data: p[1].data, corpo: folha(ord, p[0], p[1], fotos, obs.value.trim()) });
      } }, ic("baixar"), "Gerar PDF"))), { largo: true });
    pintar();
  } }, ic("baixar"), "Relatório de evolução (PDF)");
}
