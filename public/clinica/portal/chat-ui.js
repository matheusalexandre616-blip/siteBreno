// CORPUS CONNECT · Chat direto paciente ↔ profissional (texto e foto, com status de leitura)
// Cada conversa é só entre o paciente e UM profissional. A administração não lê. O servidor confere o
// vínculo em toda chamada e registra envio e leitura na auditoria (sem o conteúdo).
import { api, h, ic, foto, iniciais, dataBR, hoje, toast, enviando, vazio } from "/clinica/portal/nucleo.js";
import { reduzir } from "/clinica/portal/paciente-nutri.js";

const API_FOTO = "/clinica/api/portal";
const horaDe = iso => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" });
const diaDe = iso => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
const rotDia = d => d === hoje() ? "Hoje" : dataBR(d);
const POLL = 12e3;

// papel: "paciente" (fala com profissionais) ou "prof" (fala com pacientes)
export async function telaChat(el, args = [], { papel = "paciente", contadores, novaConversa } = {}) {
  const base = papel === "paciente" ? "/paciente/chat" : "/prof/chat";
  const { conversas, naoLidas } = await api(base);
  contadores?.(naoLidas);
  if (args[0] && args[0] !== "lista") return conversa(el, args[0], { papel, base, contadores });
  if (papel === "paciente" && conversas.length === 1 && !args.length) { history.replaceState(null, "", "#chat/" + conversas[0].id); return conversa(el, conversas[0].id, { papel, base, contadores }); }
  const av = c => papel === "paciente" ? (c.foto ? h("img", { class: "ch-av", src: foto(c.foto), alt: "" }) : h("span", { class: "ch-av av" }, iniciais(c.nome)))
    : c.foto ? h("img", { class: "ch-av", src: `${API_FOTO}/prof/pacientes/${encodeURIComponent(c.id)}/foto?v=${encodeURIComponent(c.foto)}`, alt: "" }) : h("span", { class: "ch-av av" }, iniciais(c.nome));
  el.replaceChildren(
    papel === "prof" ? h("div", { class: "cab" }, h("div", {}, h("h2", {}, "Chat com pacientes"), h("p", {}, "Conversas privadas com os pacientes que você atende. Só você e o paciente leem.")),
      novaConversa ? h("div", { class: "acoes" }, h("button", { class: "bt bt-pri", onclick: novaConversa }, ic("mais"), "Nova conversa")) : null)
      : h("p", { class: "rot app-intro" }, "Converse com os profissionais que atendem você. Para urgências, ligue 192 ou procure um pronto atendimento."),
    conversas.length ? h("ul", { class: "ch-lista" }, conversas.map(c => h("li", {}, h("a", { href: "#chat/" + c.id, class: "ch-conv" + (c.naoLidas ? " nova" : "") },
      av(c), h("span", { class: "ch-conv-tx" }, h("b", {}, c.nome), h("small", {}, c.ultima ? `${c.ultima.minha ? "Você: " : ""}${c.ultima.texto}` : c.especialidade || "Toque para conversar")),
      h("span", { class: "ch-conv-d" }, c.ultima ? h("small", {}, diaDe(c.ultima.em) === hoje() ? horaDe(c.ultima.em) : dataBR(diaDe(c.ultima.em)).slice(0, 5)) : null,
        c.naoLidas ? h("span", { class: "ch-badge" }, String(c.naoLidas)) : null)))))
      : h("section", { class: "card" }, vazio("chat", papel === "paciente" ? "Nenhum profissional para conversar ainda" : "Nenhuma conversa ainda",
        papel === "paciente" ? "Depois do seu primeiro agendamento, o chat com o profissional fica disponível aqui." : "Quando um paciente escrever, a conversa aparece aqui.")));
}

async function conversa(el, outro, { papel, base, contadores }) {
  const url = `${base}/${encodeURIComponent(outro)}`;
  let dados;
  try { dados = await api(url); } catch (e) { if (e.status === 403) { el.replaceChildren(h("section", { class: "card" }, vazio("escudo", "Conversa indisponível", e.message, h("a", { class: "bt bt-sec bt-sm", href: "#chat/lista" }, "Voltar")))); return; } throw e; }
  const quem = papel === "paciente" ? dados.profissional : dados.paciente;
  const lista = h("div", { class: "ch-msgs", role: "log", "aria-live": "polite", "aria-label": "Mensagens" });
  let assinatura = "";
  const pinta = (msgs, rolar) => {
    const ass = msgs.map(m => m.id + (m.lida || "")).join();
    if (ass === assinatura) return; assinatura = ass;
    const perto = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80;
    let dia = "";
    const nos = [];
    for (const m of msgs) {
      const d = diaDe(m.em); if (d !== dia) { dia = d; nos.push(h("div", { class: "ch-dia" }, h("span", {}, rotDia(d)))); }
      nos.push(h("div", { class: "ch-msg" + (m.minha ? " minha" : "") },
        m.foto ? h("a", { class: "ch-foto", href: `${API_FOTO}${base}/foto/${m.id}`, target: "_blank", rel: "noopener" }, h("img", { src: `${API_FOTO}${base}/foto/${m.id}`, alt: "Foto enviada", loading: "lazy" })) : null,
        m.texto ? h("p", {}, m.texto) : null,
        h("small", {}, horaDe(m.em), m.minha ? h("span", { class: "ch-st" + (m.lida ? " lida" : "") }, m.lida ? ` · Lida ${diaDe(m.lida) === hoje() ? "às " + horaDe(m.lida) : "em " + dataBR(diaDe(m.lida))}` : " · Enviada") : null)));
    }
    lista.replaceChildren(...(nos.length ? nos : [h("div", { class: "ch-vazio" }, h("p", {}, papel === "paciente" ? `Escreva a sua dúvida para ${quem.nome.split(" ")[0]}. A resposta chega aqui e também no aviso do sino.` : "Nenhuma mensagem ainda."))]));
    if (rolar || perto) lista.scrollTop = lista.scrollHeight;
  };
  // composição
  const texto = h("textarea", { rows: 1, maxlength: 2000, placeholder: "Escreva uma mensagem", "aria-label": "Mensagem" });
  texto.addEventListener("input", () => { texto.style.height = "auto"; texto.style.height = Math.min(140, texto.scrollHeight) + "px"; });
  const arq = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
  const prev = h("div", { class: "ch-prev", hidden: true });
  let blob = null;
  arq.addEventListener("change", async () => {
    const f = arq.files[0]; if (!f) return;
    try { blob = await reduzir(f, 1280); prev.hidden = false; prev.replaceChildren(h("img", { src: URL.createObjectURL(blob), alt: "Prévia" }), h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => { blob = null; arq.value = ""; prev.hidden = true; prev.replaceChildren(); } }, ic("x"), "Remover")); }
    catch (e) { toast(e.message, true); }
  });
  const enviar = h("button", { type: "submit", class: "bt bt-pri bt-icone", "aria-label": "Enviar" }, ic("setad"));
  const form = h("form", { class: "ch-compor", onsubmit: async e => {
    e.preventDefault();
    const t = texto.value.trim(); if (!t && !blob) return texto.focus();
    await enviando(enviar, async () => {
      try {
        const { id } = await api(url, { metodo: "POST", dados: { texto: t, temFoto: Boolean(blob) } });
        if (blob) await api(`${base}/foto/${id}`, { metodo: "PUT", corpo: blob, headers: { "content-type": blob.type } });
        texto.value = ""; texto.style.height = "auto"; blob = null; arq.value = ""; prev.hidden = true; prev.replaceChildren();
        await atualizar(true);
      } catch (er) { toast(er.message, true); }
    });
  } }, h("button", { type: "button", class: "bt bt-ghost bt-icone", "aria-label": "Anexar foto", onclick: () => arq.click() }, ic("subir")), arq, texto, enviar);
  texto.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(min-width:1021px)").matches) { e.preventDefault(); form.requestSubmit(); } });
  const avatar = papel === "paciente" && quem.foto ? h("img", { class: "ch-av", src: foto(quem.foto), alt: "" }) : h("span", { class: "ch-av av" }, iniciais(quem.nome));
  el.replaceChildren(h("section", { class: "ch-tela" },
    h("header", { class: "ch-topo" }, h("a", { class: "bt bt-ghost bt-icone", href: "#chat/lista", "aria-label": "Voltar às conversas" }, ic("seta")), avatar,
      h("div", {}, h("b", {}, quem.nome), h("small", {}, papel === "paciente" ? quem.especialidade || "" : "Conversa privada"))),
    lista, prev, form,
    h("p", { class: "ch-nota" }, papel === "paciente" ? "Conversa privada com o seu profissional. Não use para urgências." : "Registro clínico complementar: as conversas ficam guardadas e o paciente pode exportar.")));
  pinta(dados.mensagens, true);
  api(base).then(r => contadores?.(r.naoLidas)).catch(() => {});
  async function atualizar(rolar) {
    try { const d = await api(url); pinta(d.mensagens, rolar); const r = await api(base); contadores?.(r.naoLidas); } catch { /* sem conexão: tenta no próximo ciclo */ }
  }
  const t = setInterval(() => { if (!el.isConnected || !lista.isConnected) return clearInterval(t); if (document.visibilityState === "visible") atualizar(false); }, POLL);
  if (matchMedia("(min-width:1021px)").matches) texto.focus();
}
