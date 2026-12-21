// ============================================================================
// CORPUS INTELLIGENCE · Calendário da Clínica Corpus (Fase 1)
// Usado no portal do profissional (só a própria agenda) e no painel da administração (todas).
// Visualização inicial: DIA. Semana e Mês. Arrastar e soltar para remarcar (mouse e toque longo),
// painel lateral com informações e ações, filtros, pesquisa, bloqueios e configuração da agenda.
// Toda regra (conflito, disponibilidade, permissão) é conferida no servidor.
// ============================================================================
import { api, h, ic, foto, iniciais, primeiro, dataBR, dataHoraBR, telBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, valores, soDigitos, mascaraTel, vazio } from "/clinica/portal/nucleo.js";
import { blocoTele } from "/clinica/portal/teleconsulta.js";

const ABERTAS = ["agendada", "aguardando_confirmacao", "confirmada", "reagendamento_solicitado"];
const ACAO = {
  confirmada: ["Confirmar presença", "ok", "bt-ok"], chegou: ["Paciente chegou", "user", "bt-sec"], em_atendimento: ["Iniciar atendimento", "play", "bt-sec"],
  realizada: ["Marcar como realizada", "calok", "bt-sec"], falta: ["Registrar falta", "alerta", "bt-lin"], aguardando_confirmacao: ["Aguardando confirmação", "relogio", "bt-lin"],
  agendada: ["Voltar para agendada", "cal", "bt-lin"], reagendamento_solicitado: ["Marcar para reagendar", "seta", "bt-lin"]
};
const CANAL_IC = { site: "link", paciente: "user", profissional: "estetoscopio", admin: "users", whatsapp: "zap", assistente: "chat" };
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const PX = 1.3;      // pixels por minuto na grade
const SNAP = 15;     // arrastar em passos de 15 minutos

// estado da tela (a visão inicial é sempre DIA, a cada entrada na agenda)
const CAL = { vista: "dia", ref: hoje(), prof: "", esp: "", serv: "", status: "", carga: null };
let CTX = null; // { shell, eu, admin, aoRegistrar, irParaPaciente, P }

const toMin = s => { const [a, b] = String(s).split(":").map(Number); return a * 60 + b; };
const fromMin = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const segunda = d => { const w = new Date(d + "T12:00:00").getDay(); return somaDias(d, w === 0 ? -6 : 1 - w); };
const diaSem = (d, f = "short") => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: f }).replace(".", "");
const wd = d => new Date(d + "T12:00:00").getDay();
const horaAgora = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 16);
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const semAc = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const zapLink = (tel, texto) => { const t = soDigitos(tel); if (t.length < 10) return null; return `https://wa.me/${t.length <= 11 ? "55" + t : t}?text=${encodeURIComponent(texto)}`; };
const chip = (st, nomes) => h("span", { class: "cx-st st-" + st }, nomes[st] || st);
const tratar = e => { if (e.status === 401) return location.replace(`/clinica/${CTX.admin ? "admin" : "profissional"}/login/?sessao=1`); toast(e.message, true); };

export function configurarCalendario(ctx) { CTX = ctx; }

// ---------------------------------------------------------------- carregamento
function periodo() {
  if (CAL.vista === "dia") return [CAL.ref, CAL.ref];
  if (CAL.vista === "semana") { const s = segunda(CAL.ref); return [s, somaDias(s, 6)]; }
  const s = segunda(CAL.ref.slice(0, 8) + "01"); return [s, somaDias(s, 41)];
}
async function carregar() {
  const [de, ate] = periodo();
  const q = new URLSearchParams({ de, ate, dia: CAL.ref }); if (CAL.prof) q.set("profissional", CAL.prof);
  CAL.carga = await api("/agenda/dados?" + q);
  return CAL.carga;
}

export async function telaCalendario(el, { inicial = true } = {}) {
  if (inicial) { CAL.vista = "dia"; }
  const d = await carregar();
  const nomes = d.situacoes;
  const profs = d.profissionais;
  const profsVis = profs.filter(p => (!CAL.prof || p.id === CAL.prof) && (!CAL.esp || p.disciplina === CAL.esp) && p.status !== "suspended");
  const idsVis = new Set(profsVis.map(p => p.id));
  const consultas = d.consultas.filter(c => idsVis.has(c.profissional_id) && (!CAL.serv || c.servico === CAL.serv)
    && (!CAL.status || (CAL.status === "abertas" ? ABERTAS.includes(c.status) : c.status === CAL.status)));
  const bloqueios = d.bloqueios.filter(b => b.clinica || idsVis.has(b.profissional_id));

  // ---- cabeçalho: logo, data, nova consulta, notificações, perfil
  const eu = CTX.eu, p = eu.profissional;
  const topo = h("header", { class: "cx-topo" },
    h("img", { class: "cx-logo", src: "/clinica/img/logo-corpus.svg", alt: "Clínica Corpus" }),
    h("div", { class: "cx-hoje" }, h("small", {}, "Hoje"), h("b", {}, cap(new Date(d.hoje + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })))),
    h("div", { class: "cx-topo-acoes" },
      d.podeEditar ? h("button", { class: "bt bt-pri", onclick: () => novaConsulta({ data: CAL.ref >= d.hoje ? CAL.ref : d.hoje }) }, ic("mais"), h("span", {}, "Nova consulta")) : null,
      h("button", { class: "bt bt-lin bt-icone", "aria-label": "Notificações", onclick: () => CTX.shell.abrirNotificacoes() }, ic("sino")),
      h(p ? "a" : "div", { class: "cx-eu", href: p ? "#perfil" : null, title: p ? "Meu perfil" : null },
        p?.foto ? h("img", { src: foto(p.foto), alt: "" }) : h("span", { class: "av" }, iniciais(eu.nome)),
        h("span", {}, h("b", {}, p ? p.nome : eu.nome), h("small", {}, p ? p.especialidade : "Recepção e administração")))));

  // ---- indicadores do dia escolhido
  const ind = d.indicadores;
  const rotDia = CAL.ref === d.hoje ? "hoje" : dataBR(CAL.ref).slice(0, 5);
  const kpis = h("div", { class: "cx-kpis" },
    [["Consultas", ind.consultas, "cal", "", ""], ["Confirmadas", ind.confirmadas, "ok", "verde", "confirmada"], ["Aguardando confirmação", ind.aguardando, "relogio", "amar", "abertas"],
      ["Canceladas", ind.canceladas, "x", "alerta", "cancelada"], ["Horários disponíveis", ind.disponiveis, "calok", "azul", ""]]
      .map(([r, v, i, cor, filtro]) => h("button", { class: "cx-kpi " + cor, onclick: () => { CAL.vista = "dia"; CAL.status = filtro; reabrir(el); } },
        h("span", { class: "ic" }, ic(i)), h("span", {}, h("b", {}, String(v)), h("small", {}, `${r} · ${rotDia}`)))));

  // ---- barra de navegação e visualizações
  const [de, ate] = periodo();
  const titulo = cap(CAL.vista === "dia" ? new Date(CAL.ref + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
    : CAL.vista === "semana" ? `${dataBR(de).slice(0, 5)} a ${dataBR(ate)}` : new Date(CAL.ref.slice(0, 8) + "15T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }));
  const mover = n => () => {
    if (CAL.vista === "dia") CAL.ref = somaDias(CAL.ref, n);
    else if (CAL.vista === "semana") CAL.ref = somaDias(CAL.ref, 7 * n);
    else { const [y, m] = CAL.ref.split("-").map(Number); CAL.ref = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); }
    reabrir(el);
  };
  const barra = h("div", { class: "cx-barra" },
    h("div", { class: "cx-nav" },
      h("button", { class: "bt bt-lin bt-icone", "aria-label": "Anterior", onclick: mover(-1) }, ic("seta")),
      h("button", { class: "bt bt-lin bt-sm", onclick: () => { CAL.ref = d.hoje; reabrir(el); } }, "Hoje"),
      h("button", { class: "bt bt-lin bt-icone", "aria-label": "Próximo", onclick: mover(1) }, ic("setad")),
      h("h3", {}, titulo),
      h("input", { type: "date", class: "cx-data", "aria-label": "Ir para a data", valor: CAL.ref, onchange: e => { if (e.target.value) { CAL.ref = e.target.value; reabrir(el); } } })),
    h("div", { class: "seg", role: "group", "aria-label": "Visualização" }, [["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([v, r]) =>
      h("button", { "aria-pressed": String(CAL.vista === v), onclick: () => { CAL.vista = v; reabrir(el); } }, r))));

  // ---- filtros e pesquisa
  const busca = h("input", { type: "search", placeholder: "Pesquisar paciente", "aria-label": "Pesquisar paciente", autocomplete: "off" });
  const resultados = h("div", { class: "cx-busca-res", hidden: true });
  let tb; busca.addEventListener("input", () => { clearTimeout(tb); tb = setTimeout(() => pesquisar(busca.value, resultados, el), 300); });
  busca.addEventListener("keydown", e => { if (e.key === "Escape") { resultados.hidden = true; busca.value = ""; } });
  const disciplinas = [...new Set(profs.map(x => x.disciplina).filter(Boolean))];
  const servicos = [...new Map(profs.flatMap(x => x.servicos).map(s => [s.id, s])).values()];
  const sel = (rot, valor, opcoes, aoMudar) => h("select", { "aria-label": rot, onchange: e => { aoMudar(e.target.value); reabrir(el); } }, opcoes.map(([v, r]) => h("option", { value: v, selected: valor === v }, r)));
  const nFiltros = [CAL.prof, CAL.esp, CAL.serv, CAL.status].filter(Boolean).length;
  const filtros = h("div", { class: "cx-filtros" + (CAL.filtrosAbertos ? " aberto" : "") },
    h("label", { class: "busca cx-busca" }, ic("lupa"), busca, resultados),
    h("button", { class: "bt bt-lin bt-sm cx-tg-filtros", "aria-expanded": String(Boolean(CAL.filtrosAbertos)), onclick: e => { CAL.filtrosAbertos = !CAL.filtrosAbertos; e.currentTarget.parentElement.classList.toggle("aberto", CAL.filtrosAbertos); e.currentTarget.setAttribute("aria-expanded", String(CAL.filtrosAbertos)); } },
      ic("menu"), nFiltros ? `Filtros (${nFiltros})` : "Filtros"),
    d.admin ? sel("Profissional", CAL.prof, [["", "Todos os profissionais"], ...profs.map(x => [x.id, x.nome])], v => { CAL.prof = v; }) : null,
    disciplinas.length > 1 ? sel("Especialidade", CAL.esp, [["", "Todas as especialidades"], ...disciplinas.map(x => [x, x])], v => { CAL.esp = v; }) : null,
    sel("Serviço", CAL.serv, [["", "Todos os serviços"], ...servicos.map(s => [s.id, s.nome])], v => { CAL.serv = v; }),
    sel("Situação", CAL.status, [["", "Todas as situações"], ["abertas", "A realizar"], ...Object.entries(nomes)], v => { CAL.status = v; }),
    d.podeEditar ? h("button", { class: "bt bt-lin bt-sm", onclick: () => bloquear(profs, d.admin) }, ic("cadeado"), "Bloquear horário") : null,
    h("button", { class: "bt bt-lin bt-sm", onclick: () => configurar() }, ic("config"), "Configurar"));

  // ---- corpo
  let corpo;
  if (CAL.vista === "mes") corpo = mes(de, consultas, bloqueios, d, nomes, el);
  else {
    // colunas: na visão Dia com vários profissionais, uma coluna por profissional; na Semana, uma por dia
    const dias = CAL.vista === "dia" ? [CAL.ref] : Array.from({ length: 7 }, (_, i) => somaDias(de, i));
    const colunas = CAL.vista === "dia" && profsVis.length > 1
      ? profsVis.map(pr => ({ data: CAL.ref, prof: pr, rot: pr.nome, sub: pr.especialidade }))
      : dias.map(dd => ({ data: dd, prof: profsVis.length === 1 ? profsVis[0] : null, rot: `${diaSem(dd)} ${dd.slice(8)}`, sub: "", hoje: dd === d.hoje }));
    corpo = grade(colunas, consultas, bloqueios, d, nomes, el, profsVis);
  }
  const legenda = h("div", { class: "cx-legenda" }, Object.keys(nomes).map(st => chip(st, nomes)));
  el.replaceChildren(h("section", { class: "cx" }, topo, kpis, h("div", { class: "card cx-card" }, barra, filtros, corpo, legenda)));
  // rola até o horário atual (ou o início do expediente) na grade
  const sc = el.querySelector(".cx-rolagem");
  if (sc) { const alvo = el.querySelector(".cx-agora") || el.querySelector(".cx-ev"); if (alvo) sc.scrollTop = Math.max(0, alvo.offsetTop - 140); }
}
function reabrir(el) { return telaCalendario(el, { inicial: false }).catch(tratar); }
function atual() { return document.querySelector("#conteudo"); }
function recarregar() { const el = atual(); if (el && CTX.shell.atual === "agenda") return reabrir(el); return CTX.shell.ir(); }

// ---------------------------------------------------------------- grade (Dia e Semana)
function grade(colunas, consultas, bloqueios, d, nomes, el, profsVis) {
  // faixa de horas: do primeiro horário de atendimento (ou consulta) ao último, com folga
  let ini = 7 * 60, fim = 20 * 60;
  for (const pr of profsVis) for (const lista of Object.values(d.disponibilidade[pr.id] || {})) for (const [a, b] of lista) { ini = Math.min(ini, toMin(a)); fim = Math.max(fim, toMin(b)); }
  for (const c of consultas) { ini = Math.min(ini, toMin(c.hora)); fim = Math.max(fim, toMin(c.fim)); }
  ini = Math.floor(ini / 60) * 60; fim = Math.min(24 * 60, Math.ceil(fim / 60) * 60);
  const alt = (fim - ini) * PX;
  const horas = h("div", { class: "cx-horas", style: null }, Array.from({ length: (fim - ini) / 60 }, (_, i) => h("span", {}, fromMin(ini + i * 60))));
  horas.style.height = alt + "px";
  const cab = h("div", { class: "cx-cab" }, h("div", { class: "cx-canto" }), colunas.map(c => h(CAL.vista === "semana" ? "button" : "div", { class: "cx-col-cab" + (c.hoje ? " hoje" : ""),
    onclick: CAL.vista === "semana" ? () => { CAL.vista = "dia"; CAL.ref = c.data; reabrir(el); } : null }, h("b", {}, c.rot), c.sub ? h("small", {}, c.sub) : null)));
  const cols = colunas.map(c => {
    const col = h("div", { class: "cx-col", dados: { data: c.data, prof: c.prof?.id || "" } });
    col.style.height = alt + "px";
    // horário de atendimento em destaque (fora dele fica hachurado)
    const profsCol = c.prof ? [c.prof] : profsVis;
    const janelas = profsCol.flatMap(pr => (d.disponibilidade[pr.id] || {})[wd(c.data)] || []);
    for (const [a, b] of janelas) { const f = h("div", { class: "cx-disp" }); f.style.top = (toMin(a) - ini) * PX + "px"; f.style.height = (toMin(b) - toMin(a)) * PX + "px"; col.append(f); }
    for (let m = ini; m < fim; m += 30) { const l = h("div", { class: "cx-linha" + (m % 60 ? " meia" : "") }); l.style.top = (m - ini) * PX + "px"; col.append(l); }
    // bloqueios
    for (const b of bloqueios.filter(x => x.data === c.data && (x.clinica || !c.prof || x.profissional_id === c.prof.id))) {
      const bl = h("button", { class: "cx-bloq", title: b.motivo || "Horário bloqueado", onclick: e => { e.stopPropagation(); verBloqueio(b, d); } },
        ic("cadeado"), h("span", {}, b.clinica ? `Clínica fechada${b.motivo ? ` · ${b.motivo}` : ""}` : (b.motivo || "Bloqueado")));
      bl.style.top = (toMin(b.inicio) - ini) * PX + "px"; bl.style.height = Math.max(18, (toMin(b.fim) - toMin(b.inicio)) * PX) + "px";
      col.append(bl);
    }
    // compromissos da Google Agenda do profissional
    for (const g of (d.externos || []).filter(x => x.data === c.data && (!c.prof || x.profissional_id === c.prof.id) && (c.prof || profsVis.some(p => p.id === x.profissional_id)))) {
      const ge = h("div", { class: "cx-ext", title: "Compromisso na Google Agenda do profissional" }, h("span", {}, "Google Agenda"));
      ge.style.top = (toMin(g.inicio) - ini) * PX + "px"; ge.style.height = Math.max(14, (toMin(g.fim) - toMin(g.inicio)) * PX) + "px";
      col.append(ge);
    }
    // consultas (raias para sobreposições, ex.: uma cancelada e uma nova no mesmo horário)
    const doCol = consultas.filter(x => x.data === c.data && (!c.prof || x.profissional_id === c.prof.id)).sort((x, y) => toMin(x.hora) - toMin(y.hora) || (x.status === "cancelada") - (y.status === "cancelada"));
    const raias = [];
    for (const x of doCol) { let r = raias.findIndex(fimR => fimR <= toMin(x.hora)); if (r < 0) { r = raias.length; raias.push(0); } raias[r] = toMin(x.fim); x._raia = r; }
    for (const x of doCol) {
      const sobre = doCol.filter(y => toMin(y.hora) < toMin(x.fim) && toMin(x.hora) < toMin(y.fim));
      const n = Math.max(...sobre.map(y => y._raia)) + 1;
      const ev = cartao(x, nomes, d, !c.prof || CAL.vista === "semana" && profsVis.length > 1, CAL.vista === "semana" && profsVis.length > 1);
      ev.style.top = (toMin(x.hora) - ini) * PX + "px"; ev.style.height = Math.max(26, x.duracao * PX - 2) + "px";
      ev.style.left = `calc(${(x._raia / n) * 100}% + 3px)`; ev.style.width = `calc(${100 / n}% - 6px)`;
      col.append(ev);
    }
    // linha do horário atual
    if (c.data === d.hoje) { const m = toMin(horaAgora()); if (m >= ini && m <= fim) { const a = h("div", { class: "cx-agora" }); a.style.top = (m - ini) * PX + "px"; col.append(a); } }
    // clique em horário vazio: nova consulta já com data, hora e profissional
    if (d.podeEditar) col.addEventListener("click", e => {
      if (e.target !== col && !e.target.classList.contains("cx-disp") && !e.target.classList.contains("cx-linha")) return;
      const y = e.clientY - col.getBoundingClientRect().top, m = ini + Math.floor(y / PX / SNAP) * SNAP;
      novaConsulta({ data: c.data, hora: fromMin(m), prof: c.prof?.id || (profsVis.length === 1 ? profsVis[0].id : "") });
    });
    return col;
  });
  const corpo = h("div", { class: "cx-grade" + (colunas.length > 1 ? " multi" : "") }, horas, h("div", { class: "cx-cols" }, cols));
  corpo.style.setProperty("--ncol", colunas.length);
  const wrap = h("div", { class: "cx-rolagem" }, h("div", { class: "cx-interno", style: null }, cab, corpo));
  wrap.firstChild.style.setProperty("--ncol", colunas.length);
  if (d.podeEditar) arrastavel(wrap, ini);
  if (CAL.vista === "semana" && profsVis.length > 1) wrap.prepend(h("p", { class: "cx-dica-sem" }, ic("info"), "Semana de toda a equipe. Escolha um profissional no filtro para ver os detalhes de cada consulta."));
  if (!consultas.length && !bloqueios.length) wrap.append(h("p", { class: "cx-vazio-dica" }, CAL.status || CAL.serv ? "Nada com esses filtros." : d.podeEditar ? "Nenhuma consulta. Toque em um horário livre para marcar." : "Nenhuma consulta neste período."));
  return wrap;
}

function cartao(c, nomes, d, mostrarProf, compacto = false) {
  const alt = c.duracao * PX, curto = compacto || alt < 52, medio = !curto && alt < 80;
  const ev = h("button", { class: `cx-ev st-${c.status}` + (curto ? " curto" : medio ? " medio" : ""), dados: { id: c.id, arrasta: d.podeEditar && ABERTAS.includes(c.status) ? "1" : "" },
    "aria-label": `${c.hora} a ${c.fim}, ${c.paciente}, ${c.servicoNome}, ${nomes[c.status]}`, onclick: e => { if (ev._arrastou) { ev._arrastou = false; return; } e.stopPropagation(); abrirConsulta(c.id); } },
    compacto ? h("span", { class: "cx-ev-l1 cx-ev-comp" }, h("span", { class: "cx-ev-h" }, c.hora), h("b", {}, primeiro(c.paciente)))
      : h("span", { class: "cx-ev-l1" }, h("b", {}, c.paciente), h("span", { class: "cx-ev-h" }, `${c.hora}–${c.fim}`)),
    curto ? null : h("span", { class: "cx-ev-l2" }, c.servicoNome, mostrarProf ? ` · ${primeiro(c.profissional)}` : "", medio ? ` · ${nomes[c.status]}` : ""),
    curto || medio ? null : h("span", { class: "cx-ev-l3" }, h("span", { class: "cx-canal", title: "Canal: " + c.canalNome }, ic(CANAL_IC[c.canal] || "link"), c.canalNome), h("span", { class: "cx-ev-st" }, nomes[c.status])));
  return ev;
}

// ---------------------------------------------------------------- arrastar e soltar (mouse e toque longo)
// os ouvintes globais são registrados uma vez; cada desenho da grade só atualiza a referência
const ARR = { wrap: null, ini: 0, alvo: null, sx: 0, sy: 0, dy: 0, timer: null, ativo: false, fantasma: null, toque: false, pronto: false };
function arrastavel(wrap, ini) {
  ARR.wrap = wrap; ARR.ini = ini;
  wrap.addEventListener("pointerdown", e => {
    const ev = e.target.closest(".cx-ev"); if (!ev || ev.dataset.arrasta !== "1" || e.button > 0) return;
    Object.assign(ARR, { alvo: ev, sx: e.clientX, sy: e.clientY, dy: e.clientY - ev.getBoundingClientRect().top, toque: e.pointerType !== "mouse", ativo: false });
    if (ARR.toque) ARR.timer = setTimeout(() => { iniciarArraste(); navigator.vibrate?.(15); }, 380);
  });
  if (ARR.pronto) return;
  ARR.pronto = true;
  document.addEventListener("touchmove", e => { if (ARR.ativo) e.preventDefault(); }, { passive: false });
  addEventListener("pointermove", e => {
    if (!ARR.alvo) return;
    if (!ARR.ativo) {
      const dist = Math.hypot(e.clientX - ARR.sx, e.clientY - ARR.sy);
      if (ARR.toque) { if (dist > 8) { clearTimeout(ARR.timer); ARR.alvo = null; } return; }
      if (dist > 6) iniciarArraste(); else return;
    }
    const t = destinoArraste(e.clientX, e.clientY), f = ARR.fantasma;
    f.style.left = (t ? t.col.getBoundingClientRect().left + 3 : e.clientX - 40) + "px";
    f.style.top = (t ? t.col.getBoundingClientRect().top + t.top : e.clientY - ARR.dy) + "px";
    f.querySelector(".cx-ev-h").textContent = t ? `${t.hora} · ${dataBR(t.data).slice(0, 5)}` : "";
    const r = ARR.wrap.getBoundingClientRect();
    if (e.clientY > r.bottom - 40) ARR.wrap.scrollTop += 12; else if (e.clientY < r.top + 40) ARR.wrap.scrollTop -= 12;
  });
  addEventListener("pointerup", soltarArraste);
  addEventListener("pointercancel", () => { clearTimeout(ARR.timer); if (ARR.ativo) { ARR.fantasma?.remove(); ARR.alvo?.classList.remove("cx-origem"); } ARR.alvo = null; ARR.ativo = false; });
}
function iniciarArraste() {
  const a = ARR.alvo; if (!a || !a.isConnected) return;
  ARR.ativo = true;
  const f = a.cloneNode(true); f.classList.add("cx-fantasma");
  const r = a.getBoundingClientRect(); Object.assign(f.style, { width: r.width + "px", height: r.height + "px", left: r.left + "px", top: r.top + "px" });
  document.body.append(f); a.classList.add("cx-origem"); ARR.fantasma = f;
}
function destinoArraste(x, y) {
  const f = ARR.fantasma; f.style.visibility = "hidden"; const el = document.elementFromPoint(x, y); f.style.visibility = "";
  const col = el?.closest?.(".cx-col"); if (!col) return null;
  const top = y - ARR.dy - col.getBoundingClientRect().top;
  const m = Math.max(0, ARR.ini + Math.round(top / PX / SNAP) * SNAP);
  return { col, data: col.dataset.data, prof: col.dataset.prof, hora: fromMin(m), top: (m - ARR.ini) * PX };
}
async function soltarArraste(e) {
  clearTimeout(ARR.timer);
  const ev = ARR.alvo; ARR.alvo = null;
  if (!ev || !ARR.ativo) return;
  ARR.ativo = false; ev._arrastou = true; setTimeout(() => { ev._arrastou = false; }, 50);
  const t = destinoArraste(e.clientX, e.clientY);
  ARR.fantasma?.remove(); ev.classList.remove("cx-origem");
  const c = CAL.carga.consultas.find(x => x.id === ev.dataset.id);
  if (!t || !c || (t.data === c.data && t.hora === c.hora && (!t.prof || t.prof === c.profissional_id))) return;
  const outroProf = t.prof && t.prof !== c.profissional_id ? CAL.carga.profissionais.find(p => p.id === t.prof) : null;
  if (outroProf && !CAL.carga.admin) return;
  if (outroProf && !outroProf.servicos.some(s => s.id === c.servico)) return toast(`${outroProf.nome} não atende ${c.servicoNome.toLowerCase()}.`, true);
  const ok = await confirmar("Remarcar consulta?", `${c.paciente}: de ${dataBR(c.data)} às ${c.hora} para ${diaSem(t.data, "long")}, ${dataBR(t.data)} às ${t.hora}${outroProf ? `, com ${outroProf.nome}` : ""}. O paciente recebe a nova confirmação.`, "Remarcar");
  if (!ok) return;
  await salvarRemarcacao(c, { data: t.data, hora: t.hora, profissional_id: outroProf?.id });
}
async function salvarRemarcacao(c, novo, foraDoHorario = false) {
  try {
    await api(`/agenda/consultas/${c.id}`, { metodo: "PUT", dados: { ...novo, versao: c.versao, foraDoHorario } });
    toast("Consulta remarcada."); await recarregar(); return true;
  } catch (e) {
    if (e.codigo === "fora_horario" && await confirmar("Fora do horário de atendimento", e.message + " Remarcar mesmo assim (encaixe)?", "Remarcar como encaixe")) return salvarRemarcacao(c, novo, true);
    if (e.codigo === "conflito_google" && await confirmar("Compromisso na Google Agenda", e.message + " Remarcar mesmo assim?", "Remarcar mesmo assim")) return salvarRemarcacao(c, novo, true);
    tratar(e); recarregar(); return false;
  }
}

// ---------------------------------------------------------------- mês
function mes(de, consultas, bloqueios, d, nomes, el) {
  const mesRef = CAL.ref.slice(0, 7);
  const g = h("div", { class: "cx-mes" }, ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map(x => h("div", { class: "dsem" }, x)));
  for (let i = 0; i < 42; i++) {
    const dd = somaDias(de, i), doDia = consultas.filter(c => c.data === dd), ativas = doDia.filter(c => c.status !== "cancelada");
    const bloq = bloqueios.some(b => b.data === dd && b.clinica);
    g.append(h("div", { class: "cel" + (dd.slice(0, 7) !== mesRef ? " fora" : "") + (dd === d.hoje ? " hoje" : "") + (bloq ? " bloq" : ""), role: "button", tabindex: "0",
      "aria-label": `${dataBR(dd)}: ${ativas.length} consultas`, onclick: () => { CAL.vista = "dia"; CAL.ref = dd; reabrir(el); },
      onkeydown: e => { if (e.key === "Enter") { CAL.vista = "dia"; CAL.ref = dd; reabrir(el); } } },
      h("span", { class: "n" }, String(Number(dd.slice(8)))), ativas.length ? h("span", { class: "cx-mes-n" }, String(ativas.length)) : null,
      doDia.slice(0, 3).map(c => h("span", { class: `cx-mes-ev st-${c.status}` }, `${c.hora} ${primeiro(c.paciente)}`)),
      doDia.length > 3 ? h("small", {}, `+${doDia.length - 3}`) : null));
  }
  return g;
}

// ---------------------------------------------------------------- pesquisa
async function pesquisar(q, caixa, el) {
  if (semAc(q).trim().length < 2) { caixa.hidden = true; return; }
  try {
    const { resultados } = await api("/agenda/busca?q=" + encodeURIComponent(q));
    caixa.replaceChildren(resultados.length ? resultados.map(c => h("button", { type: "button", class: "cx-res", onclick: () => { caixa.hidden = true; CAL.ref = c.data; CAL.vista = "dia"; reabrir(el).then(() => abrirConsulta(c.id)); } },
      h("b", {}, c.paciente), h("span", {}, `${dataBR(c.data)} às ${c.hora} · ${c.servicoNome}${CTX.admin ? " · " + primeiro(c.profissional) : ""}`), chip(c.status, CAL.carga.situacoes)))
      : h("p", { class: "cx-res-vazio" }, "Nenhuma consulta encontrada."));
    caixa.hidden = false;
  } catch (e) { tratar(e); }
}

// ---------------------------------------------------------------- painel lateral da consulta
export async function abrirConsulta(id) {
  document.querySelector(".cx-painel")?.remove();
  if (!CAL.carga) await carregar().catch(() => {});
  let det;
  try { det = await api("/agenda/consultas/" + id); } catch (e) { return tratar(e); }
  const c = det.consulta, nomes = CAL.carga?.situacoes || {};
  const nome = st => nomes[st] || st;
  const fechar = () => { painel.classList.add("saindo"); setTimeout(() => painel.remove(), 180); document.removeEventListener("keydown", tecla); };
  const tecla = e => { if (e.key === "Escape") fechar(); };
  const podeEditar = CAL.carga?.podeEditar ?? true;
  const muda = (st, extra = {}) => async () => {
    try { await api(`/agenda/consultas/${c.id}/situacao`, { metodo: "POST", dados: { status: st, versao: c.versao, ...extra } }); toast(`Situação: ${nome(st)}.`); fechar(); recarregar(); }
    catch (e) { tratar(e); }
  };
  const acoes = h("div", { class: "cx-acoes" });
  const primeiraAcao = h("div", { class: "cx-acoes" });
  for (const st of det.transicoes.filter(x => !["cancelada", "agendada", "aguardando_confirmacao"].includes(x))) {
    const [rot, ico, cls] = ACAO[st] || [nome(st), "ok", "bt-lin"];
    acoes.append(h("button", { class: `bt ${cls} bt-sm`, onclick: muda(st) }, ic(ico), rot));
  }
  if (!CTX.admin && CTX.aoRegistrar) {
    if (c.atendimento) primeiraAcao.append(h("button", { class: "bt bt-pri bt-sm", onclick: () => { fechar(); location.hash = "#atendimentos/" + c.atendimento.id; } }, ic("clipboard"), "Abrir registro"));
    else if (["confirmada", "chegou", "em_atendimento", "agendada", "aguardando_confirmacao"].includes(c.status) && c.data <= hoje()) primeiraAcao.append(h("button", { class: "bt bt-pri bt-sm", onclick: () => { fechar(); CTX.aoRegistrar(c); } }, ic("estetoscopio"), "Registrar atendimento"));
  }
  if (podeEditar && ABERTAS.includes(c.status)) {
    acoes.append(h("button", { class: "bt bt-lin bt-sm", onclick: () => { fechar(); remarcarForm(c); } }, ic("cal"), "Remarcar"));
    acoes.append(h("button", { class: "bt bt-perigo bt-sm", onclick: () => cancelarForm(c, fechar) }, ic("x"), "Cancelar"));
  }
  const tel = c.telefone;
  const lembrete = ABERTAS.includes(c.status) ? zapLink(tel, `Olá, ${primeiro(c.paciente)}! Aqui é da Clínica Corpus. Lembrando da sua ${c.servicoNome.toLowerCase()} com ${c.profissional} ${c.data === hoje() ? "hoje" : "no dia " + dataBR(c.data)} às ${c.hora}, ${c.tele ? c.tele.link ? `online, neste link: ${c.tele.link}` : `online, pela sua área do paciente: ${location.origin}/clinica/paciente/` : "na Rua Doutor Chassim, 395"}. Pode confirmar a sua presença?`) : null;
  const linha = (rot, val) => val ? h("div", { class: "cx-info" }, h("small", {}, rot), h("span", {}, val)) : null;
  const ROT_TAREFA = { pendente: "Programada", executando: "Executando", concluido: "Concluída", falhou: "Falhou", cancelado: "Cancelada", ignorado: "Não enviada" };
  const tarefas = det.tarefas.filter(t => t.status !== "cancelado" && !(t.tipo === "google_sync" && t.status === "ignorado" && det.tarefas.filter(x => x.tipo === "google_sync").indexOf(t) > 0));
  const HIST = { criada: "Consulta criada", remarcada: "Remarcada", situacao: "Situação alterada", tarefa: "Automação" };
  const descHist = x => x.acao === "remarcada" ? `${dataBR(x.detalhe.de.slice(0, 10))} ${x.detalhe.de.slice(11)} → ${dataBR(x.detalhe.para.slice(0, 10))} ${x.detalhe.para.slice(11)}${x.detalhe.profissional ? ` · ${x.detalhe.profissional}` : ""}`
    : x.acao === "situacao" ? `${nome(x.detalhe.de)} → ${nome(x.detalhe.para)}${x.detalhe.motivo ? ` · ${x.detalhe.motivo}` : ""}`
    : x.acao === "criada" ? `${CAL.carga?.canais?.[x.detalhe.canal] || x.detalhe.canal || ""}${x.detalhe.foraDoHorario ? " · encaixe fora do horário" : ""}`
    : x.acao === "tarefa" ? `${({ confirmacao: "Confirmação", reagendamento: "Aviso de remarcação", lembrete_24h: "Lembrete 24 h", lembrete_dia: "Lembrete do dia", cancelamento: "Aviso de cancelamento", convite_email: "Convite por e-mail", pos_consulta: "Pós-consulta" })[x.detalhe.tarefa] || x.detalhe.tarefa}: ${x.detalhe.resultado === "ignorada" ? "não enviada" : x.detalhe.resultado}${x.detalhe.detalhe ? ` (${x.detalhe.detalhe})` : ""}` : "";
  const painel = h("div", { class: "cx-painel", role: "dialog", "aria-modal": "true", "aria-label": "Consulta", onmousedown: e => { if (e.target === painel) fechar(); } },
    h("aside", { class: "cx-painel-c" },
      h("div", { class: "cx-painel-topo" }, chip(c.status, nomes), h("button", { class: "bt bt-ghost bt-icone", "aria-label": "Fechar", onclick: fechar }, ic("x"))),
      h("h3", {}, c.servicoNome), h("p", { class: "cx-quando" }, ic("relogio"), `${cap(diaSem(c.data, "long"))}, ${dataBR(c.data)} · ${c.hora} às ${c.fim} (${c.duracao} min)`),
      h("div", { class: "cx-pac" }, h("span", { class: "av" }, iniciais(c.paciente)), h("div", {}, h("b", {}, c.paciente),
        h("small", {}, c.convidado ? "Sem cadastro no portal" : "Paciente com cadastro", tel ? ` · ${telBR(tel)}` : "")),
        c.paciente_id && !CTX.admin ? h("a", { class: "bt bt-lin bt-sm", href: "#pacientes/" + c.paciente_id, onclick: fechar }, "Ficha") : null),
      h("div", { class: "cx-infos" }, linha("Profissional", c.profissional), linha("Especialidade", c.especialidade), linha("Canal de agendamento", c.canalNome),
        linha("Situação", nome(c.status)), linha("Remarcada de", c.remarcadaDe ? `${dataBR(c.remarcadaDe.slice(0, 10))} às ${c.remarcadaDe.slice(11)}` : ""),
        linha("Motivo do cancelamento", c.motivoCancelamento), linha("E-mail", c.email), linha("Observações", c.notas)),
      det.preConsulta ? h("div", { class: "cx-bloco cx-pre" }, h("h4", {}, "Pré-consulta do paciente"),
        h("div", { class: "cx-infos" }, linha("Objetivo principal", det.preConsulta.objetivo), linha("Medicamentos em uso", det.preConsulta.medicamentos),
          linha("Exames recentes", det.preConsulta.examesTexto), linha("Observações", det.preConsulta.observacoes)),
        det.preConsulta.complemento ? (x => h("div", { class: "cx-infos" },
          linha("Horários", [x.acorda && `acorda ${x.acorda}`, x.dorme && `dorme ${x.dorme}`].filter(Boolean).join(" · ")), linha("Rotina e horários das refeições", x.rotina),
          linha("Preferências", x.preferencias), linha("Aversões", x.aversoes), linha("Saciedade na semana", x.saciedadeTexto),
          linha("Dificuldade com o plano na semana", [x.dificuldadeNivel, x.dificuldadeTexto].filter(Boolean).join(": "))))(det.preConsulta.complemento) : null,
        h("p", { class: "cx-nota" }, `${det.preConsulta.preenchidaPor} · ${dataHoraBR(det.preConsulta.em)}. Informado pelo paciente, sem conferência.`))
        : c.preConsultaFeita ? h("p", { class: "cx-nota" }, "Pré-consulta preenchida. O conteúdo fica visível só para o profissional da consulta.") : null,
      acoes.childNodes.length || primeiraAcao.childNodes.length ? h("div", { class: "cx-bloco" }, h("h4", {}, "Ações"), primeiraAcao.childNodes.length ? primeiraAcao : null, acoes) : null,
      CTX.admin ? null : blocoTele(c, { aberta: [...ABERTAS, "chegou", "em_atendimento"].includes(c.status), aoMudar: () => { fechar(); recarregar(); abrirConsulta(c.id); } }),
      h("div", { class: "cx-bloco" }, h("h4", {}, "Agenda do paciente"),
        h("p", { class: "cx-nota" }, "A consulta só entra na agenda pessoal do paciente se ele aceitar. Envie um destes links:"),
        h("div", { class: "cx-acoes" },
          h("a", { class: "bt bt-lin bt-sm", href: det.links.google, target: "_blank", rel: "noopener" }, ic("cal"), "Google Agenda"),
          h("a", { class: "bt bt-lin bt-sm", href: det.links.convite }, ic("baixar"), "Arquivo .ics (Apple, Outlook)"),
          h("button", { class: "bt bt-lin bt-sm", onclick: async () => { try { await navigator.clipboard.writeText(det.links.convite); toast("Link do convite copiado."); } catch { toast("Não foi possível copiar.", true); } } }, ic("copiar"), "Copiar link"),
          lembrete ? h("a", { class: "bt bt-lin bt-sm", href: lembrete, target: "_blank", rel: "noopener" }, ic("zap"), "Lembrete pelo WhatsApp") : null)),
      tarefas.length ? h("div", { class: "cx-bloco" }, h("h4", {}, "Automações"), h("ul", { class: "cx-tarefas" }, tarefas.map(t => h("li", {},
        h("span", { class: "cx-t-st t-" + t.status }, ROT_TAREFA[t.status] || t.status), h("b", {}, t.nome),
        h("small", {}, t.status === "pendente" ? dataHoraBR(t.quando) : t.status === "ignorado" ? (t.resultado?.ignorado || "") : t.status === "falhou" ? t.erro : t.resultado?.enviado ? `por ${t.resultado.enviado}` : "")))),
        h("p", { class: "cx-nota" }, "\"Não enviada\" indica integração ainda não configurada. Nada é dado como enviado sem confirmação do serviço.")) : null,
      h("div", { class: "cx-bloco" }, h("h4", {}, "Histórico"), h("ol", { class: "cx-hist" }, det.historico.map(x => h("li", {}, h("b", {}, HIST[x.acao] || x.acao), h("span", {}, descHist(x)), h("small", {}, `${dataHoraBR(x.em)} · ${x.quem || ""}`)))))));
  document.body.append(painel); document.addEventListener("keydown", tecla);
  painel.querySelector("button")?.focus();
}

function cancelarForm(c, fecharPainel) {
  const aviso = h("div");
  const f = h("form", {}, aviso, campo("Motivo (opcional)", h("input", { name: "motivo", maxlength: 200, placeholder: "Ex.: paciente pediu, imprevisto do profissional" })),
    h("p", { class: "cx-nota" }, "O horário é liberado na hora. Lembretes programados são cancelados."),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-perigo", type: "submit" }, "Cancelar consulta")));
  const m = modal("Cancelar consulta", `${c.paciente} · ${dataBR(c.data)} às ${c.hora}`, f);
  f.addEventListener("submit", async e => {
    e.preventDefault();
    try { await enviando(f.querySelector("[type=submit]"), () => api(`/agenda/consultas/${c.id}/situacao`, { metodo: "POST", dados: { status: "cancelada", motivo: valores(f).motivo, versao: c.versao } })); m.fechar(); fecharPainel(); toast("Consulta cancelada."); recarregar(); }
    catch (err) { if (err.status === 401) return tratar(err); msg(aviso, err.message); }
  });
}

// ---------------------------------------------------------------- horários livres (nova consulta e remarcação)
function seletorHorario({ aviso, obterParametros, preHora }) {
  const lista = h("div", { class: "cx-slots", role: "radiogroup", "aria-label": "Horários livres" });
  const manual = h("input", { type: "time", name: "hora", step: 300, valor: preHora || "" });
  const encaixe = h("label", { class: "check" }, h("input", { type: "checkbox", name: "encaixe" }), h("span", {}, "Encaixe (fora do horário ou sobre compromisso da Google Agenda)"));
  async function atualizar() {
    const p = obterParametros(); lista.replaceChildren();
    if (!p) return;
    try {
      const { horarios } = await api("/agenda/livres?" + new URLSearchParams(p));
      if (!horarios.length) lista.append(h("small", { class: "cx-nota" }, "Sem horários livres neste dia. Escolha outra data ou informe um encaixe abaixo."));
      for (const hr of horarios) lista.append(h("button", { type: "button", class: "cx-slot", "aria-pressed": String(manual.value === hr), onclick: () => { manual.value = hr; lista.querySelectorAll(".cx-slot").forEach(b => b.setAttribute("aria-pressed", String(b.textContent === hr))); } }, hr));
    } catch (e) { msg(aviso, e.message); }
  }
  manual.addEventListener("input", () => lista.querySelectorAll(".cx-slot").forEach(b => b.setAttribute("aria-pressed", String(b.textContent === manual.value))));
  return { el: h("div", {}, h("span", { class: "rot" }, "Horários livres"), lista, h("div", { class: "g2" }, campo("Horário", manual), h("div", { class: "campo" }, h("span", {}, " "), encaixe))), atualizar, encaixe: () => encaixe.querySelector("input").checked };
}

export async function novaConsulta(pre = {}) {
  const d = CAL.carga || await carregar();
  const profs = d.profissionais.filter(p => p.status !== "suspended");
  const aviso = h("div");
  const selProf = h("select", { name: "profissional_id", required: true }, (d.admin ? [h("option", { value: "" }, "Escolha o profissional")] : []).concat(profs.map(p => h("option", { value: p.id, selected: (pre.prof || (!d.admin && p.id)) === p.id }, `${p.nome} · ${p.especialidade}`))));
  const selServ = h("select", { name: "servico", required: true });
  const enchServ = () => { const p = profs.find(x => x.id === selProf.value); selServ.replaceChildren(...(p ? p.servicos : []).map(s => h("option", { value: s.id, selected: pre.servico === s.id }, `${s.nome} · ${s.min} min${s.intervalo ? ` + ${s.intervalo} de intervalo` : ""}`))); };
  const data = h("input", { type: "date", name: "data", required: true, min: hoje(), valor: pre.data || CAL.ref });
  // paciente: cadastro existente (busca) ou pessoa sem cadastro
  let pacientes = [];
  try { pacientes = d.admin ? (await api("/admin/pacientes")).pacientes : (await api("/prof/pacientes")).pacientes; } catch {}
  const pacBusca = h("input", { type: "search", placeholder: "Buscar pelo nome", "aria-label": "Buscar paciente", autocomplete: "off" });
  const pacSel = h("select", { name: "paciente_id", size: 4, class: "cx-pac-lista" });
  const enchPac = () => { const q = semAc(pacBusca.value); pacSel.replaceChildren(h("option", { value: "", selected: !pre.paciente_id }, "Pessoa sem cadastro (informar abaixo)"), ...pacientes.filter(p => !q || semAc(p.nome).includes(q)).slice(0, 80).map(p => h("option", { value: p.id, selected: pre.paciente_id === p.id }, `${p.nome}${p.telefone ? " · " + telBR(p.telefone) : ""}`))); };
  pacBusca.addEventListener("input", enchPac);
  const novo = h("div", { class: "g3" }, campo("Nome completo", h("input", { name: "nome", maxlength: 100, autocomplete: "off" })), campo("Telefone (WhatsApp)", mascaraTel(h("input", { name: "telefone", inputmode: "tel", autocomplete: "off" }))), campo("E-mail (convite)", h("input", { name: "email", type: "email", maxlength: 200, autocomplete: "off" })));
  const ajusta = () => { novo.hidden = Boolean(pacSel.value); }; pacSel.addEventListener("change", ajusta);
  const sh = seletorHorario({ aviso, preHora: pre.hora, obterParametros: () => selProf.value && selServ.value && data.value ? { profissional: selProf.value, servico: selServ.value, data: data.value } : null });
  const confirmada = h("label", { class: "check" }, h("input", { type: "checkbox", name: "confirmada", checked: true }), h("span", {}, "Já confirmada com o paciente (senão, entra como \"Agendada\" e segue para confirmação)"));
  const whats = h("label", { class: "check" }, h("input", { type: "checkbox", name: "whatsapp" }), h("span", {}, "O paciente autorizou receber confirmação e lembretes pelo WhatsApp"));
  const f = h("form", {}, aviso,
    h("div", { class: "g2" }, campo("Profissional", selProf), campo("Serviço", selServ)),
    h("span", { class: "rot" }, "Paciente"), h("label", { class: "busca", style: null }, ic("lupa"), pacBusca), pacSel, novo,
    campo("Data", data), sh.el, confirmada, whats,
    campo("Observações (opcional)", h("input", { name: "notas", maxlength: 300 }), "Não escreva dados clínicos aqui."),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("ok"), "Marcar consulta")));
  if (!d.admin) selProf.disabled = profs.length === 1;
  enchServ(); enchPac(); ajusta(); sh.atualizar();
  selProf.addEventListener("change", () => { enchServ(); sh.atualizar(); }); selServ.addEventListener("change", sh.atualizar); data.addEventListener("change", sh.atualizar);
  const chave = crypto.randomUUID();
  const m = modal("Nova consulta", "Confere disponibilidade, bloqueios e intervalos antes de salvar.", f, { largo: true });
  f.addEventListener("submit", async e => {
    e.preventDefault(); const v = valores(f);
    if (!v.hora) return msg(aviso, "Escolha um horário livre ou informe o horário.");
    const dados = { profissional_id: selProf.value, servico: selServ.value, data: v.data, hora: v.hora, notas: v.notas, chave, confirmada: Boolean(v.confirmada), foraDoHorario: sh.encaixe(), whatsapp: Boolean(v.whatsapp) };
    if (v.paciente_id) dados.paciente_id = v.paciente_id; else Object.assign(dados, { nome: v.nome, telefone: soDigitos(v.telefone), email: v.email });
    try {
      await enviando(f.querySelector("[type=submit]"), () => api("/agenda/consultas", { metodo: "POST", dados }));
      m.fechar(); toast("Consulta marcada."); CAL.ref = v.data; CAL.vista = "dia";
      if (CTX.shell.atual === "agenda") recarregar(); else location.hash = "#agenda";
    } catch (err) { if (err.status === 401) return tratar(err); msg(aviso, err.codigo === "fora_horario" || err.codigo === "conflito_google" ? err.message + " Marque \"Encaixe\" para confirmar." : err.message); f.scrollIntoView?.(); }
  });
}

function remarcarForm(c) {
  const d = CAL.carga;
  const aviso = h("div");
  const profs = (d?.profissionais || []).filter(p => p.status !== "suspended" && p.servicos.some(s => s.id === c.servico));
  const selProf = h("select", { name: "profissional_id" }, profs.map(p => h("option", { value: p.id, selected: p.id === c.profissional_id }, p.nome)));
  const data = h("input", { type: "date", name: "data", required: true, min: hoje(), valor: c.data });
  const sh = seletorHorario({ aviso, preHora: "", obterParametros: () => data.value ? { profissional: selProf.value || c.profissional_id, servico: c.servico, data: data.value, ignorar: c.id } : null });
  const motivo = h("input", { name: "motivo", maxlength: 200, placeholder: "Ex.: pedido do paciente" });
  const confirmada = h("label", { class: "check" }, h("input", { type: "checkbox", name: "confirmada" }), h("span", {}, "Novo horário já combinado com o paciente"));
  const f = h("form", {}, aviso, d?.admin && profs.length > 1 ? campo("Profissional", selProf) : null, campo("Nova data", data), sh.el, campo("Motivo (opcional)", motivo), confirmada,
    h("p", { class: "cx-nota" }, "Os lembretes antigos são cancelados e novos são programados para o novo horário."),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Remarcar")));
  sh.atualizar(); data.addEventListener("change", sh.atualizar); selProf.addEventListener("change", sh.atualizar);
  const m = modal("Remarcar consulta", `${c.paciente} · hoje marcada para ${dataBR(c.data)} às ${c.hora}`, f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); const v = valores(f);
    if (!v.hora) return msg(aviso, "Escolha o novo horário.");
    try {
      await enviando(f.querySelector("[type=submit]"), () => api(`/agenda/consultas/${c.id}`, { metodo: "PUT", dados: { data: v.data, hora: v.hora, versao: c.versao, motivo: v.motivo, confirmada: Boolean(v.confirmada), foraDoHorario: sh.encaixe(), profissional_id: d?.admin ? selProf.value : undefined } }));
      m.fechar(); toast("Consulta remarcada."); CAL.ref = v.data; recarregar();
    } catch (err) { if (err.status === 401) return tratar(err); msg(aviso, err.message); }
  });
}

// ---------------------------------------------------------------- bloqueios
function bloquear(profs, admin) {
  const aviso = h("div");
  const selProf = h("select", { name: "profissional_id" }, (admin ? [h("option", { value: "__clinica" }, "Clínica inteira (feriado, recesso)")] : []).concat(profs.map(p => h("option", { value: p.id, selected: CAL.prof === p.id }, p.nome))));
  const repetir = h("select", { name: "repetir" }, [["", "Não repetir"], ["diario", "Todos os dias até"], ["semanal", "Toda semana até"]].map(([v, r]) => h("option", { value: v }, r)));
  const ate = h("input", { type: "date", name: "ate" }); const campoAte = campo("Até", ate); campoAte.hidden = true;
  repetir.addEventListener("change", () => { campoAte.hidden = !repetir.value; });
  const f = h("form", {}, aviso, admin || profs.length > 1 ? campo("Para quem", selProf) : null,
    h("div", { class: "g3" }, campo("Data", h("input", { type: "date", name: "data", required: true, valor: CAL.ref })), campo("Das", h("input", { type: "time", name: "inicio", required: true, valor: "12:00" })), campo("Até as", h("input", { type: "time", name: "fim", required: true, valor: "13:00" }))),
    h("div", { class: "g2" }, campo("Repetir", repetir), campoAte),
    campo("Motivo (aparece só para a equipe)", h("input", { name: "motivo", maxlength: 120, placeholder: "Ex.: almoço, curso, reunião" })),
    h("p", { class: "cx-nota" }, "Não é possível bloquear por cima de consultas marcadas: remarque antes."),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("cadeado"), "Bloquear")));
  const m = modal("Bloquear horário", "O horário some do agendamento do site e do portal do paciente.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); const v = valores(f);
    const dados = { data: v.data, inicio: v.inicio, fim: v.fim, motivo: v.motivo, clinica: selProf.value === "__clinica", profissional_id: selProf.value === "__clinica" ? undefined : (selProf.value || undefined) };
    if (v.repetir) { if (!v.ate) return msg(aviso, "Informe até quando repetir."); Object.assign(dados, { repetirAte: v.ate, semanal: v.repetir === "semanal" }); }
    try { const r = await enviando(f.querySelector("[type=submit]"), () => api("/agenda/bloqueios", { metodo: "POST", dados })); m.fechar(); toast(r.criados > 1 ? `${r.criados} bloqueios criados.` : "Horário bloqueado."); recarregar(); }
    catch (err) { if (err.status === 401) return tratar(err); msg(aviso, err.message); }
  });
}
function verBloqueio(b, d) {
  const quem = b.clinica ? "Clínica inteira" : d.profissionais.find(p => p.id === b.profissional_id)?.nome || "";
  const corpo = h("div", {}, h("p", {}, `${quem} · ${dataBR(b.data)}, das ${b.inicio} às ${b.fim}`), b.motivo ? h("p", { class: "cx-nota" }, b.motivo) : null,
    h("div", { class: "modal-acoes" }, b.podeRemover && d.podeEditar ? h("button", { class: "bt bt-perigo", onclick: async () => {
      try { await api(`/agenda/bloqueios/${b.id}/remover`, { metodo: "POST", dados: {} }); m.fechar(); toast("Bloqueio removido."); recarregar(); } catch (e) { tratar(e); }
    } }, "Liberar horário") : null));
  const m = modal("Horário bloqueado", "", corpo);
}

// ---------------------------------------------------------------- configuração da agenda
async function configurar() {
  let cfg; try { cfg = await api("/agenda/config"); } catch (e) { return tratar(e); }
  const corpo = h("div");
  const abas = cfg.admin ? [["horario", "Horário de atendimento"], ["servicos", "Serviços e durações"], ["regras", "Regras e lembretes"]] : [["horario", "Meu horário de atendimento"]];
  let aba = "horario";
  const seg = h("div", { class: "seg cx-cfg-abas", role: "tablist" });
  const desenhar = () => {
    seg.replaceChildren(...abas.map(([v, r]) => h("button", { role: "tab", "aria-pressed": String(aba === v), onclick: () => { aba = v; desenhar(); } }, r)));
    corpo.replaceChildren(seg, aba === "horario" ? cfgHorario(cfg) : aba === "servicos" ? cfgServicos(cfg) : cfgRegras(cfg));
  };
  desenhar();
  modal("Configurar agenda", cfg.admin ? "Vale para o site, o portal do paciente e a agenda da equipe." : "Vale para o site e o portal do paciente.", corpo, { largo: true });
}
function cfgHorario(cfg) {
  const aviso = h("div");
  let pid = CAL.prof && cfg.profissionais.some(p => p.id === CAL.prof) ? CAL.prof : cfg.profissionais[0]?.id;
  const box = h("div");
  const sel = cfg.profissionais.length > 1 ? h("select", { "aria-label": "Profissional", onchange: e => { pid = e.target.value; montar(); } }, cfg.profissionais.map(p => h("option", { value: p.id, selected: p.id === pid }, p.nome))) : null;
  const montar = () => {
    const p = cfg.profissionais.find(x => x.id === pid); if (!p) return;
    const linhas = [1, 2, 3, 4, 5, 6, 0].map(w => {
      const lista = h("div", { class: "cx-per" });
      const addPer = (i = "08:00", f = "12:00") => lista.append(h("span", { class: "cx-per-item" }, h("input", { type: "time", valor: i, "aria-label": `Início ${DIAS[w]}` }), "às", h("input", { type: "time", valor: f, "aria-label": `Fim ${DIAS[w]}` }),
        h("button", { type: "button", class: "bt bt-ghost bt-icone", "aria-label": "Remover período", onclick: e => e.currentTarget.parentElement.remove() }, ic("x"))));
      for (const [i, f] of p.semana[w] || []) addPer(i, f);
      return h("div", { class: "cx-dia", dados: { w } }, h("b", {}, DIAS[w]), lista, h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => addPer("13:30", "18:00") }, ic("mais"), "Período"));
    });
    const salvar = h("button", { class: "bt bt-pri", type: "button", onclick: async () => {
      const semana = {};
      box.querySelectorAll(".cx-dia").forEach(dv => { semana[dv.dataset.w] = [...dv.querySelectorAll(".cx-per-item")].map(it => [...it.querySelectorAll("input")].map(i => i.value)).filter(([i, f]) => i && f); });
      try { await enviando(salvar, () => api(`/agenda/disponibilidade/${pid}`, { metodo: "PUT", dados: { semana } })); p.semana = semana; msg(aviso, "Horário salvo. Já vale para novos agendamentos.", "ok"); recarregar(); }
      catch (e) { if (e.status === 401) return tratar(e); msg(aviso, e.message); }
    } }, "Salvar horário");
    box.replaceChildren(...linhas, h("div", { class: "modal-acoes" }, salvar));
  };
  montar();
  return h("div", {}, aviso, sel ? campo("Profissional", sel) : null, h("p", { class: "cx-nota" }, "Fora destes períodos o horário aparece hachurado e não é oferecido no site."), box);
}
function cfgServicos(cfg) {
  const aviso = h("div");
  return h("div", {}, aviso, h("p", { class: "cx-nota" }, "Intervalo = tempo livre reservado depois do atendimento (organização da sala, anotações)."),
    h("div", { class: "cx-serv" }, cfg.servicos.map(s => {
      const dur = h("input", { type: "number", min: 5, max: 480, step: 5, valor: s.duracao, "aria-label": "Duração em minutos" });
      const buf = h("input", { type: "number", min: 0, max: 120, step: 5, valor: s.intervalo, "aria-label": "Intervalo em minutos" });
      const ativo = h("input", { type: "checkbox", checked: s.ativo, "aria-label": "Ativo" });
      const bt = h("button", { class: "bt bt-sec bt-sm", type: "button", onclick: async () => {
        try { await enviando(bt, () => api(`/agenda/servicos/${s.id}`, { metodo: "PUT", dados: { duracao: Number(dur.value), intervalo: Number(buf.value), ativo: ativo.checked } })); msg(aviso, `${s.nome}: salvo.`, "ok"); }
        catch (e) { if (e.status === 401) return tratar(e); msg(aviso, e.message); }
      } }, "Salvar");
      return h("div", { class: "cx-serv-l" }, h("b", {}, s.nome), h("label", {}, h("small", {}, "Duração (min)"), dur), h("label", {}, h("small", {}, "Intervalo (min)"), buf), h("label", { class: "check" }, ativo, h("span", {}, "Ativo")), bt);
    })));
}
function cfgRegras(cfg) {
  const r = cfg.regras, aviso = h("div");
  const num = (n, v, min, max) => h("input", { type: "number", name: n, valor: v, min, max, required: true });
  const chk = (n, v, rot) => h("label", { class: "check" }, h("input", { type: "checkbox", name: n, checked: v }), h("span", {}, rot));
  const f = h("form", {}, aviso,
    h("div", { class: "g3" }, campo("Antecedência mínima (horas)", num("antecedenciaMinHoras", r.antecedenciaMinHoras, 0, 168), "Para agendamento pelo site e portal."),
      campo("Agenda aberta (dias à frente)", num("diasAFrente", r.diasAFrente, 1, 365)), campo("Horários a cada (min)", num("passoMin", r.passoMin, 5, 120))),
    h("h4", {}, "Lembretes programados"),
    chk("lembrete24h", r.lembrete24h, "Lembrete 24 horas antes"),
    h("div", { class: "g2" }, chk("lembreteDia", r.lembreteDia, "Lembrete no dia da consulta"), campo("Horário do lembrete do dia", h("input", { type: "time", name: "lembreteDiaHora", valor: r.lembreteDiaHora }))),
    h("div", { class: "g2" }, chk("posConsulta", r.posConsulta, "Mensagem pós-consulta (quando autorizada)"), campo("Horas depois do atendimento", num("posConsultaHoras", r.posConsultaHoras ?? 2, 0, 72))),
    h("p", { class: "cx-nota" }, "No portal do paciente os lembretes já funcionam. Pelo WhatsApp, só depois de configurar a API oficial da Meta."),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Salvar regras")));
  f.addEventListener("submit", async e => {
    e.preventDefault(); const v = valores(f);
    const dados = { antecedenciaMinHoras: Number(v.antecedenciaMinHoras), diasAFrente: Number(v.diasAFrente), passoMin: Number(v.passoMin), lembrete24h: Boolean(v.lembrete24h), lembreteDia: Boolean(v.lembreteDia), lembreteDiaHora: v.lembreteDiaHora, posConsulta: Boolean(v.posConsulta), posConsultaHoras: Number(v.posConsultaHoras) };
    try { const x = await enviando(f.querySelector("[type=submit]"), () => api("/agenda/regras", { metodo: "PUT", dados })); cfg.regras = x.regras; msg(aviso, "Regras salvas.", "ok"); }
    catch (err) { if (err.status === 401) return tratar(err); msg(aviso, err.message); }
  });
  return f;
}
