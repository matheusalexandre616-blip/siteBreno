// CORPUS CONNECT · Teleconsulta: sala de vídeo (WebRTC direto entre os dois navegadores) e botões das duas áreas
import { api, h, ic, toast, msg, enviando, modal, campo, dataHoraBR } from "/clinica/portal/nucleo.js";

const espera = ms => new Promise(r => setTimeout(r, ms));
let SALA = null; // só uma sala aberta por vez

async function midiaLocal() {
  const video = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio = { echoCancellation: true, noiseSuppression: true };
  if (!navigator.mediaDevices?.getUserMedia) return { fluxo: new MediaStream(), aviso: "Este navegador não permite usar câmera e microfone. Abra pelo Chrome ou pelo Safari." };
  try { return { fluxo: await navigator.mediaDevices.getUserMedia({ video, audio }) }; } catch { /* tenta só o microfone */ }
  try { return { fluxo: await navigator.mediaDevices.getUserMedia({ audio }), aviso: "Câmera indisponível: você entra só com o áudio. Confira a permissão do site e se outro aplicativo está usando a câmera." }; }
  catch { return { fluxo: new MediaStream(), aviso: "Sem acesso à câmera e ao microfone. Libere nas permissões do site e abra a sala de novo. Assim, você só vê e ouve a outra pessoa." }; }
}

export async function abrirSala(id, papel) {
  if (SALA) { SALA.classList.remove("mini"); return; }
  const base = `/${papel}/teleconsulta/${encodeURIComponent(id)}`, sessao = crypto.randomUUID();
  let fluxo = null, pc = null, par = null, chamada = null, ice = [], turn = false, outro = "", fim = false, tentativas = 0, trava = null, tInicio = 0, relogio;
  const vL = h("video", { class: "sv-local", autoplay: true, playsinline: true, "aria-label": "Sua câmera" }), vR = h("video", { class: "sv-remoto", autoplay: true, playsinline: true, "aria-label": "Vídeo da outra pessoa" });
  vL.muted = true;
  const est = h("div", { class: "sv-est", role: "status" }), tempo = h("span", { class: "sv-tempo" }), nome = h("b", {}, "Teleconsulta"), aviso = h("div", { class: "sv-aviso" });
  const bot = (icone, rot, fn, cls = "") => h("button", { type: "button", class: "sv-bt " + cls, "aria-label": rot, title: rot, onclick: fn }, ic(icone));
  const alternar = (tipo, bt, on, off) => () => { const t = fluxo?.getTracks().find(x => x.kind === tipo); if (!t) return toast(tipo === "audio" ? "Sem microfone nesta chamada." : "Sem câmera nesta chamada.", true); t.enabled = !t.enabled; bt.classList.toggle("off", !t.enabled); bt.setAttribute("aria-label", t.enabled ? on : off); bt.title = t.enabled ? on : off; };
  const btMic = bot("mic", "Desligar microfone"), btCam = bot("camera", "Desligar câmera");
  btMic.addEventListener("click", alternar("audio", btMic, "Desligar microfone", "Ligar microfone")); btCam.addEventListener("click", alternar("video", btCam, "Desligar câmera", "Ligar câmera"));
  const btMini = bot("mini", "Diminuir a janela", () => { const mini = raiz.classList.toggle("mini"); btMini.setAttribute("aria-label", mini ? "Ampliar a janela" : "Diminuir a janela"); btMini.title = mini ? "Ampliar a janela" : "Diminuir a janela"; });
  const btSair = bot("x", "Sair da sala", () => encerrar(), "sair"), btEntrar = h("button", { type: "button", class: "bt bt-pri sv-entrar", disabled: true }, ic("camera"), "Entrar na sala");
  const raiz = h("section", { class: "sv", role: "dialog", "aria-label": "Sala de teleconsulta" }, h("header", {}, nome, tempo), h("div", { class: "sv-palco" }, vR, est, vL), aviso, h("footer", {}, btMic, btCam, btEntrar, papel === "prof" ? btMini : null, btSair));
  const dizer = t => { est.textContent = t; est.hidden = !t; };
  const antesDeSair = e => { e.preventDefault(); };
  function encerrar(texto) {
    if (fim) return; fim = true;
    clearInterval(relogio); pc?.close(); fluxo?.getTracks().forEach(t => t.stop()); trava?.release?.().catch(() => {}); removeEventListener("beforeunload", antesDeSair);
    api(base + "/sair", { metodo: "POST", dados: { sessao } }).catch(() => {});
    raiz.remove(); SALA = null; if (texto) modal("Teleconsulta", texto, h("div", {}));
  }
  SALA = raiz; document.body.append(raiz); dizer("Preparando câmera e microfone…");
  const m = await midiaLocal(); if (fim) { m.fluxo.getTracks().forEach(t => t.stop()); return; }
  fluxo = m.fluxo; vL.srcObject = fluxo; if (m.aviso) msg(aviso, m.aviso, "aviso");
  dizer("Confira sua imagem e entre quando estiver pronto."); btEntrar.disabled = false; btEntrar.focus();
  btEntrar.addEventListener("click", async () => {
    try { const r = await enviando(btEntrar, () => api(base + "/entrar", { metodo: "POST", dados: { sessao } })); ice = r.ice; turn = r.turn; outro = r.outro; }
    catch (e) { return msg(aviso, e.message); }
    if (fim) return;
    btEntrar.remove(); nome.textContent = outro || "Teleconsulta"; dizer(`Aguardando ${outro || "a outra pessoa"} entrar…`);
    addEventListener("beforeunload", antesDeSair); navigator.wakeLock?.request("screen").then(t => { fim ? t.release() : trava = t; }).catch(() => {});
    ciclo();
  });

  function novaConexao() {
    pc?.close();
    const p = pc = new RTCPeerConnection({ iceServers: ice });
    fluxo.getTracks().forEach(t => p.addTrack(t, fluxo));
    if (papel === "prof") for (const k of ["audio", "video"]) if (!fluxo.getTracks().some(t => t.kind === k)) p.addTransceiver(k, { direction: "recvonly" });
    const chegou = new MediaStream(); vR.srcObject = chegou;
    p.ontrack = e => { chegou.addTrack(e.track); vR.play().catch(() => {}); };
    p.onconnectionstatechange = () => {
      if (p !== pc || fim) return; const s = p.connectionState;
      if (s === "connected") { tentativas = 0; dizer(""); msg(aviso, ""); tInicio ||= Date.now(); relogio ||= setInterval(() => { const t = Math.floor((Date.now() - tInicio) / 1000); tempo.textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; }, 1000); }
      if (s === "disconnected") dizer("Conexão instável. Tentando recuperar…");
      if (s === "failed") {
        par = null; tentativas++; dizer("Reconectando…");
        if (tentativas >= 3) msg(aviso, turn ? "Não foi possível conectar o vídeo. Troque de rede (Wi-Fi ou dados do celular) e entre de novo." : "Esta rede está bloqueando o vídeo direto. Troque de rede (Wi-Fi ou dados do celular) ou combine um link externo.", "aviso");
      }
    };
    return p;
  }
  // o convite só sai depois de juntar os caminhos de rede (até 3 s): uma ida e uma volta bastam
  const pronto = p => new Promise(r => { if (p.iceGatheringState === "complete") return r(); const ok = () => { if (p.iceGatheringState === "complete") r(); }; p.addEventListener("icegatheringstatechange", ok); setTimeout(r, 3000); });
  const sinal = dados => api(base + "/sinal", { metodo: "POST", dados: { sessao, ...dados } });

  async function ciclo() {
    let falhas = 0;
    while (!fim) {
      try {
        const r = await sinal({}); falhas = 0; if (fim) return;
        if (r.substituida) return encerrar("Você entrou nesta sala em outra aba ou aparelho. Esta janela foi desconectada.");
        const ligado = ["connected", "disconnected"].includes(pc?.connectionState);
        if (!r.presente && !ligado) dizer(tInicio ? `${outro || "A outra pessoa"} saiu da sala. Você pode aguardar.` : `Aguardando ${outro || "a outra pessoa"} entrar…`);
        if (papel === "prof") {
          if (r.sessaoOutro && r.sessaoOutro !== par) {
            par = r.sessaoOutro; chamada = crypto.randomUUID(); dizer("Conectando…");
            const p = novaConexao(); await p.setLocalDescription(await p.createOffer()); await pronto(p); if (fim) return;
            if ((await sinal({ sdp: p.localDescription.sdp, chamada, para: par })).refazer) par = null;
          } else if (r.sdp && r.chamada === chamada && pc?.signalingState === "have-local-offer") await pc.setRemoteDescription({ type: "answer", sdp: r.sdp });
        } else if (r.sdp && r.chamada !== chamada) {
          chamada = r.chamada; dizer("Conectando…");
          const p = novaConexao(); await p.setRemoteDescription({ type: "offer", sdp: r.sdp }); await p.setLocalDescription(await p.createAnswer()); await pronto(p); if (fim) return;
          await sinal({ sdp: p.localDescription.sdp, chamada });
        }
      } catch (e) {
        if (fim) return;
        if ([401, 403, 404, 409].includes(e.status)) return encerrar(e.message);
        if (papel === "prof") par = null; else chamada = null;
        if (++falhas > 3) dizer("Sem conexão com o servidor. Tentando de novo…");
      }
      await espera(2000);
    }
  }
}

const quandoAbre = t => t.encerrada ? "O horário desta teleconsulta já passou." : t.aberta ? "A sala está aberta." : `A sala abre em ${dataHoraBR(t.abre)}.`;
const botaoEntrar = (c, papel, cls = "") => c.tele.link ? h("a", { class: "bt bt-pri " + cls, href: c.tele.link, target: "_blank", rel: "noopener noreferrer" }, ic("camera"), "Abrir link da consulta")
  : h("button", { type: "button", class: "bt bt-pri " + cls, onclick: ev => { if (!c.tele.aberta && Date.now() < Date.parse(c.tele.abre)) return toast(quandoAbre(c.tele), true); ev.currentTarget.closest(".modal,.cx-painel")?.remove(); abrirSala(c.id, papel); } }, ic("camera"), "Entrar na sala");

// paciente: botão de entrada (null quando a consulta é presencial ou já passou)
export const entradaTele = (c, cls) => c.tele && !c.tele.encerrada ? botaoEntrar(c, "paciente", cls) : null;
export const localConsulta = c => c.tele ? c.tele.link ? "Online, pelo link enviado pelo profissional" : "Online, na sala de vídeo da sua área (abre 15 minutos antes)" : "Clínica Corpus · Rua Doutor Chassim, 395, Centro, Sete Lagoas/MG";

// profissional: bloco no painel da consulta
export function blocoTele(c, { aberta, aoMudar }) {
  const t = c.tele; if (!t && !aberta) return null;
  const salvar = (dados, texto) => api(`/prof/teleconsulta/${c.id}`, { metodo: "PUT", dados }).then(() => { toast(texto); aoMudar(); });
  const configurar = () => {
    const aviso = h("div"), link = h("input", { type: "url", inputmode: "url", placeholder: "https://meet.google.com/…", valor: t?.link || "" });
    const f = h("form", {}, aviso, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, c.paciente_id ? "Sem link, o sistema usa a sala de vídeo do portal: o paciente entra pela área dele. O vídeo vai direto de um navegador ao outro e não é gravado." : "Este paciente não tem cadastro no portal, então é preciso colar um link externo.")),
      campo(c.paciente_id ? "Link externo (opcional)" : "Link externo", link, "Google Meet, Zoom ou outro que você já use."), h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Salvar")));
    const m = modal(t ? "Teleconsulta" : "Tornar a consulta online?", "O paciente recebe um aviso na área dele.", f);
    f.addEventListener("submit", async e => { e.preventDefault(); try { await enviando(f.querySelector("[type=submit]"), () => salvar({ online: true, link: link.value }, "Consulta online.")); m.fechar(); } catch (err) { msg(aviso, err.message); } });
  };
  return h("div", { class: "cx-bloco" }, h("h4", {}, "Teleconsulta"), h("p", { class: "cx-nota" }, !t ? "Consulta presencial. Se for por vídeo, mude aqui." : t.link ? "Online por link externo." : `Online na sala do portal. ${quandoAbre(t)}`),
    h("div", { class: "cx-acoes" }, t && !t.encerrada ? botaoEntrar(c, "prof", "bt-sm") : null, aberta ? h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: configurar }, ic(t ? "link" : "camera"), t ? "Alterar link" : "Tornar online") : null,
      t && aberta ? h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: ev => enviando(ev.currentTarget, () => salvar({ online: false }, "A consulta voltou a ser presencial.")).catch(e => toast(e.message, true)) }, "Voltar a presencial") : null));
}
