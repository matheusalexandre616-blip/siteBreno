import { CLINICA, SERVICOS, PROFISSIONAIS, zapNumero } from "./clinica.js";
import { mesDisponivel, instante } from "./slots.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const prof = id => PROFISSIONAIS.find(p => p.id === id);
const zap = (num, msg) => `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
const foto = (p, cls = "", alt = p.nome) =>
  `<picture><source srcset="${p.foto}.webp" type="image/webp"><img src="${p.foto}.jpg" alt="${esc(alt)}" loading="lazy" decoding="async" width="640" height="800" class="${cls}"></picture>`;
const primeiroNome = p => p.nome.split(" ")[0];
const recorte = (p, alt = "", eager = false) =>
  `<picture><source srcset="${p.foto}-rec.webp" type="image/webp"><img src="${p.foto}-rec.png" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture>`;

// ---------- topo / menu ----------
const topo = $("#topo"), menu = $("#menu"), menuBt = $("#menuBt");
const aoRolar = () => topo.classList.toggle("rolou", scrollY > 10);
addEventListener("scroll", aoRolar, { passive: true }); aoRolar();
menuBt.addEventListener("click", () => {
  const ab = menu.classList.toggle("aberto");
  menuBt.setAttribute("aria-expanded", ab);
});
$$("a", menu).forEach(a => a.addEventListener("click", () => { menu.classList.remove("aberto"); menuBt.setAttribute("aria-expanded", "false"); }));
$("#ano").textContent = new Date().getFullYear();
if (CLINICA.avaliacaoGoogle && CLINICA.avaliacaoGoogle.nota) {
  if ($("#seloTx")) $("#seloTx").innerHTML = `<b class="selo-nota">★ ${esc(CLINICA.avaliacaoGoogle.nota)} no Google</b> · Clínica Corpus · desde 2022 em Sete Lagoas`;
}

// ---------- links de WhatsApp e mapa ----------
$$(".js-zap").forEach(a => { a.href = zap(CLINICA.whatsapp, a.dataset.msg || "Olá!"); a.target = "_blank"; a.rel = "noopener"; });
$$(".js-mapa").forEach(a => a.href = CLINICA.mapa);
$$(".js-prep").forEach(b => b.addEventListener("click", () => {
  const painel = b.closest(".prep");
  const itens = $$("li", painel).map((li, i) => `${i + 1}. ${li.textContent}`).join("\n");
  const msg = `*Clínica Corpus · preparo para ${b.dataset.exame}*\n\n${itens}\n\n${CLINICA.endereco}, ${CLINICA.cidade}\nDúvidas: ${CLINICA.whatsappExibicao}`;
  open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
}));

// ---------- hero, equipe e rodapé ----------
const legenda = p => p.titulo === "Nutricionista" ? "Nutricionista · " + p.areas[0] : p.titulo;
if ($("#heroEquipe")) $("#heroEquipe").innerHTML = PROFISSIONAIS.map((p, i) =>
  `<button class="h3d-card${i === 0 ? " frente" : ""}" style="--i:${i}" data-i="${i}" aria-label="${esc(p.nome)}, ${esc(legenda(p))}"><picture><source srcset="${p.foto}.webp" type="image/webp"><img src="${p.foto}.jpg" alt="${esc(p.nome)}, ${esc(p.titulo)}" width="640" height="800" ${i === 0 ? 'fetchpriority="high"' : ""} decoding="async" draggable="false"></picture><span class="h3d-tx"><b>${esc(p.nome)}</b><i>${esc(legenda(p))}</i></span></button>`).join("");

// ---------- topo 3D: carrossel da equipe em volta da logo ----------
(() => {
  if (!$("#h3d")) return;
  const box = $("#h3d"), mundo = $("#h3dMundo"), anel = $("#heroEquipe"), cards = $$(".h3d-card", anel), N = cards.length, PASSO = 360 / N;
  const calma = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pos = 0, arrasto = null, auto = null, ultimoToque = 0;
  const idx = () => ((Math.round(pos) % N) + N) % N;
  // coverflow 3D: o card da frente fica em escala 1 (foto nítida), os vizinhos giram e recuam
  function pintar(semTransicao) {
    const W = cards[0].offsetWidth;
    cards.forEach((c, i) => {
      let d = i - pos; d = ((d % N) + N + N / 2) % N - N / 2;
      const a = Math.abs(d), lado = Math.sign(d), lim = Math.min(a, 1);
      const x = a <= 1 ? d * W * .72 : lado * (W * .72 + (a - 1) * W * .3);
      c.style.transition = semTransicao ? "none" : "";
      c.style.transform = a < .001 ? "none" : `translateX(${x.toFixed(1)}px) translateZ(${(-a * 170).toFixed(1)}px) rotateY(${(-lado * lim * 40).toFixed(2)}deg)`;
      c.style.opacity = a > 1.5 ? Math.max(0, 1 - (a - 1.5) * 2).toFixed(2) : 1;
      c.style.zIndex = 10 - Math.round(a * 3);
    });
    const f = idx(), p = PROFISSIONAIS[f];
    cards.forEach((c, i) => c.classList.toggle("frente", i === f));
    $("#h3dNome").textContent = p.nome; $("#h3dArea").textContent = legenda(p);
    const bt = $("#h3dBt"); bt.dataset.agendar = p.id; bt.firstChild.textContent = `Ver agenda de ${primeiroNome(p)} `;
  }
  const girar = n => { pos = Math.round(pos) + n; pintar(); };
  const iniciar = () => { if (calma) return; clearInterval(auto); auto = setInterval(() => { if (Date.now() - ultimoToque > 5000 && !document.hidden && !arrasto) girar(1); }, 3800); };
  $("#h3dProx").addEventListener("click", () => { ultimoToque = Date.now(); girar(1); });
  $("#h3dAnt").addEventListener("click", () => { ultimoToque = Date.now(); girar(-1); });
  anel.addEventListener("click", e => {
    const c = e.target.closest(".h3d-card"); if (!c || arrasto?.moveu) return;
    ultimoToque = Date.now();
    if (c.classList.contains("frente")) return $("#h3dBt").click();
    let d = (Number(c.dataset.i) - idx() + N) % N; if (d > N / 2) d -= N; girar(d);
  });
  // arrastar / deslizar
  box.addEventListener("pointerdown", e => { if (e.target.closest(".h3d-ctrl,.h3d-bt")) return; arrasto = { x: e.clientX, p: pos, moveu: false }; });
  addEventListener("pointermove", e => {
    if (!arrasto) return; const dx = e.clientX - arrasto.x;
    if (Math.abs(dx) > 6) { arrasto.moveu = true; pos = arrasto.p - dx / (cards[0].offsetWidth * .8); pintar(true); }
  });
  addEventListener("pointerup", () => { if (!arrasto) return; if (arrasto.moveu) { ultimoToque = Date.now(); pos = Math.round(pos); pintar(); } setTimeout(() => arrasto = null, 0); });
  addEventListener("resize", () => pintar(true));
  // inclinação com o mouse (computador)
  if (!calma && matchMedia("(hover: hover)").matches) {
    box.addEventListener("pointermove", e => { const r = box.getBoundingClientRect(); mundo.style.setProperty("--mx", ((e.clientX - r.left) / r.width - .5).toFixed(3)); mundo.style.setProperty("--my", ((e.clientY - r.top) / r.height - .5).toFixed(3)); });
    box.addEventListener("pointerleave", () => { mundo.style.setProperty("--mx", 0); mundo.style.setProperty("--my", 0); });
  }
  pintar(); iniciar();
  requestAnimationFrame(() => box.classList.add("pronto"));
})();

// ---------- topo: foto da fachada ao fundo (aproximação suave ao rolar) ----------
(() => {
  const f = $("#heroFoto"); if (!f) return;
  requestAnimationFrame(() => f.classList.add("pronto"));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let pend = false;
  const rolar = () => { pend = false; const y = Math.min(scrollY, innerHeight); f.style.setProperty("--hy", (y * .25).toFixed(1) + "px"); f.style.setProperty("--hz", (1 + y / innerHeight * .06).toFixed(3)); };
  addEventListener("scroll", () => { if (!pend) { pend = true; requestAnimationFrame(rolar); } }, { passive: true });
})();

// ---------- topo: fachada em 3D (inclina com o mouse / com o toque) ----------
(() => {
  const cena = $("#fachCena"); if (!cena) return;
  const calma = matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => cena.classList.add("pronto"));
  if (calma) return;
  // x, y entre -0.5 e 0.5: inclina o cartão e leva o reflexo de luz junto
  const mover = (x, y) => {
    const v = cena.style;
    v.setProperty("--rx", (y * -10).toFixed(2) + "deg"); v.setProperty("--ry", (x * 14).toFixed(2) + "deg");
    v.setProperty("--lx", (50 + x * 90).toFixed(1) + "%"); v.setProperty("--ly", (50 + y * 90).toFixed(1) + "%");
    v.setProperty("--px", (x * -14).toFixed(1) + "px"); v.setProperty("--py", (y * -14).toFixed(1) + "px");
  };
  const toque = matchMedia("(hover: none)").matches;
  if (!toque) {
    cena.addEventListener("pointermove", e => { cena.classList.add("ativa"); const r = cena.getBoundingClientRect(); mover((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5); });
    cena.addEventListener("pointerleave", () => { cena.classList.remove("ativa"); mover(0, 0); });
  } else {
    // celular: a fachada gira suavemente conforme a página rola
    let pend = false;
    const rolar = () => { pend = false; const r = cena.getBoundingClientRect(); const t = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)); mover(t * -.45, t * .5); };
    addEventListener("scroll", () => { if (!pend) { pend = true; requestAnimationFrame(rolar); } }, { passive: true }); rolar();
  }
})();

$("#equipeGrid").innerHTML = PROFISSIONAIS.map(p => `
  <article class="pf" id="pf-${p.id}">
    <div class="pf-foto"><span class="pf-glow" aria-hidden="true"></span>${recorte(p, `${p.nome}, ${p.titulo}`)}${p.registro ? `<span class="pf-reg">${esc(p.registro)}</span>` : ""}<span class="pf-area">${esc(p.areas[0])}</span></div>
    <div class="pf-tx">
      <p class="pf-tit">${esc(p.titulo)}</p>
      <h3>${esc(p.nome)}</h3>
      ${p.instagram ? `<a class="pf-ig" href="https://www.instagram.com/${esc(p.instagram)}" target="_blank" rel="noopener" aria-label="Instagram de ${esc(p.nome)}: @${esc(p.instagram)}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-ig"/></svg>@${esc(p.instagram)}</a>` : ""}
      <p class="pf-disp" data-disp="${p.id}"><i></i><span>Agenda online aberta</span></p>
      <p class="pf-cham">${esc(p.chamada)}</p>
      <div class="pf-tags">${p.areas.map(a => `<span>${esc(a)}</span>`).join("")}</div>
      <details><summary>Conheça o trabalho de ${esc(primeiroNome(p))}</summary><p class="pf-sobre">${esc(p.sobre)}</p><ul>${p.faz.map(f => `<li>${esc(f)}</li>`).join("")}</ul></details>
      <div class="pf-bts">
        <button class="btn btn-pri btn-brilho" data-agendar="${p.id}" aria-label="Agendar horário com ${esc(p.nome)}">Agendar horário <svg class="bt-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
        <a class="btn btn-zap-out" target="_blank" rel="noopener" aria-label="Dúvida no WhatsApp sobre atendimento com ${esc(p.nome)}" href="${zap(zapNumero(p), `Olá! Vim pelo site da Clínica Corpus e tenho uma dúvida sobre o atendimento ${p.servicos.includes("psicanalise") ? "de psicanálise" : "de nutrição"} com ${p.nome} (${p.areas.slice(0, 2).join(", ").toLowerCase()}).`)}"><svg class="bt-zap" viewBox="0 0 32 32" aria-hidden="true"><use href="#ic-zap"/></svg> Dúvida no WhatsApp</a>
      </div>
    </div>
  </article>`).join("");

$("#rodEquipe").innerHTML = PROFISSIONAIS.map(p =>
  `<div><b>${esc(p.nome)}</b><span>${esc(p.titulo)}${p.registro ? " · " + esc(p.registro) : ""}</span>${p.instagram ? `<a class="rod-ig" href="https://www.instagram.com/${esc(p.instagram)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-ig"/></svg>@${esc(p.instagram)}</a>` : ""}</div>`).join("");

// ---------- guia "qual é o seu objetivo" ----------
const GUIA = [
  { t: "Emagrecer com saúde", ids: ["breno", "roberta"], r: "Para emagrecer preservando músculo, com medidas a cada retorno.", a: "Sem dieta da moda e sem culpa: um plano que cabe na sua rotina e respeita o seu ritmo." },
  { t: "Ganhar massa ou render no esporte", ids: ["breno"], r: "Estratégia para treino, composição corporal e recuperação.", a: "O seu treino merece uma estratégia à altura, com medidas que mostram a evolução." },
  { t: "Gestação, amamentação ou meu filho", ids: ["valeria"], r: "Nutrição da tentante, da gestante, da mãe e da criança.", a: "Cada fase traz as suas dúvidas, e você não precisa passar por elas sozinha." },
  { t: "Vou fazer ou já fiz bariátrica", ids: ["breno", "viviane"], r: "Preparo e acompanhamento da cirurgia, com apoio emocional para a nova relação com a comida.", a: "Antes e depois da cirurgia, você tem apoio no prato e na cabeça." },
  { t: "Tratamento de câncer ou doença renal", ids: ["roberta"], r: "Nutrição ajustada ao tratamento e aos seus exames.", a: "A alimentação pode ser aliada do seu tratamento, com delicadeza e precisão." },
  { t: "Cuidar de alguém com 60+", ids: ["roberta"], r: "Força, massa muscular e autonomia no envelhecimento.", a: "Força e autonomia se constroem em qualquer idade, com cuidado e paciência." },
  { t: "Diabetes, colesterol ou pressão alta", ids: ["breno", "roberta"], r: "Alimentação como parte do tratamento, em conjunto com seu médico.", a: "Comer bem também é tratamento, sem abrir mão do sabor." },
  { t: "Ansiedade, compulsão ou culpa ao comer", ids: ["viviane"], r: "Escuta psicanalítica para o que a dieta sozinha não resolve.", a: "Aqui você é ouvido sem julgamento, no seu tempo." }
];
const guiaOps = $("#guiaOps"), guiaRes = $("#guiaRes");
guiaOps.innerHTML = GUIA.map((g, i) => `<button class="guia-op" role="listitem" aria-pressed="${i === 0}" data-i="${i}">${esc(g.t)}</button>`).join("");
// Mostra na hora o profissional indicado, com acolhimento e os dois caminhos (agenda e WhatsApp).
function pintarGuia(i) {
  const g = GUIA[i];
  $$(".guia-op", guiaOps).forEach(x => x.setAttribute("aria-pressed", x.dataset.i === String(i)));
  guiaRes.innerHTML = `<p class="gr-acol">“${esc(g.a)}”</p><p><b>O que a clínica oferece:</b> ${esc(g.r)}</p><div class="gr-bts gr-bts-cl">` +
    `<button class="btn btn-pri btn-brilho" data-area="${esc(g.t)}" data-ids="${g.ids.join(",")}">Agendar avaliação <svg class="bt-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>` +
    `<a class="btn btn-zap-out" target="_blank" rel="noopener" href="${zap(CLINICA.whatsapp, `Olá! Vim pelo site da Clínica Corpus. Meu objetivo é: ${g.t.toLowerCase()}. Podem me ajudar?`)}"><svg class="bt-zap" viewBox="0 0 32 32" aria-hidden="true"><use href="#ic-zap"/></svg> Tirar dúvida no WhatsApp</a></div>`;
}
guiaOps.addEventListener("click", e => {
  const b = e.target.closest(".guia-op"); if (!b) return;
  pintarGuia(Number(b.dataset.i));
  if (!matchMedia("(min-width: 901px)").matches) guiaRes.scrollIntoView({ behavior: "smooth", block: "nearest" });
});
pintarGuia(0);

// ---------- exames (abas) ----------
const abas = $$(".ex-tabs [role=tab]");
abas.forEach((t, i) => {
  t.addEventListener("click", () => abas.forEach(x => {
    const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; $("#" + x.getAttribute("aria-controls")).hidden = !on;
  }));
  t.tabIndex = t.getAttribute("aria-selected") === "true" ? 0 : -1;
  t.addEventListener("keydown", e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const n = abas[(i + d + abas.length) % abas.length]; n.click(); n.focus();
  });
});

// ---------- Corpo + Mente + Medida ----------
const cmmAbas = $$(".cmm-ops [role=tab]"), cmmVis = $(".cmm-vis");
cmmAbas.forEach((t, i) => {
  t.addEventListener("click", () => cmmAbas.forEach(x => {
    const on = x === t, p = $("#" + x.getAttribute("aria-controls"));
    x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; p.hidden = !on;
    if (on && cmmVis) cmmVis.dataset.on = p.dataset.on;
  }));
  t.addEventListener("keydown", e => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const n = cmmAbas[(i + d + cmmAbas.length) % cmmAbas.length]; n.click(); n.focus();
  });
});

// ---------- agendamento ----------
const st = { prof: null, serv: null, mes: null, dia: null, hora: null, dias: {}, demo: false, emprecard: false, plano: false, paciente: false };
const passos = $$(".agd-passos li");
// indicador de 6 passos: profissional, serviço, data, horário, dados, WhatsApp
function marcarPasso(i) {
  passos.forEach(li => { const p = Number(li.dataset.p); li.classList.toggle("on", p === i); li.classList.toggle("feito", p < i); if (p === i) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
}
function etapa(n) {
  $$(".agd-et").forEach(e => e.hidden = Number(e.dataset.et) !== n);
  marcarPasso({ 1: 1, 2: 2, 3: 3, 4: 5, 5: 6 }[n]);
}
// A agenda abre já no quadro de escolha, com todos os profissionais à vista.
const rolarAgenda = () => $("#agd").scrollIntoView({ behavior: "smooth", block: "start" });
document.addEventListener("click", e => {
  const a = e.target.closest('a[href="#agendar"]');
  if (!a) return;
  e.preventDefault(); rolarAgenda();
});

$("#agdProfs").innerHTML = PROFISSIONAIS.map(p =>
  `<button class="ap" data-prof="${p.id}"><span class="ap-foto">${recorte(p)}</span><div><b>${esc(p.nome)}</b><span>${esc(p.titulo)} · ${esc(p.areas.slice(0, 2).join(", "))}</span><em class="ap-cta">Ver horários <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></em></div></button>`).join("");

function filtrarProfs(serv, ids = null, titulo = "") {
  $$("#agdProfs .ap").forEach(b => b.hidden = (ids && !ids.includes(b.dataset.prof)) || (Boolean(serv) && !ids && !prof(b.dataset.prof).servicos.includes(serv)));
  $("#agdT1").textContent = titulo || (serv && !ids ? `Quem fará a sua ${SERVICOS[serv].nome.toLowerCase()}?` : "Com quem você quer agendar?");
  $("#agdTodos").hidden = !(serv || ids);
}
// Leva à agenda já filtrando profissionais e serviço. Com um só profissional, abre direto o calendário.
function irAgenda({ ids = null, serv = null, obs = "", titulo = "" } = {}) {
  if (serv && !ids) ids = PROFISSIONAIS.filter(p => p.servicos.includes(serv)).map(p => p.id);
  st.servPend = serv; st.obsPend = obs;
  filtrarProfs(serv, ids, titulo);
  if (ids && ids.length === 1) escolherProf(ids[0]); else etapa(1);
  rolarAgenda();
}
function escolherProf(id) {
  st.prof = prof(id); st.serv = null;
  if (st.servPend) {
    const s = st.prof.servicos.includes(st.servPend) ? st.servPend : st.prof.servicos[0];
    st.servPend = null; return escolherServ(s);
  }
  $("#agdServs").innerHTML = st.prof.servicos.map(s =>
    `<button class="as" data-serv="${s}"><div><b>${esc(SERVICOS[s].nome)}</b><span>${esc(SERVICOS[s].resumo)}</span></div><i>${SERVICOS[s].min} min</i></button>`).join("");
  if (st.prof.servicos.length === 1) return escolherServ(st.prof.servicos[0]);
  etapa(2);
}
function resumo(extra = "") {
  return `${foto(st.prof, "", "")}<div><b>${esc(st.prof.nome)}</b><span>${esc(SERVICOS[st.serv].nome)} · ${SERVICOS[st.serv].min} min${extra}</span></div>`;
}
function escolherServ(s) {
  st.serv = s; st.dia = null; st.hora = null;
  $("#agdResumo3").innerHTML = resumo();
  const hoje = new Date(); st.mes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  etapa(3); carregarMes();
}

document.addEventListener("click", e => {
  const sp = e.target.closest("[data-agendar-serv]");
  if (sp) return irAgenda({ serv: sp.dataset.agendarServ });
  const ex = e.target.closest("[data-exame-tab]");
  if (ex) { $("#" + ex.dataset.exameTab).click(); return $("#exames").scrollIntoView({ behavior: "smooth", block: "start" }); }
  const ar = e.target.closest("[data-area][data-ids]");
  if (ar) return irAgenda({ ids: ar.dataset.ids.split(","), serv: "consulta", obs: `Área de interesse: ${ar.dataset.area}.`, titulo: `${ar.dataset.area}: escolha o profissional` });
  const a = e.target.closest("[data-agendar]");
  if (a) { st.servPend = null; st.obsPend = ""; filtrarProfs(null); escolherProf(a.dataset.agendar); rolarAgenda(); return; }
  if (e.target.closest("#agdTodos")) { st.servPend = null; st.obsPend = ""; return filtrarProfs(null); }
  const p = e.target.closest("[data-prof]"); if (p) return escolherProf(p.dataset.prof);
  const s = e.target.closest("[data-serv]"); if (s) return escolherServ(s.dataset.serv);
  const v = e.target.closest("[data-ir]"); if (v) { if (v.dataset.ir === "1") { st.servPend = null; filtrarProfs(null); } return etapa(Number(v.dataset.ir)); }
  if (e.target.closest(".js-emp")) st.emprecard = true;
  if (e.target.closest(".js-plano")) st.plano = true;
  if (e.target.closest('[data-pac="consulta"]')) {
    st.paciente = true;
    return irAgenda({ ids: PROFISSIONAIS.map(p => p.id), serv: "consulta", obs: "Já sou paciente: nova consulta.", titulo: "Nova consulta: com quem você quer agendar?" });
  }
});

const nomeMes = m => { const t = new Date(m + "-15T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };
const somaMes = (m, n) => { const [y, mm] = m.split("-").map(Number); const d = new Date(y, mm - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const mesAtual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const dataLonga = d => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

$("#calAnt").addEventListener("click", () => { st.mes = somaMes(st.mes, -1); carregarMes(); });
$("#calProx").addEventListener("click", () => { st.mes = somaMes(st.mes, 1); carregarMes(); });

async function buscarMes() {
  const q = new URLSearchParams({ profissional: st.prof.id, servico: st.serv, mes: st.mes });
  try {
    const r = await fetch("api/mes?" + q, { headers: { accept: "application/json" } });
    const ct = r.headers.get("content-type") || "";
    if (!ct.includes("json")) throw new Error("sem_api");
    const d = await r.json();
    if (d.erro) return { erro: d.erro };
    return { dias: d.dias, demo: Boolean(d.demo) };
  } catch {
    // site aberto sem o servidor (prévia): calcula horários de demonstração no navegador
    return { dias: mesDisponivel(st.prof, st.serv, st.mes), demo: true };
  }
}

async function carregarMes() {
  const grid = $("#calDias");
  $("#calMes").textContent = nomeMes(st.mes);
  $("#calAnt").disabled = st.mes <= mesAtual();
  $("#calProx").disabled = st.mes >= somaMes(mesAtual(), 2);
  grid.innerHTML = `<p class="cal-carr">Consultando a agenda de ${esc(primeiroNome(st.prof))}…</p>`;
  $("#horasGrid").innerHTML = ""; $("#horasT").textContent = "Escolha um dia no calendário";
  const mes = st.mes, res = await buscarMes();
  if (mes !== st.mes) return;
  if (res.erro) { grid.innerHTML = `<p class="cal-carr">Não conseguimos consultar a agenda agora. <a class="lk" href="${zap(zapNumero(st.prof), "Olá! Quero agendar um horário.")}" target="_blank" rel="noopener">Agende pelo WhatsApp</a>.</p>`; return; }
  st.dias = res.dias; st.demo = res.demo;
  const [y, m] = st.mes.split("-").map(Number);
  const primeiro = new Date(y, m - 1, 1).getDay(), total = new Date(y, m, 0).getDate();
  const hojeStr = new Date().toLocaleDateString("sv-SE");
  let h = "<span></span>".repeat(primeiro);
  for (let d = 1; d <= total; d++) {
    const ds = `${st.mes}-${String(d).padStart(2, "0")}`, livre = st.dias[ds];
    const hoje = ds === hojeStr ? " hoje" : "";
    h += livre
      ? `<button class="${hoje}" data-dia="${ds}" aria-pressed="false" aria-label="${dataLonga(ds)}, ${livre.length} horários">${d}</button>`
      : `<span class="${hoje}" aria-hidden="true">${d}</span>`;
  }
  grid.innerHTML = h;
  const primeiroLivre = Object.keys(st.dias)[0];
  if (!primeiroLivre) {
    $("#horasT").textContent = "Sem horários livres neste mês";
    $("#horasGrid").innerHTML = `<p class="horas-vazio">Veja o próximo mês ou fale com a clínica pelo WhatsApp.</p>`;
  } else if (matchMedia("(min-width: 901px)").matches) escolherDia(primeiroLivre);
}

$("#calDias").addEventListener("click", e => { const b = e.target.closest("[data-dia]"); if (b) { escolherDia(b.dataset.dia, true); marcarPasso(4); } });
function escolherDia(ds, rolar) {
  st.dia = ds;
  $$("#calDias [data-dia]").forEach(b => b.setAttribute("aria-pressed", b.dataset.dia === ds));
  $("#horasT").textContent = dataLonga(ds).replace(/^./, c => c.toUpperCase());
  $("#horasGrid").innerHTML = st.dias[ds].map(h => `<button data-hora="${h}">${h}</button>`).join("");
  if (rolar && !matchMedia("(min-width: 901px)").matches) $(".horas").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
$("#horasGrid").addEventListener("click", e => {
  const b = e.target.closest("[data-hora]"); if (!b) return;
  st.hora = b.dataset.hora;
  $("#agdResumo4").innerHTML = resumo(` · ${dataLonga(st.dia)}, ${st.hora}`);
  $("#agdForm [name=emprecard]").checked = st.emprecard;
  $("#agdForm [name=plano]").checked = st.plano;
  if (st.paciente) $("#agdForm [name=vinculo][value=paciente]").checked = true;
  const obs = $("#agdForm [name=observacoes]");
  obs.value = st.obsPend || "";
  mostrarContexto();
  $("#formErro").textContent = "";
  etapa(4);
  $("#agd").scrollIntoView({ behavior: "smooth", block: "start" });
});

// observação que veio da calculadora ou do guia: aparece no resumo e segue para o profissional
function mostrarContexto() {
  const box = $("#agdContexto"), v = $("#agdForm [name=observacoes]").value;
  box.hidden = !v; box.querySelector("span").textContent = v ? `Vai junto para o profissional: ${v}` : "";
}
$("#agdContextoX").addEventListener("click", () => { $("#agdForm [name=observacoes]").value = ""; st.obsPend = ""; mostrarContexto(); });

// máscara do telefone
$("#agdForm [name=telefone]").addEventListener("input", e => {
  let v = e.target.value.replace(/\D/g, "").slice(0, 11);
  if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, v.length - 4)}-${v.slice(-4)}`;
  else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
  e.target.value = v;
});

const ERROS = {
  horario_indisponivel: "Esse horário acabou de ser ocupado. Escolha outro, por favor.",
  agenda_indisponivel: "Não conseguimos gravar na agenda agora. Tente de novo ou agende pelo WhatsApp.",
  contato_invalido: "Confira o nome e o WhatsApp.",
  consentimento: "Marque a autorização de uso dos dados para continuar."
};

$("#agdForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, erro = $("#formErro"), bt = $("#btEnviar");
  const dados = {
    profissional: st.prof.id, servico: st.serv, data: st.dia, hora: st.hora,
    nome: f.nome.value.trim(), telefone: f.telefone.value, email: f.email.value.trim(),
    observacoes: f.observacoes.value.trim(), primeira: f.vinculo.value !== "paciente", paciente: f.vinculo.value === "paciente", emprecard: f.emprecard.checked, plano: f.plano.checked,
    consentimento: f.consentimento.checked, site: f.site.value
  };
  if (dados.nome.length < 3) return erro.textContent = "Informe seu nome completo.";
  if (dados.telefone.replace(/\D/g, "").length < 10) return erro.textContent = "Informe um WhatsApp com DDD.";
  if (!dados.consentimento) return erro.textContent = ERROS.consentimento;
  erro.textContent = ""; bt.disabled = true; bt.textContent = "Reservando…";
  let ok = false, demo = st.demo;
  try {
    const r = await fetch("api/agendar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(dados) });
    if (!(r.headers.get("content-type") || "").includes("json")) throw new Error("sem_api");
    const d = await r.json();
    if (d.erro) { erro.textContent = ERROS[d.erro] || "Não foi possível agendar. Tente novamente."; if (d.erro === "horario_indisponivel") setTimeout(() => { etapa(3); carregarMes(); }, 1800); }
    else { ok = true; demo = Boolean(d.demo); st.checkin = d.checkin || null; }
  } catch { ok = true; demo = true; }
  bt.disabled = false; bt.textContent = "Confirmar agendamento";
  if (ok) sucesso(dados, demo);
});

function sucesso(d, demo) {
  const p = st.prof, s = SERVICOS[st.serv];
  const quando = `${dataLonga(d.data)}, às ${d.hora}`;
  $("#okTitulo").textContent = demo ? "Pré-agendamento feito!" : "Horário reservado!";
  $("#okTexto").textContent = `${s.nome} com ${p.nome}, ${quando}. Para concluir, confirme pelo WhatsApp com um toque: a mensagem já está pronta. Endereço: ${CLINICA.endereco}, ${CLINICA.cidade}.`;
  const msg = [
    `Olá, ${primeiroNome(p)}! Agendei pelo site da Clínica Corpus:`,
    ``, `*${s.nome}*`, `${quando.replace(/^./, c => c.toUpperCase())}`, `Nome: ${d.nome}`,
    d.observacoes ? d.observacoes : "",
    d.emprecard ? "Sou beneficiário(a) Emprecard." : "", d.plano ? "Tenho plano de saúde (desconto de 50%)." : "", d.paciente ? "Já sou paciente da clínica." : "É a minha primeira vez na clínica.",
    ``, `Pode confirmar, por favor?`
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
  $("#okZap").href = zap(zapNumero(p), msg);
  const ini = instante(d.data, d.hora), fim = new Date(ini.getTime() + s.min * 60e3);
  const z = dt => dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const titulo = `${s.nome} · ${p.nome} (Clínica Corpus)`;
  const local = `${CLINICA.nome}, ${CLINICA.endereco}, ${CLINICA.cidade}`;
  $("#okCal").href = "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: titulo, dates: `${z(ini)}/${z(fim)}`, location: local, details: `Dúvidas: WhatsApp ${CLINICA.whatsappExibicao}` });
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clinica Corpus//PT-BR", "BEGIN:VEVENT", `UID:${Date.now()}@clinicacorpus`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(ini)}`, `DTEND:${z(fim)}`, `SUMMARY:${titulo}`, `LOCATION:${local.replace(/,/g, "\\,")}`, "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Lembrete", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  $("#okIcs").href = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics);
  prepararPreConsulta();
  etapa(5);
  passos.forEach(li => { li.classList.remove("on"); li.classList.add("feito"); });
  $("#agd").scrollIntoView({ behavior: "smooth", block: "start" });
}
// pré-consulta opcional: só aparece quando a consulta foi gravada de verdade (o servidor devolve o link)
function prepararPreConsulta() {
  const f = $("#preCons"); f.reset(); $("#preErro").textContent = ""; $("#preOk").hidden = true;
  f.hidden = !st.checkin;
}
$("#prePular").addEventListener("click", () => { $("#preCons").hidden = true; });
$("#preCons").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, erro = $("#preErro"), bt = $("#preEnviar");
  const dados = { checkin: st.checkin, objetivo: f.objetivo.value.trim(), medicamentos: f.medicamentos.value.trim(), exames: f.exames.value, observacoes: f.observacoes.value.trim() };
  if (!dados.objetivo && !dados.medicamentos && !dados.exames && !dados.observacoes) return erro.textContent = "Preencha ao menos um campo ou toque em \"Agora não\".";
  if (!f.aceite.checked) return erro.textContent = "Marque a autorização para enviar.";
  erro.textContent = ""; bt.disabled = true; bt.textContent = "Enviando…";
  try {
    const r = await fetch("api/pre-consulta", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(dados) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.erro) erro.textContent = d.erro === "link_invalido" ? "Este agendamento não aceita mais pré-consulta. Fale com a clínica pelo WhatsApp." : "Não foi possível enviar agora. Tente de novo.";
    else { f.hidden = true; $("#preOk").hidden = false; }
  } catch { erro.textContent = "Sem conexão. Tente de novo."; }
  bt.disabled = false; bt.textContent = "Enviar pré-consulta";
});
$("#agdNovo").addEventListener("click", () => { st.checkin = null; $("#agdForm").reset(); st.emprecard = false; st.plano = false; st.paciente = false; st.servPend = null; st.obsPend = ""; filtrarProfs(null); etapa(1); });

// ---------- contadores animados ----------
function contar(el) {
  const fim = parseFloat(el.dataset.n), dec = Number(el.dataset.dec || 0), t0 = performance.now(), dur = 1100;
  const passo = t => { const k = Math.min(1, (t - t0) / dur), v = fim * (1 - Math.pow(1 - k, 3));
    el.textContent = v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec }); if (k < 1) requestAnimationFrame(passo); };
  requestAnimationFrame(passo);
}
const ioN = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { contar(e.target); ioN.unobserve(e.target); } }), { threshold: .6 }) : null;
if (ioN) $$("[data-n]").forEach(el => ioN.observe(el));
abas.forEach(t => t.addEventListener("click", () => $$("#" + t.getAttribute("aria-controls") + " [data-n]").forEach(contar)));

// ---------- barra de progresso e barra fixa no celular ----------
const prog = $("#progresso"), barra = $("#barraCel"), heroEl = $(".hero"), agdSec = $("#agendar");
function aoRolar2() {
  const h = document.documentElement, max = h.scrollHeight - h.clientHeight;
  prog.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  const r = agdSec.getBoundingClientRect();
  const naAgenda = r.top < innerHeight * .6 && r.bottom > innerHeight * .3;
  if (barra) barra.classList.toggle("on", scrollY > heroEl.offsetHeight * .7 && !naAgenda);
  $$(".zap-flut, .ig-flut").forEach(el => el.classList.toggle("depois-topo", scrollY > heroEl.offsetHeight * .7 && !naAgenda));
}
addEventListener("scroll", aoRolar2, { passive: true }); aoRolar2();

// ---------- calculadora de gasto calórico ----------
const ATIV = [[1.2, "Sedentária (sem exercícios)"], [1.375, "Leve (1 a 3 treinos por semana)"], [1.55, "Moderada (3 a 5 treinos por semana)"], [1.725, "Intensa (6 a 7 treinos por semana)"], [1.9, "Muito intensa (atleta ou trabalho físico)"]];
const calc = $("#calc");
const lerNum = el => Number(el.textContent.replace(/\D/g, "")) || 0;
let ultimo = { tmb: lerNum($("#calcTmb")), get: lerNum($("#calcGet")) };
function animar(el, de, ate) {
  const t0 = performance.now();
  const f = t => { const k = Math.min(1, (t - t0) / 600), v = Math.round(de + (ate - de) * (1 - Math.pow(1 - k, 3))); el.textContent = v.toLocaleString("pt-BR"); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function calcular() {
  const f = calc.elements, sexo = f.sexo.value, i = +f.idade.value, p = +f.peso.value, a = +f.altura.value, at = ATIV[+f.ativ.value];
  $("#calcAtivTx").textContent = at[1];
  const lim = { idade: [15, 100, "idade entre 15 e 100 anos"], peso: [30, 300, "peso entre 30 e 300 kg"], altura: [120, 220, "altura entre 120 e 220 cm"] };
  const errados = Object.entries(lim).filter(([k, [mn, mx]]) => { const v = +f[k].value, ruim = !f[k].value || !(v >= mn && v <= mx); f[k].setAttribute("aria-invalid", ruim); f[k].closest("label").classList.toggle("calc-erro", ruim); return ruim; });
  calc.classList.toggle("calc-invalido", errados.length > 0);
  if (errados.length) { $("#calcVar").innerHTML = `Confira: ${errados.map(([, l]) => l[2]).join(", ")}.`; return false; }
  const tmb = Math.round(10 * p + 6.25 * a - 5 * i + (sexo === "m" ? 5 : -161)), get = Math.round(tmb * at[0]);
  animar($("#calcTmb"), ultimo.tmb, tmb); animar($("#calcGet"), ultimo.get, get);
  ultimo = { tmb, get };
  $("#calcVar").innerHTML = `A fórmula estima <b>${get.toLocaleString("pt-BR")} kcal</b>, mas o metabolismo real pode variar até 25% para mais ou para menos.`;
  return true;
}
calc.addEventListener("input", calcular);
calcular();
$("#calcCta").addEventListener("click", () => {
  if (calcular() === false) return calc.querySelector("[aria-invalid=true]").focus();
  const obs = `Fiz a estimativa no site (deu ${ultimo.get.toLocaleString("pt-BR")} kcal/dia) e gostaria de medir meu gasto real.`;
  irAgenda({ serv: "calorimetria", obs, titulo: "Quem fará a sua calorimetria indireta?" });
});

// ---------- WhatsApp contextual, status, disponibilidade ----------

const MSG_SEC = {
  especialidades: () => "Olá! Vim pelo site da Clínica Corpus e quero saber qual especialista é indicado para o meu caso.",
  exames: () => `Olá! Vim pelo site da Clínica Corpus e tenho dúvidas sobre o exame de ${($(".ex-tabs [aria-selected=true]") || {}).textContent || "bioimpedância"}.`,
  calculadora: () => `Olá! Fiz a estimativa no site da Clínica Corpus (${ultimo.get.toLocaleString("pt-BR")} kcal/dia) e quero medir o meu gasto real com a calorimetria indireta.`,
  equipe: () => "Olá! Vim pelo site da Clínica Corpus e quero saber com qual profissional devo agendar.",
  agendar: () => st.prof ? `Olá! Estou agendando pelo site da Clínica Corpus com ${st.prof.nome} e preciso de ajuda.` : "Olá! Estou agendando pelo site da Clínica Corpus e preciso de ajuda.",
  emprecard: () => "Olá! Sou beneficiário Emprecard e quero agendar na Clínica Corpus.",
  pagamento: () => "Olá! Vim pelo site da Clínica Corpus e quero saber os valores e as formas de pagamento.",
  paciente: () => "Olá! Já sou paciente da Clínica Corpus e preciso de ajuda.",
  prova: () => "Olá! Fui atendido na Clínica Corpus e quero deixar um comentário.",
  duvidas: () => "Olá! Vim pelo site da Clínica Corpus e tenho uma dúvida antes de agendar.",
  contato: () => "Olá! Vim pelo site da Clínica Corpus e quero informações sobre como chegar."
};
const secoes = Object.keys(MSG_SEC).map(id => $("#" + id)).filter(Boolean);
function zapContexto() {
  let atual = null;
  secoes.forEach(sec => { if (sec.getBoundingClientRect().top < innerHeight * .45) atual = sec.id; });
  const msg = atual ? MSG_SEC[atual]() : "Olá! Vim pelo site da Clínica Corpus e gostaria de agendar um atendimento.";
  $$(".js-zap-ctx").forEach(a => a.href = zap(CLINICA.whatsapp, msg));
}
addEventListener("scroll", zapContexto, { passive: true });
$$(".js-zap-ctx").forEach(a => a.addEventListener("pointerdown", zapContexto));
zapContexto();

// status de atendimento (horário padrão da clínica, fuso de Sete Lagoas)
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
function statusAtendimento() {
  const semana = PROFISSIONAIS[0].semana, agora = new Date();
  const partes = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: CLINICA.tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(agora).map(x => [x.type, x.value]));
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(partes.weekday), hm = `${partes.hour}:${partes.minute}`;
  const hoje = semana[dia] || [];
  const faixa = hoje.find(([a, b]) => hm >= a && hm < b);
  if (faixa) return { aberto: true, tx: `Atendendo agora · até ${faixa[1]}` };
  const prox = hoje.find(([a]) => hm < a);
  if (prox) return { aberto: false, tx: `Fechado agora · abre hoje às ${prox[0]}` };
  for (let k = 1; k <= 7; k++) { const d = (dia + k) % 7; if (semana[d] && semana[d].length) return { aberto: false, tx: `Fechado agora · abre ${k === 1 ? "amanhã" : DIAS[d]} às ${semana[d][0][0]}` }; }
  return { aberto: false, tx: "Atendimento com hora marcada" };
}
function pintarStatus() {
  const s = statusAtendimento(), el = $("#bcStatus"); if (el) { el.classList.toggle("aberto", s.aberto); $("span", el).textContent = s.aberto ? "· aberto agora" : "· agende 24h pelo site"; }
  const ir = $("#irStatus"); if (ir) { ir.textContent = s.tx; ir.classList.toggle("aberto", s.aberto); }
}
pintarStatus(); setInterval(pintarStatus, 60e3);

// selo de disponibilidade de cada profissional (primeiro horário livre)
async function proximoHorario(p) {
  const serv = p.servicos[0];
  for (let k = 0; k < 2; k++) {
    const m = somaMes(mesAtual(), k);
    let dias;
    try {
      const r = await fetch("api/mes?" + new URLSearchParams({ profissional: p.id, servico: serv, mes: m }), { headers: { accept: "application/json" } });
      if (!(r.headers.get("content-type") || "").includes("json")) throw 0;
      const d = await r.json(); if (d.erro) return null; dias = d.dias;
    } catch { dias = mesDisponivel(p, serv, m); }
    const dia = Object.keys(dias || {}).sort()[0];
    if (dia) return { dia, hora: dias[dia][0] };
  }
  return null;
}
const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: CLINICA.tz });
PROFISSIONAIS.forEach(async p => {
  const el = $(`[data-disp="${p.id}"] span`); if (!el) return;
  const h = await proximoHorario(p); if (!h) return;
  const amanha = new Date(Date.now() + 864e5).toLocaleDateString("sv-SE", { timeZone: CLINICA.tz });
  const quando = h.dia === hojeISO() ? "hoje" : h.dia === amanha ? "amanhã" : new Date(h.dia + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "");
  const dias = Math.round((new Date(h.dia + "T12:00:00") - new Date(hojeISO() + "T12:00:00")) / 864e5);
  el.textContent = dias <= 6 ? "Horários livres esta semana" : `Próximo horário: ${quando}, ${h.hora}`;
  el.parentNode.title = `Próximo horário livre: ${quando}, ${h.hora}`;
});

// prova social: nota do Google e depoimentos só quando informados em clinica.js
if (CLINICA.avaliacaoGoogle && CLINICA.avaliacaoGoogle.nota) {
  const g = CLINICA.avaliacaoGoogle;
  $("#provaSelo").innerHTML = `<i aria-hidden="true">★</i> ${esc(g.nota)} · Avaliações de pacientes em Sete Lagoas`;
}
if ((CLINICA.depoimentos || []).length) {
  $("#provaCards").innerHTML = CLINICA.depoimentos.slice(0, 3).map(x => `<article class="pc pc-dep"><span class="pc-ic" aria-hidden="true">“</span><p>${esc(x.texto)}</p><span class="pc-tag">${esc(x.nome)}${x.contexto ? " · " + esc(x.contexto) : ""}</span></article>`).join("");
}

// ---------- formas de pagamento (só as confirmadas em clinica.js) ----------
if ((CLINICA.pagamento || []).length) $("#pagFormas").innerHTML = CLINICA.pagamento.map(f => `<li>${esc(f)}</li>`).join("");

// ---------- avaliações: link do Google, avaliações reais e comentários ----------
if (CLINICA.googleAvaliar) $("#provaGoogle").href = CLINICA.googleAvaliar;
const estrelas = n => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));
fetch("api/avaliacoes", { headers: { accept: "application/json" } })
  .then(r => (r.headers.get("content-type") || "").includes("json") ? r.json() : null)
  .then(g => {
    if (!g || !g.ativo) return;
    if (g.avaliar && !CLINICA.googleAvaliar) $("#provaGoogle").href = g.avaliar;
    if (g.nota) $("#provaSelo").innerHTML = `<i aria-hidden="true">★</i> ${esc(String(g.nota).replace(".", ","))} no Google · ${g.total ? esc(g.total) + " avaliações de pacientes" : "avaliações de pacientes"} em Sete Lagoas`;
    const revs = (g.reviews || []).filter(x => x.texto);
    if (!revs.length) return;
    $("#provaCards").innerHTML = revs.slice(0, 6).map(x => `<article class="pc pc-g"><span class="pc-ic" aria-hidden="true">G</span><span class="pc-estr" aria-label="${x.nota} de 5 estrelas">${estrelas(x.nota)}</span><p>“${esc(x.texto)}”</p><span class="pc-tag pc-autor">${x.foto ? `<img src="${esc(x.foto)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.autor)}</a>` : esc(x.autor)} · ${esc(x.quando || "Google")}</span></article>`).join("");
  }).catch(() => {});

$("#provaForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target, nota = $("#provaNota"), texto = f.texto.value.trim();
  if (texto.length < 10) { nota.textContent = "Escreva um comentário um pouco maior, por favor."; nota.classList.add("erro"); return; }
  nota.classList.remove("erro");
  const msg = [`*Comentário para o site da Clínica Corpus*`, ``, `“${texto}”`, ``, `Nome: ${f.nome.value.trim() || "(não informado)"}`, `Autorizo publicar no site: ${f.autoriza.checked ? "sim" : "não"}`].join("\n");
  open(zap(CLINICA.whatsapp, msg), "_blank", "noopener");
  nota.textContent = "Obrigado! Envie a mensagem no WhatsApp. Depois de lido pela clínica, o comentário pode aparecer aqui.";
  f.reset();
});

// ---------- carrosséis no celular: setas e pontos ----------
$$(".car-nav").forEach(nav => {
  const trilho = $("#" + nav.dataset.alvo), pts = $(".pontos", nav);
  const cards = () => [...trilho.children];
  pts.innerHTML = cards().map((_, i) => `<button aria-label="Ir para o item ${i + 1}"></button>`).join("");
  const atual = () => { const x = trilho.scrollLeft + trilho.clientWidth / 2; let a = 0; cards().forEach((c, i) => { if (c.offsetLeft <= x) a = i; }); return a; };
  const ir = i => { const c = cards()[Math.max(0, Math.min(cards().length - 1, i))]; trilho.scrollTo({ left: c.offsetLeft - (trilho.clientWidth - c.offsetWidth) / 2, behavior: "smooth" }); };
  const pintar = () => { const a = atual(); $$("button", pts).forEach((p, i) => p.classList.toggle("on", i === a)); $(".car-ant", nav).disabled = a === 0; $(".car-prox", nav).disabled = a === cards().length - 1; };
  $(".car-ant", nav).addEventListener("click", () => ir(atual() - 1));
  $(".car-prox", nav).addEventListener("click", () => ir(atual() + 1));
  pts.addEventListener("click", e => { const b = e.target.closest("button"); if (b) ir([...pts.children].indexOf(b)); });
  trilho.addEventListener("scroll", pintar, { passive: true }); pintar();
});

// ---------- efeito de clique (onda) nos botões ----------
document.addEventListener("pointerdown", e => {
  const b = e.target.closest(".btn"); if (!b) return;
  const r = b.getBoundingClientRect(), o = document.createElement("span");
  o.className = "onda"; o.style.left = (e.clientX - r.left) + "px"; o.style.top = (e.clientY - r.top) + "px";
  b.appendChild(o); setTimeout(() => o.parentNode && o.parentNode.removeChild(o), 650);
});

// ---------- entrada suave ----------
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("vis"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  $$(".esp, .jor li, .faq details, .ct-lista li").forEach(el => { el.classList.add("rv"); io.observe(el); });
}

// ---------- FAQ: abre e fecha com suavidade ----------
(() => {
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $$(".faq details").forEach(d => {
    const s = $("summary", d), corpo = $("p", d); if (!s || !corpo) return;
    s.addEventListener("click", e => {
      if (calmo || !corpo.animate) return;
      e.preventDefault();
      if (d.open) {
        corpo.animate([{ height: corpo.offsetHeight + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 220, easing: "ease-in" }).onfinish = () => d.open = false;
      } else {
        d.open = true;
        corpo.animate([{ height: "0px", opacity: 0 }, { height: corpo.offsetHeight + "px", opacity: 1 }], { duration: 280, easing: "cubic-bezier(.2,.7,.2,1)" });
      }
    });
  });
})();

// ---------- menu: destaca a seção visível ----------
(() => {
  const links = $$("#menu a[href^='#']:not(.btn)"); if (!("IntersectionObserver" in window) || !links.length) return;
  const mapa = new Map(links.map(l => [l.getAttribute("href").slice(1), l]));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    links.forEach(l => { l.classList.remove("atual"); l.removeAttribute("aria-current"); });
    const l = mapa.get(e.target.id); if (l) { l.classList.add("atual"); l.setAttribute("aria-current", "true"); }
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("#topo-inicio, main section[id]").forEach(el => io.observe(el));
})();
