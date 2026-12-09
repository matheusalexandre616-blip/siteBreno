// CORPUS CONNECT · Lembretes de refeição e água (área do paciente)
// Notificação no celular (Web Push) ou, como alternativa que funciona em qualquer aparelho,
// alarmes no calendário do celular (arquivo .ics com repetição diária).
import { api, h, ic, numBR, toast, enviando, campo, cabecalho, card, vazio, hoje } from "/clinica/portal/nucleo.js";

const SW = "/clinica/sw-lembretes.js", ESCOPO = "/clinica/paciente/";
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const suportaPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const nomeAparelho = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "Computador"; };
const chaveBytes = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const INTERVALOS = [[30, "30 min"], [45, "45 min"], [60, "1 hora"], [90, "1 h 30"], [120, "2 horas"], [150, "2 h 30"], [180, "3 horas"]];

// registra o service worker quando a área do paciente abre (necessário para receber notificações)
export function registrarLembretes() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(SW, { scope: ESCOPO }).catch(() => {});
}
async function inscricaoAtual() {
  if (!suportaPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration(ESCOPO); return reg ? reg.pushManager.getSubscription() : null;
}
async function ativarNeste(chavePublica) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? "As notificações estão bloqueadas para este site. Libere nas configurações do navegador e tente de novo." : "Permissão não concedida.");
  const reg = await navigator.serviceWorker.register(SW, { scope: ESCOPO }); await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(chavePublica) });
  const j = sub.toJSON();
  await api("/paciente/push/inscrever", { metodo: "POST", dados: { endpoint: j.endpoint, keys: j.keys, aparelho: nomeAparelho() } });
}

// calendário do celular: um evento diário por lembrete, com alarme na hora
function baixarIcs(cfg) {
  const itens = [...cfg.refeicoes.filter(r => r.ativo).map(r => [r.hora, r.nome, "Hora da sua refeição. Veja o seu plano na Área do Paciente."])];
  if (cfg.agua.ativo) { const [h1, m1] = cfg.agua.de.split(":").map(Number), [h2, m2] = cfg.agua.ate.split(":").map(Number);
    for (let t = h1 * 60 + m1; t <= h2 * 60 + m2; t += cfg.agua.intervalo) itens.push([`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`, "Beber água", `Meta do dia: ${numBR(cfg.agua.metaMl / 1000)} L.`]); }
  if (!itens.length) return toast("Ligue ao menos um lembrete.", true);
  const d = hoje().replace(/-/g, ""), agora = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const esc = s => String(s).replace(/[\\;,]/g, m => "\\" + m);
  const ev = itens.map(([hr, tit, desc], i) => ["BEGIN:VEVENT", `UID:corpus-lembrete-${d}-${i}@clinicacorpus`, `DTSTAMP:${agora}`, `DTSTART;TZID=America/Sao_Paulo:${d}T${hr.replace(":", "")}00`,
    "DURATION:PT5M", "RRULE:FREQ=DAILY", `SUMMARY:${esc(tit)}`, `DESCRIPTION:${esc(desc)}`, "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(tit)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"].join("\r\n"));
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clinica Corpus//Lembretes//PT", "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE", "TZID:America/Sao_Paulo", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:-0300", "TZOFFSETTO:-0300", "END:STANDARD", "END:VTIMEZONE", ...ev, "END:VCALENDAR"].join("\r\n");
  const a = h("a", { href: URL.createObjectURL(new Blob([ics], { type: "text/calendar" })), download: "lembretes-clinica-corpus.ics" }); document.body.append(a); a.click(); a.remove();
  toast("Arquivo gerado. Abra para adicionar os alarmes ao calendário do celular.");
}

export async function telaLembretes(el) {
  const d = await api("/paciente/lembretes");
  const cfg = { refeicoes: structuredClone(d.refeicoes), agua: { ...d.agua } };
  const sub = await inscricaoAtual().catch(() => null);
  const ativoAqui = Boolean(sub && d.aparelhos.length);
  const recarregar = () => telaLembretes(el);
  let sujo = false; const marca = () => { sujo = true; btSalvar.disabled = false; };

  // ---- este aparelho
  let blocoAparelho;
  if (!suportaPush() && ios() && !instalado()) blocoAparelho = h("div", { class: "lb-passos" },
    h("p", {}, h("b", {}, "No iPhone, as notificações funcionam com a Área do Paciente na Tela de Início:")),
    h("ol", {}, h("li", {}, "Toque em ", h("b", {}, "Compartilhar"), " (o quadrado com a seta) no Safari."), h("li", {}, "Escolha ", h("b", {}, "Adicionar à Tela de Início"), "."),
      h("li", {}, "Abra a Clínica Corpus pelo ícone novo, entre e volte aqui para ativar.")),
    h("p", { class: "rot" }, "Precisa do iOS 16.4 ou mais novo. Se preferir, use os alarmes no calendário, mais abaixo."));
  else if (!suportaPush()) blocoAparelho = h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Este navegador não recebe notificações. Use os alarmes no calendário, mais abaixo."));
  else blocoAparelho = h("div", { class: "lb-aparelho" },
    h("div", {}, h("b", {}, ativoAqui ? "Notificações ativas neste aparelho" : "Notificações desligadas neste aparelho"),
      h("small", { class: "rot" }, ativoAqui ? "Você recebe os lembretes nos horários escolhidos, mesmo com a página fechada." : "Ative para receber os lembretes mesmo com a página fechada.")),
    h("div", { class: "lb-bts" }, ativoAqui
      ? [h("button", { class: "bt bt-lin bt-sm", onclick: async ev => { try { const r = await enviando(ev.currentTarget, () => api("/paciente/push/teste", { metodo: "POST", dados: {} })); toast(r.enviados ? "Notificação de teste enviada." : "Não foi possível entregar. Tente desativar e ativar de novo.", !r.enviados); } catch (e) { toast(e.message, true); } } }, ic("sino"), "Testar"),
         h("button", { class: "bt bt-ghost bt-sm", onclick: async ev => { try { await enviando(ev.currentTarget, async () => { const j = sub.toJSON(); await sub.unsubscribe(); await api("/paciente/push/remover", { metodo: "POST", dados: { endpoint: j.endpoint } }); }); toast("Notificações desligadas neste aparelho."); recarregar(); } catch (e) { toast(e.message, true); } } }, "Desativar")]
      : h("button", { class: "bt bt-pri", onclick: async ev => { try { await enviando(ev.currentTarget, () => ativarNeste(d.chavePublica)); if (sujo) await salvar(); toast("Pronto! Notificações ativadas."); recarregar(); } catch (e) { toast(e.message, true); } } }, ic("sino"), "Ativar notificações")));

  // ---- refeições
  const listaRef = h("div", { class: "lb-refs" });
  function pintarRefs() {
    listaRef.replaceChildren(...cfg.refeicoes.map((r, i) => {
      const liga = h("input", { type: "checkbox", checked: r.ativo, "aria-label": "Lembrar " + r.nome, onchange: e => { r.ativo = e.target.checked; marca(); } });
      const hora = h("input", { type: "time", valor: r.hora, "aria-label": "Horário de " + r.nome, onchange: e => { if (e.target.value) { r.hora = e.target.value; marca(); } } });
      const nome = h("input", { maxlength: 60, valor: r.nome, "aria-label": "Nome", oninput: e => { r.nome = e.target.value; marca(); } });
      return h("div", { class: "lb-ref" }, h("label", { class: "lb-sw" }, liga, h("i")), nome, hora,
        h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover " + r.nome, onclick: () => { cfg.refeicoes.splice(i, 1); marca(); pintarRefs(); } }, ic("x")));
    }), cfg.refeicoes.length < 10 ? h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => { cfg.refeicoes.push({ nome: "Refeição", hora: "12:00", ativo: true }); marca(); pintarRefs(); } }, ic("mais"), "Adicionar horário") : null);
  }
  const usarPlano = d.plano.length ? h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: () => { cfg.refeicoes = d.plano.map(x => ({ ...x, ativo: true })); marca(); pintarRefs(); toast("Horários do seu plano aplicados. Salve para valer."); } }, ic("clipboard"), "Usar horários do meu plano") : null;

  // ---- água
  const aguaLiga = h("input", { type: "checkbox", checked: cfg.agua.ativo, "aria-label": "Lembrar de beber água", onchange: e => { cfg.agua.ativo = e.target.checked; marca(); } });
  const tempo = (k) => h("input", { type: "time", valor: cfg.agua[k], onchange: e => { if (e.target.value) { cfg.agua[k] = e.target.value; marca(); } } });
  const intervalo = h("select", { onchange: e => { cfg.agua.intervalo = Number(e.target.value); marca(); } }, INTERVALOS.map(([v, r]) => h("option", { value: v, selected: cfg.agua.intervalo === v }, r)));
  const meta = h("input", { type: "number", min: 500, max: 6000, step: 100, inputmode: "numeric", valor: cfg.agua.metaMl, oninput: e => { cfg.agua.metaMl = Number(e.target.value) || 2000; marca(); } });
  const pct = Math.min(100, Math.round(d.aguaHoje / (cfg.agua.metaMl || 2000) * 100));
  const barra = h("div", { class: "lb-agua-barra", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i"));
  barra.firstChild.style.width = pct + "%";

  async function salvar() { await api("/paciente/lembretes", { metodo: "PUT", dados: { refeicoes: cfg.refeicoes, agua: cfg.agua } }); sujo = false; btSalvar.disabled = true; }
  const btSalvar = h("button", { class: "bt bt-pri", disabled: true, onclick: async ev => { try { await enviando(ev.currentTarget, salvar); toast(d.aparelhos.length ? "Lembretes salvos." : "Lembretes salvos. Ative as notificações para recebê-los."); } catch (e) { toast(e.message, true); } } }, ic("ok"), "Salvar lembretes");

  pintarRefs();
  el.replaceChildren(
    cabecalho("Lembretes", "Avisos no celular na hora das refeições e para beber água. Só aparece o nome da refeição ou \"beber água\", nunca dados de saúde."),
    h("section", { class: "card mb" }, h("div", { class: "card-t" }, ic("sino"), h("h3", {}, "Este aparelho")), blocoAparelho),
    h("div", { class: "grade g-2 mb" },
      h("section", { class: "card" }, h("div", { class: "card-t" }, ic("relogio"), h("h3", {}, "Refeições")),
        h("p", { class: "rot mb" }, d.plano.length ? "Escolha quais refeições do seu plano devem avisar." : "Quando o profissional liberar o seu plano, os horários dele aparecem aqui. Você também pode criar os seus."),
        usarPlano, listaRef),
      h("section", { class: "card" }, h("div", { class: "card-t" }, ic("info"), h("h3", {}, "Água")),
        h("label", { class: "lb-linha" }, h("span", { class: "lb-sw" }, aguaLiga, h("i")), h("span", {}, "Lembrar de beber água")),
        h("div", { class: "g3" }, campo("Das", tempo("de")), campo("Até", tempo("ate")), campo("A cada", intervalo)),
        campo("Meta do dia (ml)", meta, "Siga a quantidade combinada com o seu profissional. Quando a meta é atingida, os avisos param naquele dia."),
        h("div", { class: "lb-agua" }, h("small", {}, `Hoje: ${numBR(d.aguaHoje)} ml de ${numBR(cfg.agua.metaMl)} ml`), barra,
          h("a", { class: "bt bt-sec bt-sm", href: "#diario" }, ic("mais"), "Registrar água no diário")))),
    h("div", { class: "lb-acoes mb" }, btSalvar),
    card("Alarmes no calendário do celular", "cal", h("div", {}, h("p", { class: "rot mb" }, "Alternativa que funciona em qualquer celular, sem notificações do navegador: baixe o arquivo e abra para criar alarmes diários no calendário. Se mudar os horários, baixe de novo e apague os antigos."),
      h("button", { class: "bt bt-lin", onclick: () => baixarIcs(cfg) }, ic("cal"), "Baixar alarmes (.ics)"))),
    d.aparelhos.length ? card("Aparelhos que recebem lembretes", "escudo", h("ul", { class: "lista" }, d.aparelhos.map(a => h("li", { class: "item branco" }, h("div", { class: "corpo" }, h("b", {}, a.aparelho), h("span", { class: "meta" }, `Ativado em ${new Date(a.desde).toLocaleDateString("pt-BR")}${a.ultimoEnvio ? ` · último aviso ${new Date(a.ultimoEnvio).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}`)),
      h("button", { class: "bt bt-ghost bt-xs", onclick: async () => { await api("/paciente/push/remover", { metodo: "POST", dados: { id: a.id } }); toast("Aparelho removido."); recarregar(); } }, "Remover"))))) : null);
}
