// CORPUS CONNECT · Lembretes de retorno, água e metas (profissional liga por paciente; paciente pode silenciar)
import { api, h, ic, dataBR, toast, card, msg } from "/clinica/portal/nucleo.js";

const TIPO = { retorno: "retorno", agua: "água", metas: "metas" };
export async function cardLembretesCuidado(pid) {
  const d = await api("/prof/lembretes-cuidado/" + encodeURIComponent(pid)), aviso = h("div"), est = h("p", { class: "rot" });
  const ch = k => h("input", { type: "checkbox", checked: d[k] }), agua = ch("agua"), metas = ch("metas"), retorno = ch("retorno");
  const dias = h("select", { class: "ctl-xs", "aria-label": "Dias até o retorno" }, [...new Set([15, 30, 45, 60, 90, 180, d.dias])].sort((a, b) => a - b).map(n => h("option", { value: n, selected: n === d.dias }, `${n} dias`)));
  const salvar = async () => {
    msg(aviso, "");
    try { await api("/prof/lembretes-cuidado/" + encodeURIComponent(pid), { metodo: "PUT", dados: { agua: agua.checked, metas: metas.checked, retorno: retorno.checked, dias: Number(dias.value) } }); Object.assign(d, { agua: agua.checked, metas: metas.checked, retorno: retorno.checked, dias: Number(dias.value) }); toast("Lembretes salvos."); }
    catch (e) { agua.checked = d.agua; metas.checked = d.metas; retorno.checked = d.retorno; msg(aviso, e.message); }
  };
  [agua, metas, retorno, dias].forEach(x => x.addEventListener("change", salvar));
  est.textContent = d.silenciado ? "O paciente silenciou estes lembretes na área dele." : d.enviados.length ? "Últimos envios: " + d.enviados.map(e => `${TIPO[e.tipo] || e.tipo} em ${dataBR(e.dia)}`).join(", ") + "." : "Nenhum lembrete enviado ainda.";
  return card("Lembretes automáticos", "sino", h("div", { class: "nx-lemb" }, aviso,
    h("label", { class: "check" }, retorno, h("span", {}, "Retorno: avisar quando passar do prazo e não houver consulta marcada")), h("label", { class: "nx-prazo" }, "Prazo do retorno", dias),
    h("label", { class: "check" }, agua, h("span", {}, "Água: avisar quando o registro do dia anterior ficar abaixo da meta")),
    h("label", { class: "check" }, metas, h("span", {}, "Metas: avisar quando ficar 3 dias sem marcar nada")),
    est, h("p", { class: "rot" }, "O aviso aparece na área do paciente. Pelo WhatsApp, só sai com a integração da clínica ligada e com a autorização dele.")));
}
export async function cardSilenciarCuidado() {
  let d; try { d = await api("/paciente/lembretes-cuidado"); } catch { return null; }
  if (!d?.lembretes?.length) return null;
  const liga = h("input", { type: "checkbox", checked: !d.silenciado });
  liga.addEventListener("change", async () => { try { await api("/paciente/lembretes-cuidado", { metodo: "PUT", dados: { silenciar: !liga.checked } }); toast(liga.checked ? "Lembretes ligados." : "Lembretes silenciados."); } catch (e) { liga.checked = !liga.checked; toast(e.message, true); } });
  return card("Lembretes do seu acompanhamento", "sino", h("div", {}, h("ul", { class: "nx-just" }, d.lembretes.map(l => h("li", {}, `${l.profissional}: ${[l.retorno && "retorno", l.agua && "água", l.metas && "metas"].filter(Boolean).join(", ")}`))),
    h("label", { class: "check" }, liga, h("span", {}, "Quero receber estes lembretes"))));
}
