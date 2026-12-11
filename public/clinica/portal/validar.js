// CORPUS CONNECT · Conferência pública de um pedido de exames emitido pelo sistema
// O código vem no fim do endereço (depois do #), que não chega ao servidor nos registros de acesso.
// Mostra só o necessário para conferir: quem emitiu, quando, as iniciais do paciente e os exames.
import { api, h, ic, dataBR, dataHoraBR } from "/clinica/portal/nucleo.js";

const app = document.getElementById("app");
const SIT = { vigente: ["Documento válido", "etq-verde", "Este pedido foi emitido pela Clínica Corpus e é a versão mais recente."],
  substituido: ["Válido, mas substituído", "etq-amar", "O profissional emitiu uma versão mais nova deste pedido. Confira se você tem a mais recente."],
  cancelado: ["Cancelado", "etq-alerta", "Este pedido foi cancelado pelo profissional. Não deve ser usado."] };
const limpar = s => String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 10);

function tela(resultado) {
  const cod = h("input", { name: "codigo", maxlength: 11, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "XXXXX-XXXXX", "aria-label": "Código de verificação", valor: location.hash.slice(1) });
  cod.addEventListener("input", () => { const c = limpar(cod.value); cod.value = c.length > 5 ? c.slice(0, 5) + "-" + c.slice(5) : c; });
  const form = h("form", { class: "val-form" }, cod, h("button", { class: "bt bt-pri", type: "submit" }, ic("lupa"), "Conferir"));
  form.addEventListener("submit", e => { e.preventDefault(); const c = limpar(cod.value); if (c.length !== 10) return; location.hash = c.slice(0, 5) + "-" + c.slice(5); });
  app.replaceChildren(h("main", { class: "val" },
    h("a", { href: "/clinica/", class: "val-logo" }, h("img", { src: "/clinica/img/logo-corpus.svg", alt: "Clínica Corpus" })),
    h("section", { class: "card" },
      h("h1", {}, "Conferir documento"),
      h("p", { class: "rot" }, "Digite o código de verificação impresso no rodapé do pedido de exames, ou leia o QR com a câmera."),
      form, resultado || null),
    h("p", { class: "val-nota" }, "Esta conferência mostra apenas se o documento foi emitido pelo sistema da clínica. Não é assinatura digital ICP-Brasil. Em caso de dúvida, fale com a clínica pelo (31) 97169-4311.")));
}

async function conferir() {
  const c = limpar(location.hash.slice(1));
  if (c.length !== 10) return tela();
  tela(h("div", { class: "val-res" }, h("div", { class: "giro" })));
  let r;
  try { r = await api(`/validar/${c}`); } catch (e) { return tela(h("div", { class: "val-res erro" }, h("b", {}, e.status === 429 ? "Muitas consultas seguidas." : "Não foi possível conferir agora."), h("span", {}, "Tente de novo em instantes."))); }
  if (!r.valido) return tela(h("div", { class: "val-res erro" }, ic("alerta"), h("b", {}, "Código não encontrado"), h("span", {}, "Confira se digitou igual ao impresso. Se estiver certo, o documento não foi emitido por este sistema.")));
  const [rot, cor, txt] = SIT[r.situacao] || SIT.vigente;
  tela(h("div", { class: "val-res ok" },
    h("div", { class: "val-cab" }, h("span", { class: "etq " + cor }, rot), h("b", {}, r.codigo)),
    h("p", {}, txt),
    h("dl", { class: "reg-campos" },
      h("div", {}, h("dt", {}, "Documento"), h("dd", {}, r.documento)),
      h("div", {}, h("dt", {}, "Emitido em"), h("dd", {}, dataHoraBR(r.emitidoEm))),
      h("div", {}, h("dt", {}, "Data do pedido"), h("dd", {}, dataBR(r.dataPedido))),
      h("div", {}, h("dt", {}, "Profissional"), h("dd", {}, [r.profissional, r.especialidade, r.registro].filter(Boolean).join(" · "))),
      h("div", {}, h("dt", {}, "Paciente (iniciais)"), h("dd", {}, r.paciente || "–"))),
    r.exames.length ? [h("h2", {}, `${r.exames.length} exame${r.exames.length === 1 ? "" : "s"} solicitado${r.exames.length === 1 ? "" : "s"}`), h("ol", { class: "val-ex" }, r.exames.map(e => h("li", {}, e)))] : null,
    r.avaliacoes?.length ? [h("h2", {}, "Avaliações no consultório"), h("p", {}, r.avaliacoes.join(" · "))] : null));
}
addEventListener("hashchange", conferir);
conferir();
