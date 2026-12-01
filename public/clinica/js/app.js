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
  $("#seloTx").innerHTML = `<b class="selo-nota">★ ${esc(CLINICA.avaliacaoGoogle.nota)} no Google</b> · Atendimento integrado em Sete Lagoas`;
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
$("#palco").innerHTML = PROFISSIONAIS.map((p, i) =>
  `<figure class="pessoa pessoa-${i + 1}">${recorte(p, `${p.nome}, ${p.titulo}`, true)}</figure>`).join("");

$("#equipeGrid").innerHTML = PROFISSIONAIS.map(p => `
  <article class="pf" id="pf-${p.id}">
    <div class="pf-foto"><span class="pf-glow" aria-hidden="true"></span>${recorte(p, `${p.nome}, ${p.titulo}`)}${p.registro ? `<span class="pf-reg">${esc(p.registro)}</span>` : ""}<span class="pf-area">${esc(p.areas[0])}</span></div>
    <div class="pf-tx">
      <p class="pf-tit">${esc(p.titulo)}</p>
      <h3>${esc(p.nome)}</h3>
      <p class="pf-cham">${esc(p.chamada)}</p>
      <p class="pf-sobre">${esc(p.sobre)}</p>
      <div class="pf-tags">${p.areas.map(a => `<span>${esc(a)}</span>`).join("")}</div>
      <details><summary>Na prática, ${esc(primeiroNome(p))} atende</summary><ul>${p.faz.map(f => `<li>${esc(f)}</li>`).join("")}</ul></details>
      <div class="pf-bts">
        <button class="btn btn-pri btn-brilho" data-agendar="${p.id}">Agendar com ${esc(primeiroNome(p))} <svg class="bt-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
        <a class="btn btn-zap btn-ic" target="_blank" rel="noopener" aria-label="WhatsApp de ${esc(p.nome)}" href="${zap(zapNumero(p), `Olá! Vim pelo site da Clínica Corpus e gostaria de falar sobre atendimento com ${p.nome}.`)}"><svg class="bt-zap" viewBox="0 0 32 32"><use href="#ic-zap"/></svg></a>
      </div>
    </div>
  </article>`).join("");

$("#rodEquipe").innerHTML = PROFISSIONAIS.map(p =>
  `<div><b>${esc(p.nome)}</b><span>${esc(p.titulo)}${p.registro ? " · " + esc(p.registro) : ""}</span></div>`).join("");

// ---------- guia "qual é o seu objetivo" ----------
const GUIA = [
  { t: "Emagrecer com saúde", ids: ["breno", "roberta"], r: "Para emagrecer preservando músculo, com medidas a cada retorno." },
  { t: "Ganhar massa ou render no esporte", ids: ["breno"], r: "Estratégia para treino, composição corporal e recuperação." },
  { t: "Gestação, amamentação ou meu filho", ids: ["valeria"], r: "Nutrição da tentante, da gestante, da mãe e da criança." },
  { t: "Vou fazer ou já fiz bariátrica", ids: ["breno", "viviane"], r: "Preparo e acompanhamento da cirurgia, com apoio emocional para a nova relação com a comida." },
  { t: "Tratamento de câncer ou doença renal", ids: ["roberta"], r: "Nutrição ajustada ao tratamento e aos seus exames." },
  { t: "Cuidar de alguém com 60+", ids: ["roberta"], r: "Força, massa muscular e autonomia no envelhecimento." },
  { t: "Diabetes, colesterol ou pressão alta", ids: ["breno", "roberta"], r: "Alimentação como parte do tratamento, em conjunto com seu médico." },
  { t: "Ansiedade, compulsão ou culpa ao comer", ids: ["viviane"], r: "Escuta psicanalítica para o que a dieta sozinha não resolve." }
];
const guiaOps = $("#guiaOps"), guiaRes = $("#guiaRes");
guiaOps.innerHTML = GUIA.map((g, i) => `<button class="guia-op" role="listitem" aria-pressed="false" data-i="${i}">${esc(g.t)}</button>`).join("");
guiaOps.addEventListener("click", e => {
  const b = e.target.closest(".guia-op"); if (!b) return;
  $$(".guia-op", guiaOps).forEach(x => x.setAttribute("aria-pressed", x === b));
  const g = GUIA[b.dataset.i];
  guiaRes.innerHTML = `<p><b>Indicação:</b> ${esc(g.r)}</p><div class="gr-profs">${g.ids.map(id => {
    const p = prof(id);
    return `<button class="gr-prof" data-agendar="${id}"><span class="gr-av">${recorte(p)}</span><div><b>${esc(p.nome)}</b><span>Ver agenda →</span></div></button>`;
  }).join("")}</div>`;
});

// ---------- exames (abas) ----------
const abas = $$(".ex-tabs [role=tab]");
abas.forEach(t => t.addEventListener("click", () => {
  abas.forEach(x => { const on = x === t; x.setAttribute("aria-selected", on); $("#" + x.getAttribute("aria-controls")).hidden = !on; });
}));

// ---------- agendamento ----------
const st = { prof: null, serv: null, mes: null, dia: null, hora: null, dias: {}, demo: false, emprecard: false };
const passos = $$(".agd-passos li");
function etapa(n) {
  $$(".agd-et").forEach(e => e.hidden = Number(e.dataset.et) !== n);
  passos.forEach(li => { const p = Number(li.dataset.p); li.classList.toggle("on", p === n); li.classList.toggle("feito", p < n); });
}
const rolarAgenda = () => $("#agendar").scrollIntoView({ behavior: "smooth", block: "start" });

$("#agdProfs").innerHTML = PROFISSIONAIS.map(p =>
  `<button class="ap" data-prof="${p.id}"><span class="ap-foto">${recorte(p)}</span><div><b>${esc(p.nome)}</b><span>${esc(p.titulo)} · ${esc(p.areas.slice(0, 2).join(", "))}</span></div></button>`).join("");

function filtrarProfs(serv) {
  $$("#agdProfs .ap").forEach(b => b.hidden = Boolean(serv) && !prof(b.dataset.prof).servicos.includes(serv));
  $("#agdT1").textContent = serv ? `Quem fará a sua ${SERVICOS[serv].nome.toLowerCase()}?` : "Com quem você quer agendar?";
}
function escolherProf(id) {
  st.prof = prof(id); st.serv = null;
  if (st.servPend && st.prof.servicos.includes(st.servPend)) { const s = st.servPend; st.servPend = null; filtrarProfs(null); return escolherServ(s); }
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
  if (sp) { st.servPend = sp.dataset.agendarServ; filtrarProfs(st.servPend); etapa(1); rolarAgenda(); return; }
  const a = e.target.closest("[data-agendar]");
  if (a) { escolherProf(a.dataset.agendar); rolarAgenda(); return; }
  const p = e.target.closest("[data-prof]"); if (p) return escolherProf(p.dataset.prof);
  const s = e.target.closest("[data-serv]"); if (s) return escolherServ(s.dataset.serv);
  const v = e.target.closest("[data-ir]"); if (v) { if (v.dataset.ir === "1") { st.servPend = null; filtrarProfs(null); } return etapa(Number(v.dataset.ir)); }
  if (e.target.closest(".js-emp")) st.emprecard = true;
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

$("#calDias").addEventListener("click", e => { const b = e.target.closest("[data-dia]"); if (b) escolherDia(b.dataset.dia, true); });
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
  $("#formErro").textContent = "";
  etapa(4);
  $("#agd").scrollIntoView({ behavior: "smooth", block: "start" });
});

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
    observacoes: f.observacoes.value.trim(), primeira: f.primeira.checked, emprecard: f.emprecard.checked,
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
    else { ok = true; demo = Boolean(d.demo); }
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
    d.emprecard ? "Sou beneficiário(a) Emprecard." : "", d.primeira ? "É a minha primeira vez na clínica." : "",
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
  etapa(5);
  passos.forEach(li => { li.classList.remove("on"); li.classList.add("feito"); });
  $("#agd").scrollIntoView({ behavior: "smooth", block: "start" });
}
$("#agdNovo").addEventListener("click", () => { $("#agdForm").reset(); st.emprecard = false; st.servPend = null; filtrarProfs(null); etapa(1); });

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
  barra.classList.toggle("on", scrollY > heroEl.offsetHeight * .7 && !naAgenda);
}
addEventListener("scroll", aoRolar2, { passive: true }); aoRolar2();

// ---------- calculadora de gasto calórico ----------
const ATIV = [[1.2, "Sedentária (sem exercícios)"], [1.375, "Leve (1 a 3 treinos por semana)"], [1.55, "Moderada (3 a 5 treinos por semana)"], [1.725, "Intensa (6 a 7 treinos por semana)"], [1.9, "Muito intensa (atleta ou trabalho físico)"]];
const calc = $("#calc");
let ultimo = { tmb: 0, get: 0 };
function animar(el, de, ate) {
  const t0 = performance.now();
  const f = t => { const k = Math.min(1, (t - t0) / 600), v = Math.round(de + (ate - de) * (1 - Math.pow(1 - k, 3))); el.textContent = v.toLocaleString("pt-BR"); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function calcular() {
  const f = calc.elements, sexo = f.sexo.value, i = +f.idade.value, p = +f.peso.value, a = +f.altura.value, at = ATIV[+f.ativ.value];
  $("#calcAtivTx").textContent = at[1];
  if (!(i > 10 && p > 20 && a > 100)) return;
  const tmb = Math.round(10 * p + 6.25 * a - 5 * i + (sexo === "m" ? 5 : -161)), get = Math.round(tmb * at[0]);
  animar($("#calcTmb"), ultimo.tmb, tmb); animar($("#calcGet"), ultimo.get, get);
  ultimo = { tmb, get };
}
calc.addEventListener("input", calcular);
const ioC = "IntersectionObserver" in window ? new IntersectionObserver(es => { if (es[0].isIntersecting) { calcular(); ioC.disconnect(); } }, { threshold: .3 }) : null;
calcular(); if (ioC) { ultimo = { tmb: 0, get: 0 }; ioC.observe(calc); }

// ---------- pontos do carrossel da equipe (celular) ----------
const eqGrid = $("#equipeGrid"), eqPontos = $("#eqPontos");
eqPontos.innerHTML = PROFISSIONAIS.map(() => "<i></i>").join("");
function pontos() {
  const cards = $$(".pf", eqGrid), x = eqGrid.scrollLeft + eqGrid.clientWidth / 2;
  let ativo = 0; cards.forEach((c, i) => { if (c.offsetLeft <= x) ativo = i; });
  $$("i", eqPontos).forEach((p, i) => p.classList.toggle("on", i === ativo));
}
eqGrid.addEventListener("scroll", pontos, { passive: true }); pontos();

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
