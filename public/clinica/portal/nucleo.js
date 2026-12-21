// CORPUS CONNECT · núcleo das telas (API, componentes, navegação)
// Nenhum dado vindo do servidor vira HTML: tudo é montado com textContent (proteção contra XSS).

export const API = "/clinica/api/portal";
const ROTAS_PAPEL = { patient: "/clinica/paciente/dashboard/", professional: "/clinica/profissional/dashboard/", admin: "/clinica/admin/dashboard/" };
export const destinoDe = papel => ROTAS_PAPEL[papel] || "/clinica/";

export async function api(caminho, { metodo = "GET", dados, corpo, headers = {} } = {}) {
  const h = { ...headers };
  if (metodo !== "GET") h["x-corpus"] = "1";
  const portal = location.pathname.match(/^\/clinica\/(paciente|profissional|admin)\//)?.[1];
  if (portal) h["x-corpus-portal"] = portal; // cada portal usa a própria sessão
  if (dados !== undefined) h["content-type"] = "application/json";
  let r;
  try { r = await fetch(API + caminho, { method: metodo, credentials: "same-origin", cache: "no-store", headers: h, body: dados !== undefined ? JSON.stringify(dados) : corpo }); }
  catch { throw Object.assign(new Error("Sem conexão. Verifique a internet e tente de novo."), { status: 0 }); }
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.mensagem || "Não foi possível concluir. Tente de novo."), { codigo: j.erro, status: r.status });
  return j;
}

// ---------- DOM ----------
export function h(tag, attrs, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "dados") Object.assign(el.dataset, v);
    else if (k === "valor") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  anexar(el, filhos);
  return el;
}
function anexar(el, filhos) { for (const f of filhos.flat(Infinity)) if (f != null && f !== false && f !== "") el.append(f instanceof Node ? f : String(f)); }
export const $ = (s, r = document) => r.querySelector(s);
// replaceChildren/append ignoram null e false (evita o texto "null" na tela)
for (const m of ["replaceChildren", "append"]) { const orig = Element.prototype[m]; Element.prototype[m] = function (...a) { return orig.apply(this, a.flat(Infinity).filter(x => x != null && x !== false)); }; }

const NS = "http://www.w3.org/2000/svg";
const ICONES = {
  casa: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  cal: "M3.5 5h17v15.5h-17zM3.5 10h17M8 3v4M16 3v4",
  calok: "M3.5 5h17v15.5h-17zM3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4",
  relogio: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  hist: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  docs: "M8 3h7l5 5v11H8zM15 3v5h5M4 7v14h11",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a6 6 0 0 1 4 7",
  equipe: "M12 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 21v-1a7 7 0 0 1 14 0v1M5 8a2.5 2.5 0 1 0 0 .1M19 8a2.5 2.5 0 1 0 0 .1",
  sino: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4",
  escudo: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
  sair: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  mais: "M12 5v14M5 12h14",
  lupa: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  seta: "M15 18l-6-6 6-6", setad: "M9 18l6-6-6-6", troca: "M4 8h14l-4-4M20 16H6l4 4", camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  ok: "M5 12l5 5 9-10",
  x: "M6 6l12 12M18 6L6 18",
  olho: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  olhox: "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2",
  chave: "M15 7a4 4 0 1 1-3.9 5H4v3h3v3h3v-3.1A4 4 0 0 1 15 7z",
  baixar: "M12 4v12M7 11l5 5 5-5M5 20h14",
  subir: "M12 20V8M7 13l5-5 5 5M5 4h14",
  grafico: "M4 20V4M4 20h16M8 16l3-4 3 2 5-7",
  estetoscopio: "M6 3v6a5 5 0 0 0 10 0V3M11 14v2a5 5 0 0 0 10 0v-2M21 12a2 2 0 1 0 0 .1",
  clipboard: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4",
  editar: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  cadeado: "M6 10h12v10H6zM8.5 10V7a3.5 3.5 0 0 1 7 0v3",
  config: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  auditoria: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12l2 2 4-4M9 17h6",
  zap: "M4 20l1.3-4A8 8 0 1 1 8 19zM9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z",
  chat: "M4 5h16v11H9l-5 4z",
  coracao: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  alerta: "M12 3l10 18H2zM12 10v5M12 18h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01",
  partilha: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  link: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1",
  copiar: "M9 9h11v11H9zM5 15H4V4h11v1",
  menu: "M4 6h16M4 12h16M4 18h16",
  mini: "M4 5h16v14H4zM12 12h5v4h-5z",
  ia: "M11 3l2 5.6L18.6 11 13 13l-2 5.6L9 13l-5.6-2L9 8.6zM19 16v5M16.5 18.5h5",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM5 11.5a7 7 0 0 0 14 0M12 18.5V22",
  pausa: "M8 5v14M16 5v14",
  play: "M7 4l13 8-13 8z",
  balanca: "M12 3v18M5 21h14M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"
};
export function ic(nome, cls = "i") {
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", cls);
  const p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONES[nome] || ICONES.info); s.append(p); return s;
}

// ---------- formatação ----------
export const foto = f => f ? `/clinica/${f}.webp` : "";
export const iniciais = n => String(n || "?").trim().split(/\s+/).filter(Boolean).filter((_, i, a) => i === 0 || i === a.length - 1).map(x => x[0]).join("").toUpperCase() || "?";
export const primeiro = n => String(n || "").trim().split(/\s+/)[0] || "";
export const dataBR = d => { if (!d) return "–"; const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${dd}/${m}/${y}`; };
export const dataHoraBR = iso => { if (!iso) return "–"; const d = new Date(iso); return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }); };
export const dataExtenso = d => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
export const mesCurto = d => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
export const idade = n => { if (!n) return ""; const d = new Date(n + "T12:00:00"), h = new Date(); let a = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) a--; return a >= 0 && a < 130 ? `${a} anos` : ""; };
export const telBR = t => { t = String(t || "").replace(/^55(?=\d{10,11}$)/, ""); return t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}` : t || "–"; };
export const hoje = (d = 0) => new Date(Date.now() - 3 * 3600e3 + d * 864e5).toISOString().slice(0, 10);
export const somaDias = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const tamanho = b => b > 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
export const numBR = v => v == null || v === "" ? "–" : String(v).replace(".", ",");
export const STATUS = { agendada: ["Agendada", "etq"], aguardando_confirmacao: ["Aguardando confirmação", "etq etq-amar"], confirmada: ["Confirmada", "etq etq-verde"], chegou: ["Paciente chegou", "etq etq-roxo"], em_atendimento: ["Em atendimento", "etq etq-esc"], realizada: ["Realizada", "etq etq-cinza"], cancelada: ["Cancelada", "etq etq-alerta"], reagendamento_solicitado: ["Reagendamento", "etq etq-amar"], falta: ["Falta", "etq etq-alerta"] };
export const etqStatus = s => h("span", { class: (STATUS[s] || [s, "etq"])[1] }, (STATUS[s] || [s])[0]);
export const avatar = (nome, f, cls = "av") => f ? h("img", { src: foto(f), alt: "", class: cls === "av" ? "" : cls, loading: "lazy" }) : h("span", { class: cls, "aria-hidden": "true" }, iniciais(nome));

// ---------- feedback ----------
export function toast(t, erro = false) {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const el = h("div", { class: "toast" + (erro ? " erro" : ""), role: erro ? "alert" : "status" }, ic(erro ? "alerta" : "ok"), t);
  document.body.append(el); setTimeout(() => el.remove(), 3600);
}
export function msg(alvo, texto, tipo = "erro") {
  alvo.replaceChildren(); if (!texto) return;
  alvo.append(h("div", { class: "msg msg-" + tipo, role: tipo === "erro" ? "alert" : "status" }, ic({ erro: "alerta", ok: "ok", info: "info", aviso: "alerta" }[tipo]), h("span", {}, texto)));
}
export async function enviando(bt, fn) {
  const t = bt.innerHTML; bt.classList.add("carregando"); bt.setAttribute("aria-busy", "true");
  try { return await fn(); } finally { bt.classList.remove("carregando"); bt.removeAttribute("aria-busy"); bt.innerHTML = t; }
}
export function modal(titulo, sub, corpo, { fechavel = true, largo = false, aoFechar } = {}) {
  const anterior = document.activeElement;
  const fechar = () => { m.remove(); document.removeEventListener("keydown", tecla); anterior?.focus?.(); aoFechar?.(); };
  const tecla = e => { if (e.key === "Escape" && fechavel) fechar(); };
  const m = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": titulo, onmousedown: e => { if (e.target === m && fechavel) fechar(); } },
    h("div", { class: "modal-c" + (largo ? " largo" : "") },
      fechavel ? h("button", { class: "bt bt-ghost bt-icone modal-x", "aria-label": "Fechar", onclick: fechar }, ic("x")) : null,
      h("h3", {}, titulo), sub ? h("p", { class: "sub" }, sub) : null, corpo));
  document.addEventListener("keydown", tecla);
  document.body.append(m);
  setTimeout(() => m.querySelector("input:not([type=hidden]),textarea,select")?.focus(), 40);
  return { fechar, el: m };
}
export function confirmar(titulo, texto, rotulo = "Confirmar", perigo = false) {
  return new Promise(res => {
    const m = modal(titulo, texto, h("div", { class: "modal-acoes" },
      h("button", { class: "bt bt-lin", onclick: () => { m.fechar(); res(false); } }, "Cancelar"),
      h("button", { class: "bt " + (perigo ? "bt-perigo" : "bt-pri"), onclick: () => { m.fechar(); res(true); } }, rotulo)));
  });
}
export function mostrarLink(titulo, texto, link, extra) {
  const copiar = h("button", { class: "bt bt-sec bt-sm", onclick: async () => { try { await navigator.clipboard.writeText(link); toast("Link copiado."); } catch { toast("Selecione e copie o link manualmente.", true); } } }, ic("copiar"), "Copiar");
  modal(titulo, texto, h("div", {}, h("div", { class: "link-box" }, h("code", {}, link), copiar), extra || null,
    h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, "Envie só para a própria pessoa (WhatsApp pessoal ou em mãos). Quem tiver o link consegue criar a senha da conta."))));
}

// ---------- campos ----------
export function campo(rotulo, input, dica) { return h("label", { class: "campo" }, h("span", {}, rotulo), input, dica ? h("small", {}, dica) : null); }
export function senhaInput(nome, auto = "current-password", medidor = false) {
  const inp = h("input", { type: "password", name: nome, autocomplete: auto, required: true, maxlength: 128 });
  const bt = h("button", { type: "button", "aria-label": "Mostrar senha", onclick: () => { const ver = inp.type === "password"; inp.type = ver ? "text" : "password"; bt.replaceChildren(ic(ver ? "olhox" : "olho")); bt.setAttribute("aria-label", ver ? "Ocultar senha" : "Mostrar senha"); } }, ic("olho"));
  const wrap = h("div", { class: "senha-wrap" }, inp, bt);
  if (!medidor) return wrap;
  const barra = h("i"), rot = h("small");
  inp.addEventListener("input", () => {
    const s = inp.value; let p = 0;
    if (s.length >= 8) p++; if (s.length >= 12) p++; if (/[a-z]/.test(s) && /[A-Z]/.test(s)) p++; if (/\d/.test(s)) p++; if (/[^A-Za-z0-9]/.test(s)) p++;
    const n = [["", "#E6EBF3"], ["Fraca", "#B4261E"], ["Fraca", "#B4261E"], ["Média", "#C98A12"], ["Boa", "#2F7BF0"], ["Forte", "#13803D"]][p];
    barra.style.width = (p / 5 * 100) + "%"; barra.style.background = n[1]; rot.textContent = s ? "Força da senha: " + n[0] : "";
  });
  return h("div", {}, wrap, h("div", { class: "forca" }, barra), rot);
}
export const valores = f => Object.fromEntries(new FormData(f));
export const soDigitos = t => String(t || "").replace(/\D/g, "");
export function mascaraTel(inp) { inp.addEventListener("input", () => { const d = soDigitos(inp.value).slice(0, 11); inp.value = d.length > 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d; }); return inp; }
export function mascaraCpf(inp) { inp.addEventListener("input", () => { const d = soDigitos(inp.value).slice(0, 11); inp.value = d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2"); }); return inp; }
export function cpfValido(c) { c = soDigitos(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false; const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; }; return dv(9) === +c[9] && dv(10) === +c[10]; }
export const vazio = (icone, titulo, texto, acao) => h("div", { class: "vazio" }, ic(icone), h("b", {}, titulo), texto ? h("span", {}, texto) : null, acao || null);
export const esqueleto = (n = 3, alt = 64) => h("div", { class: "lista" }, Array.from({ length: n }, () => h("div", { class: "esq", style: null, dados: {} , "aria-hidden": "true" })).map(e => { e.style.height = alt + "px"; return e; }));

// ---------- gráfico de linha (SVG, sem bibliotecas) ----------
export function grafico(pontos, campo = "peso", un = "kg") {
  const pts = pontos.filter(p => p[campo] != null).slice(-12);
  if (pts.length < 2) return null;
  const W = 640, H = 180, P = 28, el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const vs = pts.map(p => p[campo]), mn = Math.min(...vs), mx = Math.max(...vs), am = mx - mn || 1;
  const x = i => P + i * (W - 2 * P) / (pts.length - 1), y = v => H - P - (v - mn) / am * (H - 2 * P - 14);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "grafico", role: "img", "aria-label": `Evolução de ${campo} (${un})` });
  const defs = el("defs", {}), g = el("linearGradient", { id: "gradG", x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(el("stop", { offset: "0", "stop-color": "#2F7BF0", "stop-opacity": ".22" }), el("stop", { offset: "1", "stop-color": "#2F7BF0", "stop-opacity": "0" })); defs.append(g); svg.append(defs);
  const linha = pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[campo])}`).join("");
  svg.append(el("path", { class: "a", d: `${linha}L${x(pts.length - 1)},${H - P}L${x(0)},${H - P}Z` }), el("path", { class: "l", d: linha }));
  pts.forEach((p, i) => {
    svg.append(el("circle", { cx: x(i), cy: y(p[campo]), r: 4.5 }));
    const t = el("text", { x: x(i), y: y(p[campo]) - 10, "text-anchor": "middle" }); t.textContent = numBR(p[campo]); svg.append(t);
    const d = el("text", { x: x(i), y: H - 6, "text-anchor": "middle" }); d.textContent = dataBR(p.data).slice(0, 5); svg.append(d);
  });
  return svg;
}

// ---------- sessão ----------
export async function sair(portal) {
  try { await api("/auth/logout", { metodo: "POST", dados: {} }); } catch {}
  location.replace(`/clinica/${portal}/login/`);
}
export async function exigirSessao(papel, portal) {
  try {
    const eu = await api("/auth/eu");
    if (eu.papel !== papel) { location.replace(`/clinica/${portal}/login/`); return null; } // nunca leva para a área de outro perfil
    if (eu.trocarSenha) { await trocaObrigatoria(portal); return null; }
    return eu;
  } catch { location.replace(`/clinica/${portal}/login/?sessao=1`); return null; }
}
export function protegido(portal, fn) {
  return async (...a) => {
    try { return await fn(...a); }
    catch (e) { if (e.status === 401) { location.replace(`/clinica/${portal}/login/?sessao=1`); return; } toast(e.message, true); }
  };
}

// ---------- shell: menu lateral, menu inferior, topo, notificações, rotas por #seção ----------
export function montarShell({ ambiente, portal, eu, itens, celular, tag, aoNavegar }) {
  document.body.className = "amb-" + ambiente;
  const app = document.getElementById("app");
  const nav = h("nav", { class: "nav", "aria-label": "Menu principal" });
  for (const it of itens) {
    if (it.titulo) { nav.append(h("div", { class: "nav-t" }, it.titulo)); continue; }
    nav.append(h("a", { href: it.href || "#" + it.id, dados: { sec: it.id } }, ic(it.icone), h("span", {}, it.rotulo), it.novo ? h("span", { class: "etq sem-ponto nav-novo" }, it.novo) : null, h("span", { class: "cont", hidden: true })));
  }
  const lado = h("aside", { class: "lado" },
    h("a", { class: "marca", href: "#inicio" }, h("img", { src: ambiente === "pac" ? "/clinica/img/logo-corpus.svg" : "/clinica/img/logo-corpus-branca.svg", alt: "Clínica Corpus" })),
    h("div", { class: "nav-t", style: null }, tag), nav,
    h("div", { class: "lado-pe" }, h("button", { class: "bt bt-ghost", onclick: () => sair(portal) }, ic("sair"), "Sair")));
  // menu inferior do celular: atalhos principais + "Mais" com todas as seções (nada fica inacessível no celular)
  const restantes = itens.filter(x => x.id && !celular.includes(x.id));
  const btMais = h("button", { type: "button", class: "mais-cel", "aria-haspopup": "dialog", "aria-expanded": "false", onclick: () => abrirMais() }, ic("menu"), h("span", {}, "Mais"), h("span", { class: "cont", hidden: true }));
  const menuCel = h("nav", { class: "menu-cel", "aria-label": "Menu" }, celular.map(id => {
    const it = itens.find(x => x.id === id); return h("a", { href: "#" + id, dados: { sec: id } }, ic(it.icone), h("span", {}, it.curto || it.rotulo), h("span", { class: "cont", hidden: true }));
  }), restantes.length ? btMais : null);
  function abrirMais() {
    document.querySelector(".folha-mais")?.remove();
    const fechar = () => { folha.remove(); btMais.setAttribute("aria-expanded", "false"); document.removeEventListener("keydown", tecla); };
    const tecla = e => { if (e.key === "Escape") fechar(); };
    const folha = h("div", { class: "folha-mais", role: "dialog", "aria-modal": "true", "aria-label": "Todas as seções", onmousedown: e => { if (e.target === folha) fechar(); } },
      h("div", { class: "folha-c" }, h("div", { class: "folha-puxa", "aria-hidden": "true" }),
        h("div", { class: "folha-eu" }, euAvatar(), h("div", {}, h("b", {}, p ? p.nome : eu.nome), h("small", {}, tag))),
        h("div", { class: "folha-grade" }, itens.filter(x => x.id).map(it => h("a", { href: it.href || "#" + it.id, dados: { sec: it.id }, onclick: fechar, "aria-current": it.id === atual ? "page" : "false" }, ic(it.icone), h("span", {}, it.rotulo)))),
        h("button", { class: "bt bt-lin bt-bloco", onclick: () => sair(portal) }, ic("sair"), "Sair da conta")));
    document.body.append(folha); btMais.setAttribute("aria-expanded", "true"); document.addEventListener("keydown", tecla);
    folha.querySelector("a")?.focus();
  }
  const titulo = h("h1", {}), dataEl = h("div", { class: "data" }, dataExtenso(hoje()));
  const contSino = h("span", { class: "ponto", hidden: true });
  const sino = h("button", { class: "bt bt-lin bt-icone sino", "aria-label": "Notificações", onclick: () => abrirNotificacoes() }, ic("sino"), contSino);
  const p = eu.profissional;
  function euAvatar() { return p ? h("img", { src: foto(p.foto), alt: "" }) : eu.foto ? h("img", { src: `${API}/paciente/foto?v=${encodeURIComponent(eu.foto)}`, alt: "" }) : h("span", { class: "av" + (ambiente === "pac" ? " av-bege" : "") }, iniciais(eu.nome)); }
  const temPerfil = itens.some(x => x.id === "perfil");
  const euEl = h(temPerfil ? "a" : "div", { class: "eu", href: temPerfil ? "#perfil" : null, title: temPerfil ? "Abrir meu perfil" : null }, euAvatar(),
    h("div", {}, h("b", {}, p ? p.nome : eu.nome), h("small", {}, p ? [p.especialidade, p.registro].filter(Boolean).join(" · ") : tag)));
  const sairCel = h("button", { class: "bt bt-lin bt-icone", "aria-label": "Sair", onclick: () => sair(portal), style: null }, ic("sair"));
  sairCel.classList.add("sair-cel");
  const topo = h("header", { class: "topo" }, h("div", { class: "topo-in" },
    h("img", { class: "logo-cel", src: "/clinica/img/logo-corpus.svg", alt: "Clínica Corpus", hidden: true }),
    h("div", {}, titulo, dataEl), h("div", { class: "topo-acoes" }, sino, euEl, sairCel)));
  const conteudo = h("main", { class: "conteudo", id: "conteudo", tabindex: "-1" });
  app.replaceChildren(h("div", { class: "shell" }, lado, h("div", { class: "principal" }, topo, conteudo)), menuCel);
  // no computador o sair fica no menu lateral
  const mq = matchMedia("(min-width:1021px)"); const ajusta = () => { sairCel.hidden = mq.matches; topo.querySelector(".logo-cel").hidden = mq.matches; dataEl.hidden = !mq.matches; }; mq.addEventListener("change", ajusta); ajusta();

  let atual = null;
  async function ir() {
    const id = (location.hash.slice(1).split("/")[0]) || itens.find(i => i.id)?.id;
    const it = itens.find(x => x.id === id) || itens.find(x => x.id);
    document.querySelectorAll("[data-sec]").forEach(a => a.setAttribute("aria-current", a.dataset.sec === it.id ? "page" : "false"));
    titulo.textContent = it.rotulo; document.title = `${it.rotulo} · ${tag} · Clínica Corpus`;
    atual = it.id;
    conteudo.replaceChildren(h("div", { class: "carregando-tela", style: null }, h("div", { class: "giro" })));
    conteudo.firstChild.style.minHeight = "40vh";
    try { await aoNavegar(it.id, conteudo, location.hash.slice(1).split("/").slice(1)); conteudo.classList.remove("entra"); void conteudo.offsetWidth; conteudo.classList.add("entra"); }
    catch (e) {
      if (e.status === 401) return location.replace(`/clinica/${portal}/login/?sessao=1`);
      conteudo.replaceChildren(vazio("alerta", "Não foi possível carregar", e.message, h("button", { class: "bt bt-sec bt-sm", onclick: ir }, "Tentar de novo")));
    }
    window.scrollTo({ top: 0 });
  }
  addEventListener("hashchange", ir);

  async function contarNotificacoes() {
    try {
      const { notificacoes } = await api("/notificacoes");
      const n = notificacoes.filter(x => !x.lida).length;
      contSino.hidden = !n; contSino.textContent = n > 9 ? "9+" : n;
      return notificacoes;
    } catch (e) { if (e.status === 401) location.replace(`/clinica/${portal}/login/?sessao=1`); return []; }
  }
  async function abrirNotificacoes() {
    document.querySelector(".painel-notif")?.remove();
    const lista = await contarNotificacoes();
    const painel = h("div", { class: "painel-notif", role: "dialog", "aria-label": "Notificações" },
      h("h4", {}, "Notificações", h("button", { class: "bt bt-ghost bt-xs", onclick: () => painel.remove() }, ic("x"))),
      lista.length ? lista.map(n => h("a", { class: "notif" + (n.lida ? "" : " nova"), href: n.secao ? "#" + n.secao : "#", onclick: () => painel.remove() },
        h("b", {}, n.titulo), n.texto ? h("span", {}, n.texto) : null, h("small", {}, dataHoraBR(n.em))))
        : vazio("sino", "Nada por aqui", "Avisos sobre consultas e documentos aparecem aqui."));
    document.body.append(painel);
    const fora = e => { if (!painel.contains(e.target) && !sino.contains(e.target)) { painel.remove(); document.removeEventListener("mousedown", fora); } };
    setTimeout(() => document.addEventListener("mousedown", fora), 0);
    if (lista.some(n => !n.lida)) { await api("/notificacoes/lidas", { metodo: "POST", dados: {} }).catch(() => {}); contSino.hidden = true; }
  }
  contarNotificacoes(); setInterval(contarNotificacoes, 120e3);
  ir();
  const contagens = {};
  const contadores = (id, n) => {
    contagens[id] = n;
    document.querySelectorAll(`[data-sec="${id}"] .cont`).forEach(c => { c.hidden = !n; c.textContent = n; });
    const extra = restantes.reduce((t, it) => t + (contagens[it.id] || 0), 0), c = btMais.querySelector(".cont"); c.hidden = !extra; c.textContent = extra;
  };
  return { ir, contadores, get atual() { return atual; }, abrirNotificacoes };
}

export function cabecalho(titulo, sub, ...acoes) { return h("div", { class: "cab" }, h("div", {}, h("h2", {}, titulo), sub ? h("p", {}, sub) : null), acoes.length ? h("div", { class: "acoes" }, acoes) : null); }
export function card(titulo, icone, conteudo, acao) { return h("section", { class: "card" }, titulo ? h("div", { class: "card-t" }, icone ? ic(icone) : null, h("h3", {}, titulo), acao ? h("div", { class: "acao" }, acao) : null) : null, conteudo); }
export function kpi(rotulo, valor, icone, cor = "", sub, onclick) {
  return h("div", { class: "card kpi" + (onclick ? " link" : ""), onclick, role: onclick ? "button" : null, tabindex: onclick ? "0" : null },
    h("div", { class: "ic " + cor }, ic(icone)), h("span", { class: "rot" }, rotulo), h("b", {}, valor), sub ? h("small", {}, sub) : null);
}

// abre documento com link temporário (1 minuto, uso único)
export async function abrirDocumento(id) {
  const janela = window.open("", "_blank");
  try { const { url } = await api(`/documentos/${id}/link`, { metodo: "POST", dados: {} }); if (janela) janela.location = url; else location.href = url; }
  catch (e) { janela?.close(); toast(e.message, true); }
}

// troca de senha (todas as áreas)
export async function trocarSenha() {
  const aviso = h("div");
  const f = h("form", {}, aviso, campo("Senha atual", senhaInput("atual")), campo("Nova senha", senhaInput("nova", "new-password", true), "Mínimo de 8 caracteres, com letras e números."),
    campo("Repita a nova senha", h("input", { type: "password", name: "rep", autocomplete: "new-password", required: true })),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Salvar nova senha")));
  const m = modal("Trocar senha", "As outras sessões abertas serão encerradas.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); const d = valores(f);
    if (d.nova !== d.rep) return msg(aviso, "As senhas novas não são iguais.");
    try { await enviando(f.querySelector("[type=submit]"), () => api("/auth/senha", { metodo: "POST", dados: { atual: d.atual, nova: d.nova } })); m.fechar(); toast("Senha alterada."); }
    catch (err) { msg(aviso, err.message); }
  });
}

// senha provisória: a pessoa só usa o sistema depois de criar a senha pessoal
function trocaObrigatoria(portal) {
  return new Promise(() => {
    document.getElementById("app").replaceChildren(h("div", { class: "carregando-tela" }, h("img", { src: "/clinica/img/logo-corpus.svg", alt: "Clínica Corpus" })));
    const aviso = h("div");
    const f = h("form", {}, aviso, campo("Senha provisória", senhaInput("atual")), campo("Nova senha pessoal", senhaInput("nova", "new-password", true), "Pelo menos 10 caracteres, com letras e números. Não use a senha provisória."),
      campo("Repita a nova senha", h("input", { type: "password", name: "rep", autocomplete: "new-password", required: true })),
      h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-ghost", onclick: () => sair(portal) }, "Sair"), h("button", { class: "bt bt-pri", type: "submit" }, "Salvar e entrar")));
    modal("Crie a sua senha pessoal", "Por segurança, a senha provisória precisa ser trocada antes de usar o sistema.", f, { fechavel: false });
    f.addEventListener("submit", async e => {
      e.preventDefault(); const d = valores(f);
      if (d.nova !== d.rep) return msg(aviso, "As senhas novas não são iguais.");
      try { await enviando(f.querySelector("[type=submit]"), () => api("/auth/senha", { metodo: "POST", dados: { atual: d.atual, nova: d.nova } })); location.reload(); }
      catch (err) { if (err.status === 401 && err.codigo === "nao_autenticado") return location.replace(`/clinica/${portal}/login/?sessao=1`); msg(aviso, err.message); }
    });
  });
}
