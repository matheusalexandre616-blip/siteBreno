// CORPUS CONNECT · Balança por Bluetooth (Web Bluetooth)
// Lê o peso de balanças que seguem os serviços padrão do Bluetooth SIG:
//   Weight Scale (0x181D, característica Weight Measurement 0x2A9D) e
//   Body Composition (0x181B, característica Body Composition Measurement 0x2A9C).
// Funciona no Chrome e no Edge do Android, Windows, macOS e ChromeOS. O Safari (iPhone e iPad)
// não tem Web Bluetooth: nesses aparelhos o peso é digitado. Balanças que usam protocolo próprio
// do fabricante (comum em balanças de cozinha) não expõem esses serviços e não conectam por aqui.
// Nada é enviado para fora: o navegador conversa direto com a balança, e o valor só entra no
// formulário quando o profissional toca em "Usar este peso".
import { h, ic, modal, numBR } from "/clinica/portal/nucleo.js";

const WEIGHT_SCALE = 0x181d, WEIGHT_MEAS = 0x2a9d, BODY_COMP = 0x181b, BODY_MEAS = 0x2a9c;
let conexao = null; // { device, server, ouvintes:Set }

export const suportado = () => typeof navigator !== "undefined" && !!navigator.bluetooth;

// ---------- leitura dos pacotes (formato oficial do Bluetooth SIG)
export function lerWeightMeasurement(dv) {
  const flags = dv.getUint8(0), imperial = flags & 1;
  const bruto = dv.getUint16(1, true);
  if (bruto === 0xffff) return null; // medição não concluída
  const kg = imperial ? bruto * 0.01 * 0.45359237 : bruto * 0.005;
  return { kg: Math.round(kg * 1000) / 1000 };
}
export function lerBodyComposition(dv) {
  const flags = dv.getUint16(0, true), imperial = flags & 1;
  let o = 2; const r = {};
  const gordura = dv.getUint16(o, true); o += 2; if (gordura !== 0xffff) r.gordura = gordura / 10;
  if (flags & (1 << 1)) o += 7;  // data e hora
  if (flags & (1 << 2)) o += 1;  // usuário
  if (flags & (1 << 3)) o += 2;  // metabolismo basal
  if (flags & (1 << 4)) o += 2;  // % músculo
  if (flags & (1 << 5)) o += 2;  // massa muscular
  if (flags & (1 << 6)) o += 2;  // massa livre de gordura
  if (flags & (1 << 7)) o += 2;  // massa magra mole
  if (flags & (1 << 8)) o += 2;  // água corporal
  if (flags & (1 << 9)) o += 2;  // impedância
  if (flags & (1 << 10) && dv.byteLength >= o + 2) { const p = dv.getUint16(o, true); r.kg = Math.round((imperial ? p * 0.01 * 0.45359237 : p * 0.005) * 1000) / 1000; }
  return r.kg != null || r.gordura != null ? r : null;
}

async function conectar(todos) {
  const opcoes = todos ? { acceptAllDevices: true, optionalServices: [WEIGHT_SCALE, BODY_COMP] }
    : { filters: [{ services: [WEIGHT_SCALE] }, { services: [BODY_COMP] }], optionalServices: [WEIGHT_SCALE, BODY_COMP] };
  const device = await navigator.bluetooth.requestDevice(opcoes);
  const server = await device.gatt.connect();
  const ouvintes = new Set();
  let achou = false;
  for (const [svc, car, ler] of [[WEIGHT_SCALE, WEIGHT_MEAS, lerWeightMeasurement], [BODY_COMP, BODY_MEAS, lerBodyComposition]]) {
    try {
      const s = await server.getPrimaryService(svc), c = await s.getCharacteristic(car);
      c.addEventListener("characteristicvaluechanged", e => { const v = ler(e.target.value); if (v) ouvintes.forEach(f => f(v)); });
      await c.startNotifications(); achou = true;
    } catch { /* serviço ausente nesta balança */ }
  }
  if (!achou) { try { server.disconnect(); } catch {} throw new Error("Esta balança não usa o padrão Bluetooth de peso. Digite o peso no campo."); }
  device.addEventListener("gattserverdisconnected", () => { if (conexao?.device === device) conexao = null; });
  conexao = { device, server, ouvintes };
  return conexao;
}

// Abre a janela da balança. modo "alimento" devolve gramas; "corpo" devolve kg (e % de gordura, se a balança enviar).
export function abrirBalanca({ modo = "alimento", titulo, aoUsar }) {
  const alimento = modo === "alimento";
  const unidade = alimento ? "g" : "kg";
  let ultimo = null;
  const visor = h("output", { class: "bal-visor", "aria-live": "polite" }, "–");
  const sub = h("small", { class: "bal-sub" });
  const estado = h("p", { class: "rot" });
  const manual = h("input", { type: "text", inputmode: "decimal", class: "bal-manual", placeholder: alimento ? "Ex.: 125" : "Ex.: 72,4", "aria-label": `Peso em ${unidade}` });
  const usar = h("button", { type: "button", class: "bt bt-pri", disabled: true }, ic("ok"), "Usar este peso");
  const valorManual = () => { const x = Number(String(manual.value).replace(",", ".")); return Number.isFinite(x) && x > 0 ? x : null; };
  const pinta = () => {
    const v = ultimo ? (alimento ? Math.round(ultimo.kg * 1000) : Math.round(ultimo.kg * 10) / 10) : valorManual();
    visor.textContent = v != null ? `${numBR(v)} ${unidade}` : "–";
    sub.textContent = ultimo?.gordura != null && !alimento ? `Gordura informada pela balança: ${numBR(ultimo.gordura)}%` : ultimo ? "Leitura da balança" : manual.value ? "Valor digitado" : "";
    usar.disabled = v == null;
    return v;
  };
  const ouvir = v => { if (v.kg == null) return; ultimo = v; manual.value = ""; pinta(); };
  const btCon = h("button", { type: "button", class: "bt bt-sec" }, ic("balanca"), "Conectar balança");
  const btTodos = h("button", { type: "button", class: "bt bt-ghost bt-sm" }, "Não aparece? Procurar todos os aparelhos");
  const ligar = todos => async () => {
    estado.textContent = "Escolha a balança na janela do navegador…";
    try {
      if (!conexao?.device.gatt.connected) await conectar(todos);
      conexao.ouvintes.add(ouvir);
      estado.textContent = `Conectada: ${conexao.device.name || "balança"}. ${alimento ? "Coloque o alimento no prato" : "Peça para o paciente subir"} e aguarde o valor estabilizar.`;
      btCon.hidden = btTodos.hidden = true;
    } catch (e) {
      estado.textContent = e?.name === "NotFoundError" ? "Nenhuma balança escolhida." : e?.message || "Não foi possível conectar.";
    }
  };
  btCon.addEventListener("click", ligar(false)); btTodos.addEventListener("click", ligar(true));
  manual.addEventListener("input", () => { ultimo = null; pinta(); });
  const aviso = suportado()
    ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Funciona com balanças que seguem o padrão Bluetooth de peso, no Chrome ou Edge (Android, Windows, Mac). Se a sua não conectar, digite o peso abaixo."))
    : h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Este navegador não acessa Bluetooth (o Safari do iPhone e do iPad não permite). Digite o peso abaixo, ou abra o portal no Chrome do notebook ou de um Android para usar a balança."));
  const corpo = h("div", { class: "bal" }, aviso,
    suportado() ? h("div", { class: "bal-con" }, btCon, btTodos) : null, estado,
    h("div", { class: "bal-tela" }, visor, sub),
    h("label", { class: "campo" }, h("span", {}, `Ou digite o peso (${unidade})`), manual),
    h("div", { class: "modal-acoes" }, usar));
  if (conexao?.device.gatt.connected) { conexao.ouvintes.add(ouvir); estado.textContent = `Conectada: ${conexao.device.name || "balança"}.`; btCon.hidden = btTodos.hidden = true; }
  const m = modal(titulo || (alimento ? "Pesar alimento" : "Peso do paciente"), alimento ? "O peso entra em gramas na linha do alimento." : "O peso entra no campo Peso da avaliação.", corpo,
    { aoFechar: () => conexao?.ouvintes.delete(ouvir) });
  usar.addEventListener("click", () => { const v = pinta(); if (v == null) return; aoUsar(v, ultimo); m.fechar(); });
  setTimeout(() => manual.focus(), 50);
}

// botão pequeno para colocar ao lado de um campo de peso
export function botaoBalanca(input, { modo = "alimento", depois } = {}) {
  return h("button", { type: "button", class: "bt bt-ghost bt-xs bal-bt", title: "Pesar na balança", "aria-label": "Pesar na balança",
    onclick: () => abrirBalanca({ modo, aoUsar: (v, leitura) => { input.value = String(v).replace(".", ","); input.dispatchEvent(new Event("input", { bubbles: true })); depois?.(v, leitura); } }) }, ic("balanca"));
}
