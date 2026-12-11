// CORPUS CONNECT · Pedido de exames impresso (ou salvo em PDF pelo navegador)
// Folha A4 com cabeçalho da clínica, dados do paciente, exames numerados, indicação clínica, preparo,
// local e data, assinatura do profissional (imagem enviada por ele no perfil) e, no rodapé, o código de
// verificação com QR. O código é registrado no servidor na hora da emissão e pode ser conferido por
// qualquer pessoa em /clinica/validar/. Não é assinatura digital ICP-Brasil.
import { API, api, h, dataBR, idade, toast, ic, card, modal, enviando, confirmar } from "/clinica/portal/nucleo.js";
import qrcode from "/clinica/vendor/qrcode/qrcode.js";

const AVS = { antropometria: "Antropometria", bioimpedancia: "Bioimpedância", recordatorio: "Recordatório alimentar", questionario: "Questionário", fotos: "Fotos de acompanhamento" };
const SVG = "http://www.w3.org/2000/svg";
const extenso = iso => new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const horaBR = iso => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

// QR montado em SVG pelo DOM (sem innerHTML e sem estilo inline, por causa da CSP)
export function qrSvg(texto, px = 92) {
  const q = qrcode(0, "M"); q.addData(texto); q.make();
  const n = q.getModuleCount(), svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `-2 -2 ${n + 4} ${n + 4}`); svg.setAttribute("width", px); svg.setAttribute("height", px);
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "QR do código de verificação");
  const fundo = document.createElementNS(SVG, "rect");
  fundo.setAttribute("x", -2); fundo.setAttribute("y", -2); fundo.setAttribute("width", n + 4); fundo.setAttribute("height", n + 4); fundo.setAttribute("fill", "#fff"); svg.append(fundo);
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  const p = document.createElementNS(SVG, "path"); p.setAttribute("d", d); p.setAttribute("fill", "#0A1F4D"); svg.append(p);
  return svg;
}

async function imagemAssinatura(caminho) {
  const portal = location.pathname.match(/^\/clinica\/(paciente|profissional|admin)\//)?.[1];
  try {
    const r = await fetch(API + caminho, { credentials: "same-origin", cache: "no-store", headers: portal ? { "x-corpus-portal": portal } : {} });
    if (!r.ok) return null;
    return URL.createObjectURL(await r.blob());
  } catch { return null; }
}
const carregada = img => img.complete ? Promise.resolve() : new Promise(ok => { img.onload = ok; img.onerror = ok; setTimeout(ok, 3000); });

// monta a folha e chama a impressão
export function folhaPedido({ c, titulo, data, paciente = {}, profissional = {}, assinaturaUrl, emissao }) {
  const exames = [...(c.exames || []), ...String(c.outros || "").split("\n").map(x => x.trim()).filter(Boolean)];
  const url = emissao ? `${location.origin}/clinica/validar/#${emissao.codigo}` : "";
  const assImg = assinaturaUrl ? h("img", { class: "fp-ass-img", src: assinaturaUrl, alt: "Assinatura" }) : null;
  const folha = h("div", { class: "folha-impressao folha-pedido" },
    h("header", {}, h("img", { src: "/clinica/img/logo-corpus.svg", alt: "Clínica Corpus" }),
      h("div", {}, h("b", {}, "Clínica Corpus · Nutrição Avançada"), h("span", {}, "Rua Doutor Chassim, 395 · Centro · Sete Lagoas/MG · (31) 97169-4311")),
      emissao ? h("div", { class: "fp-cod" }, h("small", {}, "Código de verificação"), h("b", {}, emissao.codigo)) : h("div", { class: "fp-cod fp-rasc" }, h("b", {}, "Rascunho"), h("small", {}, "sem código de verificação"))),
    h("h1", {}, "Solicitação de exames"),
    titulo && !/^pedido de exames$/i.test(titulo) ? h("p", { class: "fp-tit" }, titulo) : null,
    h("dl", { class: "fp-pac" },
      h("div", {}, h("dt", {}, "Paciente"), h("dd", {}, paciente.nome || "–")),
      paciente.nascimento ? h("div", {}, h("dt", {}, "Nascimento"), h("dd", {}, `${dataBR(paciente.nascimento)}${idade(paciente.nascimento) ? " · " + idade(paciente.nascimento) : ""}`)) : null,
      h("div", {}, h("dt", {}, "Data do pedido"), h("dd", {}, dataBR(data)))),
    exames.length ? [h("p", { class: "fp-sol" }, `Solicito, para o(a) paciente acima, a realização do${exames.length === 1 ? " exame" : "s exames"} a seguir:`),
      h("ol", { class: "fp-ex" + (exames.length > 8 ? " duas" : "") }, exames.map(e => h("li", {}, e)))] : null,
    (c.avaliacoes || []).length ? h("section", { class: "fp-bloco" }, h("h2", {}, "Avaliações no consultório"), h("p", {}, c.avaliacoes.map(a => AVS[a] || a).join(" · "))) : null,
    c.justificativa ? h("section", { class: "fp-bloco" }, h("h2", {}, "Indicação clínica"), h("p", { class: "pre" }, c.justificativa)) : null,
    c.jejum || c.preparo || c.prazo ? h("section", { class: "fp-bloco" }, h("h2", {}, "Preparo"),
      c.jejum ? h("p", {}, h("b", {}, c.jejum)) : null, c.preparo ? h("p", { class: "pre" }, c.preparo) : null, c.prazo ? h("p", {}, `Realizar até ${dataBR(c.prazo)}.`) : null) : null,
    h("p", { class: "fp-local" }, `Sete Lagoas/MG, ${extenso(data || new Date().toISOString())}.`),
    h("div", { class: "fp-ass" }, assImg || h("span", { class: "fp-ass-vazio" }), h("i"), h("b", {}, profissional.nome || ""),
      profissional.especialidade ? h("span", {}, profissional.especialidade) : null, profissional.registro ? h("span", {}, profissional.registro) : null),
    h("footer", { class: "fp-rod" },
      emissao ? qrSvg(url) : null,
      h("div", {}, emissao ? [h("b", {}, `Código ${emissao.codigo}`), h("span", {}, `Emitido pelo Corpus Connect em ${horaBR(emissao.emitidoEm)}. Confira a autenticidade em ${location.host}/clinica/validar/ ou pelo QR.`)]
        : h("span", {}, "Rascunho: salve o pedido para gerar o código de verificação."),
        h("span", {}, "Documento de uso individual. Os resultados devem ser avaliados pelo profissional solicitante."))));
  document.querySelector(".folha-impressao")?.remove();
  document.body.append(folha); document.body.classList.add("imprimindo");
  const fim = () => { document.body.classList.remove("imprimindo"); folha.remove(); if (assinaturaUrl) URL.revokeObjectURL(assinaturaUrl); removeEventListener("afterprint", fim); };
  addEventListener("afterprint", fim);
  (assImg ? carregada(assImg) : Promise.resolve()).then(() => setTimeout(() => window.print(), 60));
  return folha;
}

// profissional: pedido salvo (id) gera código; sem id sai como rascunho
export async function imprimirPedidoProf({ id, c, titulo, data, pacienteNome, prof }) {
  try {
    const e = id ? await api(`/prof/exames/${id}/emitir`, { metodo: "POST", dados: {} }) : null;
    const ass = await imagemAssinatura("/prof/assinatura");
    return folhaPedido({ c, titulo, data, paciente: e?.paciente || { nome: pacienteNome }, profissional: e?.profissional || { nome: prof?.nome, registro: prof?.registro, especialidade: prof?.especialidade },
      assinaturaUrl: ass, emissao: e });
  } catch (err) { toast(err.message, true); }
}
// paciente: pedido liberado a ele
export async function imprimirPedidoPaciente(p) {
  try {
    const e = await api(`/paciente/exames/${p.id}/emitir`, { metodo: "POST", dados: {} });
    const ass = e.assinatura ? await imagemAssinatura(`/paciente/exames/${p.id}/assinatura`) : null;
    return folhaPedido({ c: p.conteudo || {}, titulo: p.titulo, data: p.data, paciente: e.paciente, profissional: e.profissional, assinaturaUrl: ass, emissao: e });
  } catch (err) { toast(err.message, true); }
}

// ---------- perfil do profissional: assinatura que sai nos pedidos impressos
async function enviarAssinatura(blob) {
  await api("/prof/assinatura", { metodo: "PUT", corpo: blob, headers: { "content-type": blob.type } });
}
// reduz a imagem (até 900 px de largura, PNG) quando passa do limite
async function ajustar(file) {
  if (file.size <= 300 * 1024 && /^image\/(png|jpeg)$/.test(file.type)) return file;
  const img = new Image(), u = URL.createObjectURL(file);
  await new Promise((ok, erro) => { img.onload = ok; img.onerror = () => erro(new Error("Não foi possível ler a imagem.")); img.src = u; });
  const esc = Math.min(1, 900 / img.naturalWidth), cv = document.createElement("canvas");
  cv.width = Math.round(img.naturalWidth * esc); cv.height = Math.round(img.naturalHeight * esc);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
  return new Promise(ok => cv.toBlob(ok, "image/png"));
}
function desenhar(depois) {
  const cv = h("canvas", { class: "ass-canvas", width: 900, height: 300, "aria-label": "Área para desenhar a assinatura" });
  const ctx = cv.getContext("2d"); ctx.lineWidth = 4.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0A1F4D";
  let ativo = false, usou = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.addEventListener("pointerdown", e => { ativo = true; usou = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); e.preventDefault(); });
  cv.addEventListener("pointermove", e => { if (!ativo) return; ctx.lineTo(...pos(e)); ctx.stroke(); e.preventDefault(); });
  const solta = () => { ativo = false; }; cv.addEventListener("pointerup", solta); cv.addEventListener("pointercancel", solta);
  const salvar = h("button", { class: "bt bt-pri", type: "button" }, ic("ok"), "Usar esta assinatura");
  const m = modal("Desenhar assinatura", "Assine com o dedo ou o mouse dentro do quadro.", h("div", {}, cv,
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-ghost", type: "button", onclick: () => { ctx.clearRect(0, 0, cv.width, cv.height); usou = false; } }, "Limpar"), salvar)), { largo: true });
  salvar.addEventListener("click", async ev => {
    if (!usou) return toast("Desenhe a assinatura antes de salvar.", true);
    const bt = ev.currentTarget;
    try { const blob = await new Promise(ok => cv.toBlob(ok, "image/png")); await enviando(bt, () => enviarAssinatura(blob)); m.fechar(); toast("Assinatura salva. Ela aparece nos pedidos impressos."); depois(); }
    catch (e) { toast(e.message, true); }
  });
}
export async function cardAssinatura() {
  const area = h("div", { class: "ass-area" });
  const pintar = async () => {
    const url = await imagemAssinatura("/prof/assinatura");
    const arq = h("input", { type: "file", accept: "image/png,image/jpeg", hidden: true });
    arq.addEventListener("change", async () => { const f = arq.files[0]; if (!f) return;
      try { await enviarAssinatura(await ajustar(f)); toast("Assinatura salva."); pintar(); } catch (e) { toast(e.message, true); } });
    area.replaceChildren(
      h("div", { class: "ass-prev" + (url ? "" : " vazia") }, url ? h("img", { src: url, alt: "Sua assinatura" }) : h("span", {}, "Nenhuma assinatura cadastrada")),
      h("p", { class: "rot" }, "Aparece acima do seu nome nos pedidos de exames em PDF. Use fundo branco ou transparente. Junto vai um código de verificação que qualquer laboratório confere em /clinica/validar/."),
      h("div", { class: "acoes" },
        h("button", { class: "bt bt-sec", type: "button", onclick: () => desenhar(pintar) }, ic("editar"), "Desenhar"),
        h("button", { class: "bt bt-lin", type: "button", onclick: () => arq.click() }, ic("subir"), "Enviar imagem"),
        url ? h("button", { class: "bt bt-ghost", type: "button", onclick: async () => { if (!await confirmar("Remover assinatura?", "Os próximos pedidos saem só com o seu nome e registro.", "Remover", true)) return; try { await api("/prof/assinatura", { metodo: "DELETE" }); pintar(); } catch (e) { toast(e.message, true); } } }, ic("x"), "Remover") : null),
      arq);
  };
  await pintar();
  return card("Assinatura nos documentos", "editar", area);
}
