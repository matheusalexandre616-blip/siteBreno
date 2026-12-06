// CORPUS CONNECT · Área do paciente: "Meu plano" (o que os profissionais liberaram) e diário alimentar
import { api, h, ic, dataBR, numBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, valores, vazio, cabecalho, card } from "/clinica/portal/nucleo.js";
import { TIPOS, REFEICOES, verItem, imprimir, itemDiario } from "/clinica/portal/nutri-ver.js";

const ORDEM = ["plano", "metas", "orientacao", "prescricao", "pedido_exames", "avaliacao", "exames"];

export async function telaPlano(el, EU) {
  const { itens } = await api("/paciente/plano");
  const grupos = ORDEM.map(k => [k, itens.filter(i => i.tipo === k)]).filter(([, l]) => l.length);
  const destaque = itens.find(i => i.tipo === "plano");
  const abrirItem = i => {
    const corpo = h("div", {}, h("p", { class: "rot mb" }, `${i.profissional}${i.registro ? " · " + i.registro : ""} · ${dataBR(i.data)}`), verItem(i.tipo, i.conteudo, { paciente: true }),
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", onclick: () => imprimir({ titulo: i.titulo, paciente: EU?.nome, profissional: i.profissional, registro: i.registro, data: i.data, corpo: verItem(i.tipo, i.conteudo, { paciente: true }) }) }, ic("baixar"), "Imprimir ou salvar PDF")));
    modal(i.titulo, TIPOS[i.tipo]?.nome || "", corpo, { largo: true });
  };
  el.replaceChildren(
    cabecalho("Meu plano", "Plano alimentar, metas, orientações e prescrições que os seus profissionais liberaram para você."),
    destaque ? h("section", { class: "card mb plano-destaque" },
      h("div", { class: "card-t" }, ic("clipboard"), h("h3", {}, destaque.titulo), h("div", { class: "acao" }, h("button", { class: "bt bt-lin bt-sm", onclick: () => abrirItem(destaque) }, ic("baixar"), "Imprimir"))),
      h("p", { class: "rot mb" }, `${destaque.profissional} · atualizado em ${dataBR(destaque.data)}`), verItem("plano", destaque.conteudo, { paciente: true })) : null,
    grupos.length ? h("div", { class: "grade g-2" }, grupos.map(([k, l]) => card(TIPOS[k].nome, TIPOS[k].icone, h("ul", { class: "lista" }, l.map(i => h("li", {}, h("button", { type: "button", class: "item branco item-bt", onclick: () => abrirItem(i) },
      h("div", { class: "corpo" }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(i.data)), h("span", {}, i.profissional))), ic("setad")))))))) :
      card(null, null, vazio("clipboard", "Nada liberado ainda", "Depois da consulta, o seu plano alimentar, metas e orientações aparecem aqui quando o profissional liberar.")),
    h("p", { class: "rot", style: null }, "Siga sempre as orientações do seu profissional. Em caso de dúvida ou mal-estar, fale com a clínica."));
}

export async function telaDiario(el) {
  const { diario } = await api("/paciente/diario");
  const dias = [...new Set(diario.map(x => x.data))];
  const aguaDia = dia => diario.filter(x => x.data === dia).reduce((t, x) => t + (x.agua || 0), 0);
  const recarregar = () => telaDiario(el);
  const remover = x => async () => { if (!await confirmar("Apagar registro?", "Ele sai do seu diário e da visão do profissional.", "Apagar", true)) return; try { await api(`/paciente/diario/${x.id}/remover`, { metodo: "POST", dados: {} }); toast("Registro apagado."); recarregar(); } catch (e) { toast(e.message, true); } };
  const hojeAgua = aguaDia(hoje());
  el.replaceChildren(
    cabecalho("Diário alimentar", "Registre as suas refeições com foto e a água do dia. Os profissionais que atendem você acompanham e podem deixar um retorno.",
      h("button", { class: "bt bt-pri", onclick: () => novoRegistro(recarregar) }, ic("mais"), "Registrar refeição")),
    h("section", { class: "card mb agua-card" }, h("div", { class: "agua-l" }, h("span", { class: "ferr-ic c-azul" }, ic("info")), h("div", {}, h("small", {}, "Água hoje"), h("b", {}, `${numBR((hojeAgua / 1000).toFixed(2).replace(/0$/, ""))} L`))),
      h("div", { class: "agua-bts" }, [200, 300, 500].map(ml => h("button", { class: "bt bt-sec bt-sm", onclick: async ev => { try { await enviando(ev.currentTarget, () => api("/paciente/diario", { metodo: "POST", dados: { data: hoje(), hora: horaAgora(), refeicao: "outro", agua: ml } })); toast(`+${ml} ml registrados.`); recarregar(); } catch (e) { toast(e.message, true); } } }, `+${ml} ml`)))),
    dias.length ? dias.map(dia => h("div", { class: "diario-dia" }, h("h4", { class: "rot" }, `${dia === hoje() ? "Hoje" : dataBR(dia)}${aguaDia(dia) ? ` · água ${numBR(aguaDia(dia))} ml` : ""}`),
      h("ul", { class: "lista" }, diario.filter(x => x.data === dia).map(x => itemDiario(x, { remover: remover(x) })))))
      : card(null, null, vazio("clipboard", "Seu diário está vazio", "Toque em \"Registrar refeição\" e conte o que comeu. Uma foto do prato ajuda bastante.")));
}
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" });

function novoRegistro(depois) {
  const aviso = h("div");
  const arq = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
  const prev = h("div", { class: "diario-prev" });
  let blob = null;
  arq.addEventListener("change", async () => {
    const f = arq.files[0]; if (!f) return;
    try { blob = await reduzir(f, 1080); prev.replaceChildren(h("img", { src: URL.createObjectURL(blob), alt: "Prévia da foto" }), h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => { blob = null; arq.value = ""; prev.replaceChildren(); } }, "Tirar foto")); }
    catch (e) { msg(aviso, e.message); }
  });
  const hr = new Date().getHours();
  const sugerida = hr < 9 ? "cafe" : hr < 11 ? "lanche_manha" : hr < 15 ? "almoco" : hr < 18 ? "lanche_tarde" : hr < 21 ? "jantar" : "ceia";
  const f = h("form", {}, aviso,
    h("div", { class: "g3" }, campo("Refeição", h("select", { name: "refeicao" }, Object.entries(REFEICOES).map(([k, r]) => h("option", { value: k, selected: k === sugerida }, r)))),
      campo("Dia", h("input", { type: "date", name: "data", required: true, valor: hoje(), max: hoje(), min: somaDias(hoje(), -30) })), campo("Horário", h("input", { type: "time", name: "hora", valor: horaAgora() }))),
    campo("O que você comeu?", h("textarea", { name: "texto", rows: 3, maxlength: 1500, placeholder: "Ex.: arroz, feijão, frango grelhado e salada." })),
    h("div", { class: "foto-campo" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => arq.click() }, ic("subir"), "Adicionar foto do prato"), arq, prev),
    h("div", { class: "g2" }, campo("Água nesta refeição (ml, opcional)", h("input", { name: "agua", inputmode: "numeric", placeholder: "Ex.: 300" })),
      campo("Como se sentiu? (opcional)", h("select", { name: "sensacao" }, ["", "Com muita fome", "Satisfeito", "Cheio demais", "Comi com pressa", "Comi com calma"].map(v => h("option", { value: v }, v || "Escolha"))))),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Salvar no diário")));
  const m = modal("Registrar refeição", "Só você e os profissionais que atendem você veem o diário.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); msg(aviso, "");
    const d = valores(f);
    try {
      await enviando(f.querySelector("[type=submit]"), async () => {
        const { id } = await api("/paciente/diario", { metodo: "POST", dados: { refeicao: d.refeicao, data: d.data, hora: d.hora, texto: d.texto, agua: d.agua ? Number(String(d.agua).replace(/\D/g, "")) : null, sensacao: d.sensacao, temFoto: Boolean(blob) } });
        if (blob) await api(`/paciente/diario/${id}/foto`, { metodo: "PUT", corpo: blob, headers: { "content-type": blob.type } });
      });
      m.fechar(); toast("Registro salvo."); depois();
    } catch (err) { if (err.status === 401) return location.replace("/clinica/paciente/login/?sessao=1"); msg(aviso, err.message); }
  });
}
async function reduzir(arq, lado) {
  if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) throw new Error("Escolha uma imagem JPG, PNG ou WEBP.");
  const bmp = await createImageBitmap(arq).catch(() => null);
  if (!bmp) throw new Error("Não foi possível ler a imagem.");
  const esc = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * esc); cv.height = Math.round(bmp.height * esc);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  for (const q of [0.82, 0.7, 0.55]) { const b = await new Promise(r => cv.toBlob(r, "image/jpeg", q)); if (b && b.size <= 580 * 1024) return b; }
  throw new Error("Não foi possível preparar a foto. Tente outra imagem.");
}
