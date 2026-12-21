// CORPUS CONNECT · Portal do profissional (técnico, objetivo, com isolamento por profissional feito no servidor)
import { api, h, ic, foto, iniciais, primeiro, dataBR, dataHoraBR, mesCurto, idade, telBR, hoje, somaDias, tamanho, numBR, etqStatus, toast, msg, enviando, modal, confirmar,
  mostrarLink, campo, valores, soDigitos, mascaraTel, mascaraCpf, cpfValido, vazio, esqueleto, grafico, exigirSessao, montarShell, cabecalho, card, kpi, abrirDocumento, protegido, trocarSenha } from "/clinica/portal/nucleo.js";
import { MODELOS, SERVICO_NOME, ETAPAS, CATEGORIAS_DOC } from "/clinica/portal/modelos.js";
import { configurarConsultorio, telaFinanceiro, telaMensagens, telaArtes, cartaoAgendaGoogle } from "/clinica/portal/consultorio.js";
import { configurarCalendario, telaCalendario, abrirConsulta, novaConsulta as novaConsultaCal } from "/clinica/portal/calendario.js";
import { cardGoogleProf } from "/clinica/portal/integracoes-ui.js";
import { cardAssinatura } from "/clinica/portal/pedido-pdf.js";
import { abaInstrumentos } from "/clinica/portal/instrumentos-ui.js";
import { telaChat } from "/clinica/portal/chat-ui.js";
import { telaTabelas } from "/clinica/portal/tabelas.js";
import { abaExames } from "/clinica/portal/exames-lab.js";
import { telaCentralExames } from "/clinica/portal/exames-central.js";
import { telaPainelClinico } from "/clinica/portal/painel-clinico.js";
import { cardResumoIA } from "/clinica/portal/nutri-ia-ui.js";
import { INSTRUMENTOS, instrumentosDe } from "/clinica/portal/instrumentos.js";
import { configurar as configurarNutri, estado as NUTRI, abaNutricao, abaDiario, editorFerramenta, telaCalculadoras, telaAlimentos, telaBiblioteca, telaRelatorios, zap } from "/clinica/portal/nutri.js";

const ITENS_BASE = [
  { titulo: "Consultório" },
  { id: "inicio", rotulo: "Visão geral", curto: "Início", icone: "casa" },
  { id: "agenda", rotulo: "Minha agenda", curto: "Agenda", icone: "cal" },
  { id: "pacientes", rotulo: "Meus pacientes", curto: "Pacientes", icone: "users" },
  { id: "atendimentos", rotulo: "Atendimentos", curto: "Registros", icone: "estetoscopio" },
  { id: "chat", rotulo: "Chat com pacientes", curto: "Chat", icone: "chat" },
  { id: "prontuarios", rotulo: "Prontuários", icone: "clipboard" },
  { id: "documentos", rotulo: "Documentos", icone: "docs" },
  { id: "relatorios", rotulo: "Relatórios", icone: "grafico" },
  { id: "financeiro", rotulo: "Financeiro", icone: "balanca" },
  { id: "mensagens", rotulo: "Mensagens WhatsApp", curto: "Mensagens", icone: "zap" },
  { id: "artes", rotulo: "Artes para redes", curto: "Artes", icone: "coracao" },
  { titulo: "Nutrição clínica", nutri: true },
  { id: "nutrios", rotulo: "NutriOS · Consultório", curto: "NutriOS", icone: "estetoscopio", href: "/nutri/", novo: "Novo", nutri: true },
  { id: "painel", rotulo: "Painel clínico", curto: "Painel", icone: "grafico", nutri: true },
  { id: "exames", rotulo: "Central de exames", curto: "Exames", icone: "auditoria", nutri: true },
  { id: "calculadoras", rotulo: "Calculadoras", icone: "balanca", nutri: true },
  { id: "alimentos", rotulo: "Tabelas de alimentos", curto: "Alimentos", icone: "lupa", nutri: true },
  { id: "biblioteca", rotulo: "Biblioteca de modelos", curto: "Biblioteca", icone: "docs", nutri: true },
  { id: "exames-exemplo", rotulo: "Exames: exemplo", curto: "Exemplo", icone: "auditoria", nutri: true },
  { titulo: "Conta" },
  { id: "perfil", rotulo: "Meu perfil", curto: "Perfil", icone: "user" }
];
const TIPOS_DOC = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WEBP" };

let EU, PROF, shell, sujo = false;
const P = fn => protegido("profissional", fn);
const pode = perm => PROF.permissoes.includes(perm);
const servNome = s => SERVICO_NOME[s] || s;
// foto do paciente (servida só a quem tem acesso a ele) ou iniciais
const avPaciente = (p, cls = "av") => p?.foto && p.id ? h("img", { class: cls + " av-img", src: `/clinica/api/portal/prof/pacientes/${encodeURIComponent(p.id)}/foto?v=${encodeURIComponent(p.foto)}`, alt: "", loading: "lazy" }) : h("span", { class: cls }, iniciais(p?.nome));
let salvarEditorAtual = null;
const etqAtend = s => s === "rascunho" ? h("span", { class: "etq etq-amar" }, "Rascunho") : h("span", { class: "etq etq-verde" }, "Finalizado");

addEventListener("beforeunload", e => { if (sujo || NUTRI.sujo) { e.preventDefault(); e.returnValue = ""; } });
const ehNutri = () => PROF.disciplina !== "psicanalise";
// ferramentas de nutrição liberadas para todos os profissionais (pedido do usuário em 09/12/2026).
// Elas ficam isoladas por profissional no servidor e não alcançam o acompanhamento psicanalítico.
const temFerramentasNutri = () => true;

(async () => {
  EU = await exigirSessao("professional", "profissional"); if (!EU) return;
  PROF = EU.profissional;
  configurarNutri(PROF, P); configurarConsultorio(PROF);
  const ITENS = ITENS_BASE.filter(i => !i.nutri || temFerramentasNutri());
  shell = montarShell({ ambiente: "prof", portal: "profissional", eu: EU, itens: ITENS, celular: ["inicio", "agenda", "pacientes", "atendimentos"],
    tag: "Área do Profissional", aoNavegar: abrir });
  configurarCalendario({ shell, eu: EU, admin: false, aoRegistrar: registrarDaConsulta });
  contarChat(); setInterval(() => { if (document.visibilityState === "visible" && shell.atual !== "chat") contarChat(); }, 60e3);
})();
// mensagens de pacientes ainda não lidas (ícone do Chat)
async function contarChat() { try { const { naoLidas } = await api("/prof/chat"); shell.contadores("chat", naoLidas); } catch { /* sem conexão */ } }
// iniciar conversa com um paciente que você atende
async function escolherPacienteChat() {
  const { pacientes } = await api("/prof/pacientes");
  const busca = h("input", { placeholder: "Buscar pelo nome", "aria-label": "Buscar paciente" });
  const lista = h("ul", { class: "lista" });
  const pinta = () => { const q = busca.value.trim().toLowerCase(); const l = pacientes.filter(p => p.status !== "encerrado" && (!q || p.nome.toLowerCase().includes(q))).slice(0, 40);
    lista.replaceChildren(l.length ? l.map(p => h("li", {}, h("a", { class: "item branco", href: "#chat/" + p.id, onclick: () => m.fechar() }, avPaciente(p), h("div", { class: "corpo" }, h("b", {}, p.nome), h("span", { class: "meta" }, p.ultimo ? `Último atendimento em ${dataBR(p.ultimo)}` : "Consulta marcada")), ic("setad"))))
      : h("li", {}, vazio("users", "Nenhum paciente encontrado"))); };
  busca.addEventListener("input", pinta);
  const m = modal("Nova conversa", "Escolha um paciente que você atende.", h("div", {}, busca, h("div", { class: "mb" }), lista));
  pinta(); busca.focus();
}

async function abrir(id, el, args) {
  sujo = false; salvarEditorAtual = null; NUTRI.sujo = false; NUTRI.salvar = null;
  if (id === "nutrios") { location.href = "/nutri/"; return; }
  if (id === "pacientes" && args[0] && args[1] === "ferramenta" && args[2]) return editorFerramenta(el, args[0], args[2], args[3] || "novo");
  if (id === "pacientes" && args[0]) return ficha(el, args[0], args[1]);
  if (id === "atendimentos" && args[0]) return editor(el, args[0]);
  if (id === "biblioteca" && args[0] === "novo" && args[1]) return editorFerramenta(el, null, args[1], "novo", { biblioteca: true });
  if (id === "biblioteca" && args[0] === "editar" && args[1]) return editorFerramenta(el, null, null, args[1], { biblioteca: true });
  if (id === "calculadoras") return telaCalculadoras(el, args);
  if (id === "chat") return telaChat(el, args, { papel: "prof", contadores: n => shell.contadores("chat", n), novaConversa: escolherPacienteChat });
  if (id === "alimentos") return telaTabelas(el, args);
  if (id === "painel") return telaPainelClinico(el, { zap, nomeProf: PROF.nome });
  if (id === "exames") return telaCentralExames(el);
  if (id === "exames-exemplo") return abaExames(el, { id: "exemplo", nome: "Paciente Exemplo" }, { demo: true, prof: PROF });
  await ({ inicio, agenda, pacientes, atendimentos, prontuarios, documentos, perfil, relatorios: telaRelatorios, alimentos: telaAlimentos, biblioteca: telaBiblioteca, financeiro: telaFinanceiro, mensagens: telaMensagens, artes: telaArtes })[id](el);
}

// ================================================================== VISÃO GERAL
async function inicio(el) {
  const d = await api("/prof/painel");
  const hr = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" })) % 24, saud = hr < 12 ? "Bom dia" : hr < 18 ? "Boa tarde" : "Boa noite";
  const ind = d.indicadores;
  shell.contadores("atendimentos", ind.pendentes);
  const prox = d.agendaHoje.find(c => ATIVAS.includes(c.status) && !c.atendimento && c.hora >= horaAgora()) || d.proximas[0];
  el.replaceChildren(
    h("section", { class: "hero-prof" },
      h("img", { class: "hero-foto", src: foto(PROF.foto), alt: "" }),
      h("div", { class: "hero-tx" }, h("p", { class: "tag" }, [PROF.especialidade, PROF.registro || (PROF.areas || []).filter(a => a !== PROF.especialidade).slice(0, 3).join(", ")].filter(Boolean).join(" · ")),
        h("h2", {}, `${saud}, ${primeiro(PROF.nome)}`),
        h("p", {}, ind.consultasHoje ? `Você tem ${ind.consultasHoje} consulta${ind.consultasHoje === 1 ? "" : "s"} hoje${ind.pendentes ? ` e ${ind.pendentes} registro${ind.pendentes === 1 ? "" : "s"} para finalizar` : ""}.` : ind.pendentes ? `Agenda livre hoje. ${ind.pendentes} registro${ind.pendentes === 1 ? "" : "s"} aguardando finalização.` : "Agenda livre hoje. Tudo em dia por aqui."),
        h("div", { class: "acoes" }, h("button", { class: "bt bt-pri", onclick: () => novoAtendimento() }, ic("mais"), "Registrar atendimento"),
          h("a", { class: "bt bt-vidro", href: "#agenda" }, ic("cal"), "Minha agenda"), h("button", { class: "bt bt-vidro", onclick: () => shell.abrirNotificacoes() }, ic("sino"), d.naoLidas ? `${d.naoLidas} aviso${d.naoLidas === 1 ? "" : "s"}` : "Avisos"))),
      prox ? h("button", { class: "hero-prox", onclick: () => detalheConsulta(prox), "aria-label": `Abrir próximo atendimento: ${prox.paciente || "Paciente"}, ${prox.data === hoje() ? "hoje" : dataBR(prox.data)} às ${prox.hora}` },
        h("small", { class: "hp-t" }, "Próximo atendimento"),
        h("div", { class: "hp-quando" }, h("b", {}, prox.data === hoje() ? "Hoje" : dataBR(prox.data).slice(0, 5)), h("i", {}, prox.hora)),
        h("div", { class: "hp-l" }, avPaciente({ id: prox.paciente_id, nome: prox.paciente, foto: prox.pacienteFoto }),
          h("div", { class: "hp-tx" }, h("b", {}, prox.paciente || "Paciente"), h("em", {}, prox.servicoNome))),
        h("div", { class: "hp-pe" }, etqStatus(prox.status), h("span", { class: "hp-ver" }, "Ver detalhes", ic("setad", "i hp-seta")))) : null),
    h("div", { class: "grade g-4 mb" },
      kpi("Consultas hoje", String(ind.consultasHoje), "calok", "", ind.consultasHoje ? "Veja a lista abaixo" : "Agenda livre hoje", () => location.hash = "#agenda"),
      kpi("Próximos 7 dias", String(ind.proximos), "cal", "verde", "Agendadas ou confirmadas", () => location.hash = "#agenda"),
      kpi("Pacientes atendidos", String(ind.pacientesAtendidos), "users", "bege", "Com atendimento registrado", () => location.hash = "#pacientes"),
      kpi("Registros pendentes", String(ind.pendentes), "clipboard", ind.pendentes ? "amar" : "", ind.pendentes ? "Rascunhos para finalizar" : "Tudo em dia", () => location.hash = "#atendimentos")),
    cardInstrumentos(),
    h("div", { class: "grade g-21" },
      card("Agenda de hoje", "relogio", d.agendaHoje.length ? h("ul", { class: "lista cal-dia" }, d.agendaHoje.map(c => itemConsulta(c, { destaque: c === prox }))) : vazio("cal", "Nenhuma consulta hoje", "Consultas marcadas pelo site, pela clínica ou por você aparecem aqui."),
        h("a", { class: "bt bt-ghost bt-sm", href: "#agenda" }, "Abrir agenda")),
      h("div", { class: "grade" },
        card("Rascunhos pendentes", "editar", d.rascunhos.length ? h("ul", { class: "lista" }, d.rascunhos.map(r => h("li", {}, h("a", { class: "item", href: "#atendimentos/" + r.id },
          h("div", { class: "corpo" }, h("b", {}, r.paciente), h("span", { class: "meta" }, `${dataBR(r.data)} · ${r.servico}`)), ic("setad")))))
          : vazio("ok", "Nenhum rascunho", "Atendimentos ainda não finalizados aparecem aqui.")),
        card("Próximas consultas", "cal", d.proximas.length ? h("ul", { class: "lista" }, d.proximas.map(c => itemConsulta(c, { compacto: true }))) : vazio("cal", "Sem próximas consultas")))));
}

const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" });

// linha de consulta reutilizada em várias telas
function itemConsulta(c, { compacto = false, destaque = false } = {}) {
  return h("li", { class: "item branco" + (destaque ? " destaque" : ""), onclick: () => detalheConsulta(c), tabindex: "0", onkeydown: e => { if (e.key === "Enter") detalheConsulta(c); } },
    compacto ? h("div", { class: "dia" }, h("small", {}, mesCurto(c.data)), h("b", {}, c.data.slice(8))) : h("span", { class: "hora" }, c.hora),
    compacto ? null : avPaciente({ id: c.paciente_id, nome: c.paciente, foto: c.pacienteFoto }),
    h("div", { class: "corpo" }, h("b", {}, c.paciente || "Paciente", destaque ? h("span", { class: "etq etq-ouro sem-ponto" }, "Próxima") : null), h("span", { class: "meta" }, h("span", {}, compacto ? `${c.hora} · ${c.servicoNome}` : c.servicoNome), h("span", {}, `${c.duracao} min`),
      c.convidado ? h("span", {}, c.origem === "site" ? "Agendou pelo site (sem cadastro)" : "Sem cadastro no portal") : null)),
    h("div", { class: "dir" }, c.atendimento ? etqAtend(c.atendimento.status) : etqStatus(c.status)));
}

// detalhes e ações da consulta: painel lateral do calendário (calendario.js)
function detalheConsulta(c) { abrirConsulta(c.id); }

async function registrarDaConsulta(c) {
  if (!c.paciente_id) return novoAtendimento({ consulta: c });
  try {
    const { id } = await api("/prof/atendimentos", { metodo: "POST", dados: { paciente_id: c.paciente_id, data: c.data, hora: c.hora, servico: c.servico, consulta_id: c.id } });
    location.hash = "#atendimentos/" + id;
  } catch (e) { if (e.status === 401) return location.replace("/clinica/profissional/login/?sessao=1"); toast(e.message, true); }
}

// ================================================================== AGENDA (Corpus Intelligence: calendario.js)
const ATIVAS = ["agendada", "aguardando_confirmacao", "confirmada", "reagendamento_solicitado"];
async function agenda(el) { return telaCalendario(el); }
async function novaConsulta(pacientePre) { return novaConsultaCal({ paciente_id: pacientePre || "" }); }

// ================================================================== PACIENTES
const FP = { q: "", periodo: "", status: "" }; let ORDEM = "recentes";
const ORDENS = { recentes: (a, b) => String(b.ultimo || "").localeCompare(String(a.ultimo || "")), nome: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
  proxima: (a, b) => (a.proxima ? 0 : 1) - (b.proxima ? 0 : 1) || String(a.proxima || "").localeCompare(String(b.proxima || "")), atendimentos: (a, b) => b.total - a.total };
async function pacientes(el) {
  const lista = h("div");
  const busca = h("input", { type: "search", placeholder: "Buscar pelo nome", valor: FP.q, "aria-label": "Buscar paciente" });
  let t; busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { FP.q = busca.value; carregar(); }, 300); });
  const periodo = h("select", { "aria-label": "Período", onchange: e => { FP.periodo = e.target.value; carregar(); } },
    [["", "Qualquer período"], ["30", "Últimos 30 dias"], ["90", "Últimos 3 meses"], ["180", "Últimos 6 meses"], ["365", "Último ano"]].map(([v, r]) => h("option", { value: v, selected: FP.periodo === v }, r)));
  const status = h("div", { class: "seg", role: "group", "aria-label": "Situação" }, [["", "Todos"], ["ativo", "Ativos"], ["inativo", "Inativos"]].map(([v, r]) =>
    h("button", { "aria-pressed": String(FP.status === v), onclick: e => { FP.status = v; status.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); carregar(); } }, r)));
  const ordem = h("select", { "aria-label": "Ordenar", onchange: e => { ORDEM = e.target.value; carregar(); } },
    [["recentes", "Atendidos recentemente"], ["proxima", "Próxima consulta"], ["nome", "Nome (A–Z)"], ["atendimentos", "Mais atendimentos"]].map(([v, r]) => h("option", { value: v, selected: ORDEM === v }, r)));
  el.replaceChildren(
    cabecalho("Meus pacientes", "Só aparecem aqui pacientes que você já atendeu. Ninguém mais vê esta lista.", h("button", { class: "bt bt-pri", onclick: () => novoAtendimento() }, ic("mais"), "Registrar atendimento")),
    h("section", { class: "card" }, h("div", { class: "filtros" }, h("label", { class: "busca" }, ic("lupa"), busca), periodo, ordem, status), lista));
  async function carregar() {
    lista.replaceChildren(esqueleto(4, 52));
    const qs = new URLSearchParams(Object.entries(FP).filter(([, v]) => v));
    const d = await api("/prof/pacientes?" + qs).catch(e => { if (e.status === 401) location.replace("/clinica/profissional/login/?sessao=1"); throw e; });
    d.pacientes.sort(ORDENS[ORDEM]);
    lista.replaceChildren(
      d.pacientes.length ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela" },
        h("thead", {}, h("tr", {}, ["Paciente", "Último atendimento", "Atendimentos", "Próxima consulta", "Situação"].map(x => h("th", {}, x)))),
        h("tbody", {}, d.pacientes.map(p => h("tr", { class: "click", tabindex: "0", onclick: () => location.hash = "#pacientes/" + p.id, onkeydown: e => { if (e.key === "Enter") location.hash = "#pacientes/" + p.id; } },
          h("td", {}, h("div", { class: "pessoa" }, avPaciente(p), h("div", {}, h("b", {}, p.nome), h("small", {}, [idade(p.nascimento), p.alergias ? "⚠ alergias" : ""].filter(Boolean).join(" · "))))),
          h("td", { class: "num" }, dataBR(p.ultimo)), h("td", { class: "num" }, String(p.total)),
          h("td", { class: "num" }, p.proxima ? `${dataBR(p.proxima.slice(0, 10))} ${p.proxima.slice(11)}` : "–"),
          h("td", {}, h("span", { class: "etq " + (p.status === "ativo" ? "etq-verde" : "etq-cinza") }, { ativo: "Ativo", inativo: "Inativo", encerrado: "Encerrado" }[p.status])))))))
        : vazio("users", FP.q || FP.periodo || FP.status ? "Nenhum paciente com esses filtros" : "Você ainda não tem pacientes",
          "O paciente entra na sua lista quando você registra o primeiro atendimento.", h("button", { class: "bt bt-sec bt-sm", onclick: () => novoAtendimento() }, "Registrar atendimento")),
      d.compartilhados.length ? h("div", {}, h("h3", { class: "rot" }, "Compartilhados com você por colegas"),
        h("ul", { class: "lista" }, d.compartilhados.map(p => h("li", {}, h("a", { class: "item", href: "#pacientes/" + p.id }, h("span", { class: "av" }, iniciais(p.nome)), h("div", { class: "corpo" }, h("b", {}, p.nome), h("span", { class: "meta" }, "Acesso de leitura a atendimentos compartilhados")), ic("setad")))))) : null);
    const sub = lista.querySelector("h3.rot"); if (sub) sub.style.margin = "22px 0 10px";
  }
  await carregar();
}

// instrumentos da área de cada profissional (abrem pela ficha do paciente, aba Acompanhamento)
function cardInstrumentos() {
  const { meus } = instrumentosDe(PROF);
  if (!meus.length) return null;
  const psi = PROF.disciplina === "psicanalise";
  return card(psi ? "Acompanhamento psicanalítico" : "Instrumentos da sua área", psi ? "cadeado" : "clipboard",
    h("div", {}, h("div", { class: "ins-atalhos" }, meus.map(k => h("a", { class: "ins-atalho", href: "#pacientes" },
      h("span", { class: "ins-ic" }, ic(INSTRUMENTOS[k].icone || "clipboard")), h("span", {}, h("b", {}, INSTRUMENTOS[k].nome), h("small", {}, INSTRUMENTOS[k].curto))))),
      h("p", { class: "cx-nota" }, psi ? "Registros confidenciais: só você tem acesso. Abra pela ficha do paciente, na aba Acompanhamento psicanalítico."
        : "Abra pela ficha do paciente, na aba Acompanhamento. Cada registro fica só com você e forma a evolução do paciente.")),
    h("a", { class: "bt bt-ghost bt-sm", href: "#pacientes" }, "Meus pacientes"));
}

// ficha do paciente
async function ficha(el, id, abaInicial) {
  const d = await api("/prof/pacientes/" + encodeURIComponent(id));
  const p = d.paciente, s = d.saude;
  const meta = [idade(p.nascimento) && `${idade(p.nascimento)} (${dataBR(p.nascimento)})`, telBR(p.telefone), p.email, `Código ${p.codigo}`].filter(Boolean);
  const acesso = p.semConta ? h("span", { class: "etq etq-cinza" }, "Sem acesso ao portal") : p.temAcesso ? h("span", { class: "etq etq-verde" }, "Usa o portal") : h("span", { class: "etq etq-amar" }, "Conta pendente");
  const abas = [["atend", "Atendimentos", d.atendimentos.length], ["acomp", ehNutri() ? "Acompanhamento" : "Acompanhamento psicanalítico", null], ...(temFerramentasNutri() ? [["nutricao", "Nutrição", null], ["exames", "Exames", null], ["diario", "Diário alimentar", null]] : []), ["evol", "Evolução", d.medidas.length], ["cons", "Consultas", d.consultas.length], ["docs", "Documentos", d.documentos.length]];
  if (d.compartilhados.length) abas.push(["comp", "Compartilhados comigo", d.compartilhados.length]);
  const area = h("div");
  const barra = h("div", { class: "abas", role: "tablist" }, abas.map(([k, r, n]) => h("button", { role: "tab", "aria-selected": "false", dados: { aba: k }, onclick: () => aba(k) }, n == null ? r : `${r} (${n})`)));
  el.replaceChildren(
    h("a", { class: "bt bt-ghost bt-sm mb", href: "#pacientes" }, ic("seta"), "Meus pacientes"),
    h("section", { class: "card mb" },
      h("div", { class: "ficha-cab" }, avPaciente(p, "av av-g"),
        h("div", {}, h("h2", {}, p.nome), h("div", { class: "meta" }, meta.map(x => h("span", {}, x)), acesso)),
        h("div", { class: "acoes" },
          d.vinculado ? h("button", { class: "bt bt-pri", onclick: P(async () => { const r = await novoRapido(p); if (r) location.hash = "#atendimentos/" + r; }) }, ic("estetoscopio"), "Novo atendimento")
            : h("button", { class: "bt bt-pri", onclick: () => novoAtendimento({ pacienteId: p.id, pacienteNome: p.nome }) }, ic("estetoscopio"), "Registrar atendimento"),
          pode("agenda.editar") && d.vinculado ? h("button", { class: "bt bt-lin", onclick: P(() => novaConsulta(p.id)) }, ic("cal"), "Agendar") : null,
          pode("documentos.enviar") && d.vinculado ? h("button", { class: "bt bt-lin", onclick: P(() => enviarDocumento({ pacienteId: p.id })) }, ic("subir"), "Documento") : null,
          !p.semConta && p.temAcesso ? h("a", { class: "bt bt-lin", href: "#chat/" + p.id }, ic("chat"), "Chat") : null,
          p.semConta && d.vinculado ? h("button", { class: "bt bt-lin", onclick: P(async () => {
            if (!await confirmar("Gerar acesso ao portal?", `Será criado um link pessoal para ${primeiro(p.nome)} criar a senha. O link vale 72 horas.`, "Gerar link")) return;
            const r = await api(`/prof/pacientes/${p.id}/convite`, { metodo: "POST", dados: {} }); mostrarLink("Link de primeiro acesso", `Válido por ${r.validade}. Envie apenas para o paciente.`, r.link);
          }) }, ic("link"), "Gerar acesso") : null)),
      p.menor && p.responsavel ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, `Menor de idade. Responsável legal: ${p.responsavel.nome} (${p.responsavel.parentesco}) · ${telBR(p.responsavel.telefone)}`)) : null,
      h("div", { class: "alertas" },
        h("div", {}, h("b", {}, "Objetivo"), s.objetivo || "Não informado"),
        h("div", { class: s.alergias ? "forte" : "" }, h("b", {}, "Alergias"), s.alergias || "Nenhuma informada"),
        h("div", {}, h("b", {}, "Medicamentos"), s.medicamentos || "Nenhum informado"),
        h("div", {}, h("b", {}, "Condições de saúde"), s.condicoes || "Nenhuma informada"))),
    h("section", { class: "card" }, barra, area));
  if (p.menor && p.responsavel) el.querySelector(".ficha-cab + .msg").style.marginTop = "16px";
  function aba(k) {
    barra.querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.aba === k)));
    history.replaceState(null, "", `#pacientes/${p.id}${k === "atend" ? "" : "/" + k}`);
    if (k === "acomp") return abaInstrumentos(area, p).catch(e => area.replaceChildren(vazio("alerta", "Não foi possível carregar", e.message)));
    if (k === "nutricao") return abaNutricao(area, p).catch(e => area.replaceChildren(vazio("alerta", "Não foi possível carregar", e.message)));
    if (k === "exames") return abaExames(area, p, { prof: PROF }).catch(e => area.replaceChildren(vazio("alerta", "Não foi possível carregar", e.message)));
    if (k === "diario") return abaDiario(area, p).catch(e => area.replaceChildren(vazio("alerta", "Não foi possível carregar", e.message)));
    if (k === "atend") area.replaceChildren(d.atendimentos.length ? h("div", { class: "linha-tempo" }, d.atendimentos.map(a => h("div", { class: "lt-item " + a.status },
      h("a", { class: "card link", href: "#atendimentos/" + a.id }, h("div", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, `${a.servicoNome} · ${dataBR(a.data)}${a.hora ? " " + a.hora : ""}`),
        h("span", { class: "meta" }, a.liberado ? h("span", {}, "Orientações liberadas ao paciente") : h("span", {}, "Não liberado ao paciente"), a.adendos ? h("span", {}, `${a.adendos} adendo(s)`) : null)), etqAtend(a.status))))))
      : vazio("clipboard", "Nenhum atendimento seu com este paciente", d.vinculado ? "" : "Você vê esta ficha porque há consulta marcada com você."));
    if (k === "evol") {
      const campos = [["peso", "Peso", "kg"], ["gordura", "% gordura", "%"], ["massa_magra", "Massa magra", "kg"], ["cintura", "Cintura", "cm"], ["quadril", "Quadril", "cm"], ["altura", "Altura", "cm"]];
      const graf = h("div"), seg = h("div", { class: "seg mb", role: "group" }, campos.slice(0, 5).map(([c, r, un], i) => h("button", { "aria-pressed": String(i === 0), onclick: ev => {
        seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false")); ev.currentTarget.setAttribute("aria-pressed", "true");
        graf.replaceChildren(grafico(d.medidas, c, un) || vazio("grafico", "Poucos dados", "São necessárias ao menos duas medições."));
      } }, r)));
      graf.replaceChildren(grafico(d.medidas, "peso", "kg") || vazio("grafico", "Poucos dados", "São necessárias ao menos duas medições."));
      area.replaceChildren(d.medidas.length ? h("div", {}, seg, graf, h("div", { class: "tab-wrap" }, h("table", { class: "tabela" },
        h("thead", {}, h("tr", {}, h("th", {}, "Data"), campos.map(([, r, un]) => h("th", {}, `${r} (${un})`)), h("th", {}, "IMC"))),
        h("tbody", {}, [...d.medidas].reverse().map(m => h("tr", {}, h("td", { class: "num" }, dataBR(m.data)), campos.map(([c]) => h("td", { class: "num" }, numBR(m[c]))),
          h("td", { class: "num" }, imc(m.peso, m.altura ?? ultimaAltura(d.medidas)))))))))
        : vazio("grafico", "Sem medições", "Peso e medidas lançados nos atendimentos finalizados formam a evolução aqui."));
    }
    if (k === "cons") area.replaceChildren(d.consultas.length ? h("ul", { class: "lista" }, d.consultas.map(c => itemConsulta(c, { compacto: true }))) : vazio("cal", "Nenhuma consulta"));
    if (k === "docs") area.replaceChildren(d.documentos.length ? listaDocs(d.documentos) : vazio("docs", "Nenhum documento enviado por você",
      null, pode("documentos.enviar") && d.vinculado ? h("button", { class: "bt bt-sec bt-sm", onclick: P(() => enviarDocumento({ pacienteId: p.id })) }, "Enviar documento") : null));
    if (k === "comp") area.replaceChildren(h("ul", { class: "lista" }, d.compartilhados.map(a => h("li", {}, h("a", { class: "item", href: "#atendimentos/" + a.id },
      h("div", { class: "corpo" }, h("b", {}, `${a.servicoNome} · ${dataBR(a.data)}`), h("span", { class: "meta" }, `Compartilhado por ${a.autor} · somente leitura`)), ic("setad"))))));
  }
  aba(abas.some(([k]) => k === abaInicial) ? abaInicial : d.atendimentos.length || !d.compartilhados.length ? "atend" : "comp");
}
const imc = (p, a) => p && a ? numBR((p / ((a / 100) ** 2)).toFixed(1)) : "–";
const ultimaAltura = ms => [...ms].reverse().find(m => m.altura)?.altura;

// atendimento direto para paciente já vinculado
async function novoRapido(p) {
  const r = await escolherDataServico(`Novo atendimento · ${p.nome}`);
  if (!r) return null;
  const { id } = await api("/prof/atendimentos", { metodo: "POST", dados: { paciente_id: p.id, ...r } });
  return id;
}
function escolherDataServico(titulo, pre = {}) {
  return new Promise(res => {
    const aviso = h("div");
    const f = h("form", {}, aviso, h("div", { class: "g3" },
      campo("Data", h("input", { type: "date", name: "data", required: true, max: hoje(), valor: pre.data && pre.data <= hoje() ? pre.data : hoje() })),
      campo("Horário (opcional)", h("input", { type: "time", name: "hora", valor: pre.hora || "" })),
      campo("Tipo", h("select", { name: "servico" }, PROF.servicos.map(s => h("option", { value: s, selected: pre.servico === s }, servNome(s)))))),
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Abrir registro")));
    let ok = false;
    const m = modal(titulo, "O registro começa como rascunho. Você finaliza quando terminar.", f, { aoFechar: () => { if (!ok) res(null); } });
    f.addEventListener("submit", e => { e.preventDefault(); const d = valores(f); if (d.data > hoje()) return msg(aviso, "A data não pode ser futura."); ok = true; m.fechar(); res({ data: d.data, hora: d.hora || null, servico: d.servico }); });
  });
}

// ================================================================== NOVO ATENDIMENTO (localizar paciente com segurança)
async function novoAtendimento({ consulta, pacienteId, pacienteNome } = {}) {
  const escolhido = { id: pacienteId || null, nome: pacienteNome || "", confirmar: false };
  const corpo = h("div"), aviso = h("div");
  const m = modal("Registrar atendimento", consulta ? `Consulta de ${dataBR(consulta.data)} às ${consulta.hora} · ${consulta.paciente}` : "Localize o paciente. Por segurança, só é possível achar alguém de fora da sua lista com dado exato.", h("div", {}, aviso, corpo), { largo: true });
  let modo = pacienteId ? "pronto" : "meus";
  const { pacientes: meus } = await api("/prof/pacientes").catch(() => ({ pacientes: [] }));
  if (!pacienteId && (consulta || !meus.length)) modo = "buscar";
  desenhar();

  function desenhar() {
    msg(aviso, "");
    const abas = h("div", { class: "seg mb", role: "group" }, [["meus", "Meus pacientes"], ["buscar", "Buscar cadastro"], ...(pode("pacientes.cadastrar") ? [["novo", "Pré-cadastro"]] : [])]
      .map(([k, r]) => h("button", { "aria-pressed": String(modo === k), onclick: () => { modo = k; escolhido.id = null; desenhar(); } }, r)));
    if (escolhido.id) return corpo.replaceChildren(h("div", { class: "item mb" }, h("span", { class: "av" }, iniciais(escolhido.nome)), h("div", { class: "corpo" }, h("b", {}, escolhido.nome), h("span", { class: "meta" }, "Paciente selecionado")),
      pacienteId ? null : h("button", { class: "bt bt-ghost bt-xs", onclick: () => { escolhido.id = null; desenhar(); } }, "Trocar")), passoFinal());
    if (modo === "meus") {
      const q = h("input", { type: "search", placeholder: "Filtrar pelo nome", "aria-label": "Filtrar" }), ul = h("ul", { class: "lista" });
      const pinta = () => { const t = q.value.toLowerCase(); ul.replaceChildren(...meus.filter(p => p.nome.toLowerCase().includes(t)).slice(0, 30).map(p => h("li", {}, h("button", { type: "button", class: "item branco", onclick: () => { Object.assign(escolhido, { id: p.id, nome: p.nome, confirmar: false }); desenhar(); } },
        avPaciente(p), h("div", { class: "corpo" }, h("b", {}, p.nome), h("span", { class: "meta" }, `Último: ${dataBR(p.ultimo)}`)), ic("setad"))))); if (!ul.children.length) ul.append(vazio("users", "Ninguém na sua lista com esse nome")); };
      q.addEventListener("input", pinta); pinta();
      corpo.replaceChildren(abas, h("label", { class: "busca mb" }, ic("lupa"), q), ul);
      corpo.querySelectorAll(".lista .item").forEach(b => { b.style.width = "100%"; b.style.textAlign = "left"; b.style.cursor = "pointer"; });
    }
    if (modo === "buscar") {
      const termo = h("input", { name: "termo", required: true, placeholder: "E-mail, CPF ou telefone com DDD", autocomplete: "off", valor: consulta?.telefone ? telBR(consulta.telefone) : "" });
      const res = h("div");
      const f = h("form", { class: "filtros" }, h("label", { class: "busca" }, ic("lupa"), termo), h("button", { class: "bt bt-sec", type: "submit" }, "Buscar"));
      f.addEventListener("submit", P(async e => {
        e.preventDefault(); msg(aviso, "");
        try {
          const { resultados } = await enviando(f.querySelector("[type=submit]"), () => api("/prof/pacientes/buscar", { metodo: "POST", dados: { termo: termo.value } }));
          res.replaceChildren(resultados.length ? h("ul", { class: "lista" }, resultados.map(r => h("li", { class: "item branco" }, h("span", { class: "av" }, iniciais(r.nome)),
            h("div", { class: "corpo" }, h("b", {}, r.nome), h("span", { class: "meta" }, `Nascimento ${dataBR(r.nascimento)}`, r.telefoneFinal ? h("span", {}, `Telefone final ${r.telefoneFinal}`) : null)),
            h("button", { class: "bt bt-pri bt-sm", onclick: () => { Object.assign(escolhido, { id: r.id, nome: r.nome, confirmar: !r.vinculado }); desenhar(); } }, "É este paciente"))))
            : vazio("lupa", "Nenhum cadastro encontrado", pode("pacientes.cadastrar") ? "Confira o dado ou faça o pré-cadastro com a autorização do paciente." : "Confira o dado digitado.",
              pode("pacientes.cadastrar") ? h("button", { class: "bt bt-sec bt-sm", onclick: () => { modo = "novo"; desenhar(); } }, "Fazer pré-cadastro") : null));
        } catch (err) { msg(aviso, err.message); }
      }));
      corpo.replaceChildren(abas, f, res);
    }
    if (modo === "novo") corpo.replaceChildren(abas, formPreCadastro(async (id, nome) => { Object.assign(escolhido, { id, nome, confirmar: true }); desenhar(); }));
    if (modo === "pronto") { escolhido.id = pacienteId; desenhar(); }
  }
  function passoFinal() {
    const conf = escolhido.confirmar ? h("label", { class: "check" }, h("input", { type: "checkbox", name: "identidade", required: true }),
      h("span", {}, "Confirmei a identidade do paciente (documento com foto ou dados conferidos pessoalmente).")) : null;
    const f = h("form", {}, h("div", { class: "g3" },
      campo("Data", h("input", { type: "date", name: "data", required: true, max: hoje(), valor: consulta && consulta.data <= hoje() ? consulta.data : hoje() })),
      campo("Horário (opcional)", h("input", { type: "time", name: "hora", valor: consulta?.hora || "" })),
      campo("Tipo", h("select", { name: "servico" }, PROF.servicos.map(s => h("option", { value: s, selected: consulta?.servico === s }, servNome(s)))))),
      conf, h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("clipboard"), "Abrir registro")));
    f.addEventListener("submit", async e => {
      e.preventDefault(); const d = valores(f);
      const dados = { paciente_id: escolhido.id, data: d.data, hora: d.hora || null, servico: d.servico, identidadeConfirmada: Boolean(d.identidade) };
      if (consulta) dados.consulta_id = consulta.id;
      try { const { id } = await enviando(f.querySelector("[type=submit]"), () => api("/prof/atendimentos", { metodo: "POST", dados })); m.fechar(); location.hash = "#atendimentos/" + id; }
      catch (err) { if (err.status === 401) return location.replace("/clinica/profissional/login/?sessao=1"); msg(aviso, err.message); }
    });
    return f;
  }
}

function formPreCadastro(aoCriar) {
  const aviso = h("div");
  const nasc = h("input", { type: "date", name: "nascimento", required: true, max: hoje() });
  const resp = h("fieldset", { hidden: true }, h("legend", { class: "rot" }, "Responsável legal (paciente menor de 18 anos)"),
    h("div", { class: "g2" }, campo("Nome do responsável", h("input", { name: "r_nome", maxlength: 100 })), campo("Parentesco", h("input", { name: "r_parentesco", maxlength: 40, placeholder: "Mãe, pai, tutor…" })),
      campo("CPF do responsável", mascaraCpf(h("input", { name: "r_cpf", inputmode: "numeric" }))), campo("Telefone do responsável", mascaraTel(h("input", { name: "r_telefone", inputmode: "tel" })))));
  nasc.addEventListener("change", () => { const a = idade(nasc.value); resp.hidden = !(a && parseInt(a) < 18); });
  const f = h("form", {}, aviso,
    h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Use só para quem está sendo atendido presencialmente. Depois você pode gerar o link para a pessoa criar a própria senha.")),
    campo("Nome completo", h("input", { name: "nome", required: true, maxlength: 100, autocomplete: "off" })),
    h("div", { class: "g3" }, campo("Nascimento", nasc), campo("Telefone com DDD", mascaraTel(h("input", { name: "telefone", required: true, inputmode: "tel", autocomplete: "off" }))),
      campo("Sexo", h("select", { name: "sexo" }, h("option", { value: "" }, "Prefiro não informar"), h("option", { value: "F" }, "Feminino"), h("option", { value: "M" }, "Masculino"), h("option", { value: "O" }, "Outro")))),
    h("div", { class: "g2" }, campo("E-mail (opcional)", h("input", { type: "email", name: "email", maxlength: 200, autocomplete: "off" })), campo("CPF (opcional)", mascaraCpf(h("input", { name: "cpf", inputmode: "numeric", autocomplete: "off" })))),
    resp,
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "autorizado", required: true }), h("span", {}, "O paciente (ou o responsável legal) autorizou o cadastro e o tratamento dos dados para o atendimento, conforme a Política de Privacidade.")),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Cadastrar e continuar")));
  f.addEventListener("submit", async e => {
    e.preventDefault(); const d = valores(f);
    if (d.cpf && !cpfValido(d.cpf)) return msg(aviso, "CPF inválido.");
    const dados = { nome: d.nome, nascimento: d.nascimento, telefone: soDigitos(d.telefone), sexo: d.sexo || null, email: d.email, cpf: soDigitos(d.cpf), autorizado: true };
    if (!resp.hidden) dados.responsavel = { nome: d.r_nome, parentesco: d.r_parentesco, cpf: soDigitos(d.r_cpf), telefone: soDigitos(d.r_telefone) };
    try { const { id } = await enviando(f.querySelector("[type=submit]"), () => api("/prof/pacientes", { metodo: "POST", dados })); toast("Paciente cadastrado."); aoCriar(id, d.nome); }
    catch (err) { if (err.status === 401) return location.replace("/clinica/profissional/login/?sessao=1"); msg(aviso, err.message); }
  });
  return f;
}

// ================================================================== ATENDIMENTOS (lista)
let FA = "";
async function atendimentos(el) {
  const { atendimentos: lista } = await api("/prof/atendimentos" + (FA ? "?status=" + FA : ""));
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Situação" }, [["", "Todos"], ["rascunho", "Rascunhos"], ["finalizado", "Finalizados"]].map(([v, r]) =>
    h("button", { "aria-pressed": String(FA === v), onclick: () => { FA = v; shell.ir(); } }, r)));
  if (!FA) shell.contadores("atendimentos", lista.filter(a => a.status === "rascunho").length);
  el.replaceChildren(
    cabecalho("Atendimentos", "Cada atendimento gera um registro. Rascunhos podem ser editados; finalizados só recebem adendos.", h("button", { class: "bt bt-pri", onclick: () => novoAtendimento() }, ic("mais"), "Registrar atendimento")),
    h("section", { class: "card" }, h("div", { class: "filtros" }, seg),
      lista.length ? h("ul", { class: "lista" }, lista.map(a => h("li", {}, h("a", { class: "item branco", href: "#atendimentos/" + a.id },
        h("div", { class: "dia" }, h("small", {}, mesCurto(a.data)), h("b", {}, a.data.slice(8))),
        h("div", { class: "corpo" }, h("b", {}, a.paciente), h("span", { class: "meta" }, h("span", {}, a.servicoNome), a.hora ? h("span", {}, a.hora) : null, a.liberado ? h("span", {}, "Liberado ao paciente") : null)),
        h("div", { class: "dir" }, etqAtend(a.status))))))
        : vazio("estetoscopio", FA ? "Nada com esse filtro" : "Nenhum atendimento registrado", "Registre a partir da agenda ou pelo botão acima.")));
}

// ================================================================== REGISTRO DO ATENDIMENTO
async function editor(el, id) {
  const { atendimento: a } = await api("/prof/atendimentos/" + encodeURIComponent(id));
  const M = MODELOS[a.modelo] || MODELOS.nutricao;
  const voltar = h("a", { class: "bt bt-ghost bt-sm mb", href: a.meu ? "#pacientes/" + a.paciente_id : "#pacientes" }, ic("seta"), a.paciente);
  const conf = M.confidencial ? h("div", { class: "conf" }, ic("cadeado"), h("span", {}, "Registro confidencial de psicanálise. Só você tem acesso. Não é compartilhado com colegas nem mostrado ao paciente; ele só vê as orientações que você escrever e liberar.")) : null;
  const titulo = h("div", { class: "cab" }, h("div", {}, h("h2", {}, `${a.servicoNome} · ${a.paciente}`),
    h("p", {}, `${dataBR(a.data)}${a.hora ? " às " + a.hora : ""} · ${M.nome}`, a.autor ? ` · registrado por ${a.autor}` : "")), h("div", { class: "acoes" }, etqAtend(a.status)));

  // ---- somente leitura (finalizado ou compartilhado)
  if (a.status !== "rascunho" || !a.meu) {
    const secoes = M.secoes.map(sec => { const itens = sec.campos.filter(c => a.dados[c.id] != null && a.dados[c.id] !== "");
      return itens.length ? card(sec.titulo, ETAPAS.find(E => E.id === (sec.etapa || "registro"))?.icone, h("dl", { class: "reg-campos" }, itens.map(c => h("div", {}, h("dt", {}, c.rotulo), h("dd", {}, c.tipo === "data" ? dataBR(a.dados[c.id]) : c.tipo === "numero" ? numBR(a.dados[c.id]) : a.dados[c.id]))))) : null; }).filter(Boolean);
    const adendos = h("div", {}, a.adendos.length ? a.adendos.map(x => h("div", { class: "adendo" }, h("small", {}, `Adendo · ${dataHoraBR(x.em)}${x.autor ? " · " + x.autor : ""}`), h("div", {}, x.texto))) : h("p", { class: "rot" }, "Nenhum adendo."));
    adendos.querySelectorAll(".adendo div").forEach(x => { x.style.whiteSpace = "pre-wrap"; });
    const lateral = h("div", { class: "lateral" });
    if (a.meu) {
      const txtAd = h("textarea", { rows: 4, maxlength: 8000, placeholder: "Correção ou complemento. O registro original é mantido." });
      lateral.append(
        card("Adendo", "editar", h("div", {}, campo("Novo adendo", txtAd), h("button", { class: "bt bt-sec", onclick: P(async ev => {
          if (txtAd.value.trim().length < 3) return toast("Escreva o adendo.", true);
          await enviando(ev.currentTarget, () => api(`/prof/atendimentos/${a.id}/adendo`, { metodo: "POST", dados: { texto: txtAd.value } })); toast("Adendo registrado."); shell.ir();
        }) }, "Registrar adendo"))),
        card("Para o paciente", "user", h("div", {},
          h("p", { class: "rot" }, a.liberado ? "As orientações e documentos marcados estão visíveis na área do paciente." : "Nada deste atendimento aparece para o paciente."),
          a.resumoPaciente ? h("div", { class: "adendo" }, h("small", {}, "Orientações"), a.resumoPaciente) : null,
          h("button", { class: "bt " + (a.liberado ? "bt-lin" : "bt-pri"), onclick: P(async () => { await api(`/prof/atendimentos/${a.id}/liberar`, { metodo: "POST", dados: { liberar: !a.liberado } }); toast(a.liberado ? "Liberação desfeita." : "Liberado ao paciente."); shell.ir(); }) },
            a.liberado ? "Desfazer liberação" : "Liberar ao paciente"))),
        docsAtendimento(a));
      if (!M.confidencial) lateral.append(compartilhamento(a));
    } else lateral.append(card("Compartilhado com você", "partilha", h("p", { class: "rot" }, `Acesso somente leitura concedido por ${a.autor}. Todo acesso fica registrado.`)));
    el.replaceChildren(...[voltar, titulo, conf].filter(Boolean), h("div", { class: "editor" }, h("div", {}, secoes.length ? secoes : [vazio("clipboard", "Registro sem conteúdo")],
      h("div", { class: "mb" }), card("Adendos", "hist", adendos), a.finalizadoEm ? h("p", { class: "salvo" }, ic("cadeado"), `Finalizado em ${dataHoraBR(a.finalizadoEm)}. O texto original não pode ser alterado.`) : null), lateral));
    el.querySelectorAll(".adendo").forEach(x => { x.style.whiteSpace = "pre-wrap"; });
    el.querySelectorAll(".editor > div:first-child > .card").forEach(x => { x.style.marginBottom = "16px"; });
    return;
  }

  // ---- rascunho editável, em etapas (identificação → finalização)
  const ctx = await api("/prof/pacientes/" + encodeURIComponent(a.paciente_id)).catch(e => { if (e.status === 401) throw e; return null; });
  const form = h("form", { autocomplete: "off", class: "etapas-form", novalidate: true });
  const paineis = Object.fromEntries(ETAPAS.map((E, i) => [E.id, h("section", { class: "etapa-painel", dados: { etapa: E.id }, hidden: true, "aria-label": E.titulo },
    h("div", { class: "etapa-cab" }, h("span", { class: "etapa-n" }, String(i + 1)), h("div", {}, h("small", {}, `Etapa ${i + 1} de ${ETAPAS.length}`), h("h3", {}, E.titulo))))]));
  // 1. identificação
  const pac = ctx?.paciente, sa = ctx?.saude;
  paineis.identificacao.append(h("div", { class: "id-pac" }, avPaciente(pac || { nome: a.paciente }, "av av-g"),
      h("div", {}, h("b", {}, a.paciente), h("div", { class: "meta" }, pac ? [idade(pac.nascimento) && h("span", {}, `${idade(pac.nascimento)} · ${dataBR(pac.nascimento)}`), h("span", {}, telBR(pac.telefone)), h("span", {}, `Código ${pac.codigo}`)] : null))),
    pac?.menor && pac.responsavel ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, `Menor de idade. Responsável: ${pac.responsavel.nome} (${pac.responsavel.parentesco}) · ${telBR(pac.responsavel.telefone)}`)) : null,
    h("dl", { class: "reg-campos" }, h("div", {}, h("dt", {}, "Atendimento"), h("dd", {}, `${a.servicoNome} · ${dataBR(a.data)}${a.hora ? " às " + a.hora : ""}`)), h("div", {}, h("dt", {}, "Modelo de registro"), h("dd", {}, M.nome))),
    sa ? h("div", { class: "alertas" },
      h("div", {}, h("b", {}, "Objetivo"), sa.objetivo || "Não informado"),
      h("div", { class: sa.alergias ? "forte" : "" }, h("b", {}, "Alergias"), sa.alergias || "Nenhuma informada"),
      h("div", {}, h("b", {}, "Medicamentos"), sa.medicamentos || "Nenhum informado"),
      h("div", {}, h("b", {}, "Condições de saúde"), sa.condicoes || "Nenhuma informada")) : null);
  // 2. histórico autorizado: só registros seus com este paciente e os compartilhados formalmente com você
  const anteriores = (ctx?.atendimentos || []).filter(x => x.id !== a.id && x.status === "finalizado");
  const abrirAnterior = (x, alvo, bt) => P(async () => {
    if (!alvo.hidden) { alvo.hidden = true; bt.textContent = "Ver registro"; return; }
    alvo.hidden = false; bt.textContent = "Ocultar"; alvo.replaceChildren(h("div", { class: "giro" }));
    const { atendimento: r } = await api("/prof/atendimentos/" + x.id);
    const Mr = MODELOS[r.modelo] || MODELOS.nutricao;
    const itens = Mr.secoes.flatMap(sec => sec.campos).filter(c => r.dados[c.id] != null && r.dados[c.id] !== "");
    alvo.replaceChildren(itens.length ? h("dl", { class: "reg-campos" }, itens.map(c => h("div", {}, h("dt", {}, c.rotulo), h("dd", {}, c.tipo === "data" ? dataBR(r.dados[c.id]) : c.tipo === "numero" ? numBR(r.dados[c.id]) : r.dados[c.id])))) : h("p", { class: "rot" }, "Registro sem conteúdo."),
      r.adendos.map(ad => h("div", { class: "adendo" }, h("small", {}, `Adendo · ${dataHoraBR(ad.em)}${ad.autor ? " · " + ad.autor : ""}`), h("div", {}, ad.texto))));
  });
  const linhaHist = (x, autor) => { const alvo = h("div", { class: "hist-det", hidden: true }), bt = h("button", { type: "button", class: "bt bt-lin bt-xs" }, "Ver registro"); bt.addEventListener("click", abrirAnterior(x, alvo, bt));
    return h("li", { class: "lt-item finalizado" }, h("div", { class: "card" }, h("div", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, `${x.servicoNome} · ${dataBR(x.data)}`), h("span", { class: "meta" }, autor ? `Compartilhado por ${autor} · somente leitura` : x.adendos ? `${x.adendos} adendo(s)` : "Seu registro")), bt), alvo)); };
  const med = (ctx?.medidas || []).slice(-3).reverse();
  paineis.historico.append(h("p", { class: "rot" }, "Você vê apenas os seus registros com este paciente e os que colegas compartilharam formalmente com você. Cada abertura fica na auditoria."),
    anteriores.length || ctx?.compartilhados?.length ? h("ul", { class: "linha-tempo" }, anteriores.map(x => linhaHist(x)), (ctx?.compartilhados || []).map(x => linhaHist(x, x.autor)))
      : vazio("hist", "Primeiro atendimento registrado", "Não há registros anteriores autorizados para este paciente."),
    a.modelo === "nutricao" && med.length ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela" }, h("thead", {}, h("tr", {}, ["Data", "Peso", "% gordura", "Massa magra", "Cintura"].map(t => h("th", {}, t)))),
      h("tbody", {}, med.map(m => h("tr", {}, h("td", { class: "num" }, dataBR(m.data)), [m.peso, m.gordura, m.massa_magra, m.cintura].map(v => h("td", { class: "num" }, numBR(v)))))))) : null);
  // 3 a 6. campos do modelo, cada seção na sua etapa
  for (const sec of M.secoes) {
    const fs = h("fieldset", {}, h("legend", {}, h("h4", {}, sec.titulo)));
    const numericos = sec.campos.every(c => c.tipo === "numero");
    const grade = numericos ? h("div", { class: "g3" }) : fs;
    for (const c of sec.campos) {
      const v = a.dados[c.id] ?? "";
      const inp = c.tipo === "area" ? h("textarea", { name: c.id, rows: 4, maxlength: 8000 }) :
        c.tipo === "numero" ? h("input", { name: c.id, type: "text", inputmode: "decimal", autocomplete: "off", pattern: "[0-9]+([,.][0-9]+)?", placeholder: `${c.min} a ${c.max}` }) :
        c.tipo === "data" ? h("input", { name: c.id, type: "date", min: a.data }) : h("input", { name: c.id, maxlength: 300 });
      inp.value = c.tipo === "numero" && v !== "" ? String(v).replace(".", ",") : v;
      grade.append(campo(c.rotulo, inp, c.dica));
    }
    if (numericos) { fs.append(grade); fs.append(h("p", { class: "salvo", dados: { imc: "1" } })); }
    paineis[sec.etapa || "registro"].append(fs);
  }
  // 7. orientações ao paciente
  const resumo = h("textarea", { name: "__resumo", rows: 6, maxlength: 4000, placeholder: M.confidencial ? "Ex.: dia e horário do próximo encontro." : "Ex.: orientações alimentares, metas da semana, próximos passos." });
  resumo.value = a.resumoPaciente || "";
  const libera = h("input", { type: "checkbox", checked: a.liberado });
  paineis.orientacoes.append(h("p", { class: "rot" }, "Só este texto (e os documentos que você marcar como visíveis) aparece para o paciente, e apenas se você liberar."),
    campo("Texto para o paciente", resumo), h("label", { class: "check" }, libera, h("span", {}, "Liberar estas orientações ao paciente quando finalizar")));
  // 8. anexos
  paineis.anexos.append(docsAtendimento(a, true));
  // 9. finalização
  const resumoFinal = h("ul", { class: "lista checagem" });
  const status = h("p", { class: "salvo", role: "status" }, ic("ok"), "Rascunho salvo");
  paineis.finalizacao.append(h("p", { class: "rot" }, "Confira as etapas. Depois de finalizado, o registro fica bloqueado: correções entram como adendo, com data e autor."), resumoFinal);
  for (const E of ETAPAS) form.append(paineis[E.id]);

  const imcEl = form.querySelector("[data-imc]");
  const numDe = el => Number(String(el?.value || "").replace(",", "."));
  const calcImc = () => { if (!imcEl) return; const p = numDe(form.elements.peso), al = numDe(form.elements.altura); imcEl.textContent = p && al ? `IMC calculado: ${imc(p, al)} kg/m²` : ""; };
  const coletar = () => {
    const dados = {};
    for (const sec of M.secoes) for (const c of sec.campos) { const v = form.elements[c.id].value.trim(); if (v !== "") dados[c.id] = v; } // números vão como texto: o servidor aceita vírgula e recusa valor inválido com mensagem
    return { dados, resumoPaciente: resumo.value, liberar: libera.checked };
  };
  const preenchida = id => {
    if (id === "identificacao") return true;
    if (id === "historico") return true;
    if (id === "orientacoes") return Boolean(resumo.value.trim());
    if (id === "anexos") return a.documentos.length > 0;
    if (id === "finalizacao") return false;
    return M.secoes.filter(s => (s.etapa || "registro") === id).some(s => s.campos.some(c => form.elements[c.id].value.trim() !== ""));
  };
  // navegação entre etapas
  ETAPA_EDITOR[a.id] ??= 2;
  let atualE = ETAPA_EDITOR[a.id];
  const passos = h("ol", { class: "stepper", "aria-label": "Etapas do atendimento" }, ETAPAS.map((E, i) => h("li", {}, h("button", { type: "button", onclick: () => mostrar(i) }, h("span", { class: "n" }, ic(E.icone)), h("span", { class: "t" }, E.titulo)))));
  const btAnt = h("button", { type: "button", class: "bt bt-lin", onclick: () => mostrar(atualE - 1) }, ic("seta"), "Anterior");
  const btProx = h("button", { type: "button", class: "bt bt-pri", onclick: () => mostrar(atualE + 1) }, "Próxima etapa", ic("setad"));
  const btFin = h("button", { type: "button", class: "bt bt-pri", onclick: (ev) => finalizar(ev) }, ic("cadeado"), "Finalizar registro");
  const rodape = h("div", { class: "etapa-pe" }, btAnt, h("span", { class: "etapa-cont" }), btProx, btFin);
  function mostrar(i) {
    atualE = ETAPA_EDITOR[a.id] = Math.max(0, Math.min(ETAPAS.length - 1, i));
    ETAPAS.forEach((E, k) => { paineis[E.id].hidden = k !== atualE; });
    passos.querySelectorAll("button").forEach((b, k) => { b.setAttribute("aria-current", k === atualE ? "step" : "false"); b.classList.toggle("feito", k !== atualE && preenchida(ETAPAS[k].id)); });
    btAnt.disabled = atualE === 0; btProx.hidden = atualE === ETAPAS.length - 1; btFin.hidden = atualE !== ETAPAS.length - 1;
    rodape.querySelector(".etapa-cont").textContent = `${atualE + 1} / ${ETAPAS.length}`;
    if (ETAPAS[atualE].id === "finalizacao") resumoFinal.replaceChildren(...ETAPAS.slice(0, -1).map(E => { const ok = preenchida(E.id);
      return h("li", { class: "item" }, ic(ok ? "ok" : "info"), h("div", { class: "corpo" }, h("b", {}, E.titulo), h("span", { class: "meta" }, ok ? "Preenchida" : E.id === "anexos" ? "Sem anexos (opcional)" : E.id === "orientacoes" ? "Sem orientações ao paciente (opcional)" : "Não preenchida")),
        h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => mostrar(ETAPAS.indexOf(E)) }, "Revisar")); }));
    passos.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }
  let timer, salvando = null;
  async function salvar(silencioso = true) {
    clearTimeout(timer);
    if (salvando) await salvando;
    salvando = (async () => {
      status.replaceChildren(h("span", { class: "giro giro-p" }), "Salvando…");
      try { await api(`/prof/atendimentos/${a.id}`, { metodo: "PUT", dados: coletar() }); sujo = false; status.replaceChildren(ic("ok"), `Rascunho salvo às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`); if (!silencioso) toast("Rascunho salvo."); return true; }
      catch (e) { if (e.status === 401) { location.replace("/clinica/profissional/login/?sessao=1"); return false; } status.replaceChildren(ic("alerta"), e.message); if (!silencioso) toast(e.message, true); return false; }
      finally { salvando = null; }
    })();
    return salvando;
  }
  form.addEventListener("input", () => { sujo = true; status.replaceChildren(ic("editar"), "Alterações não salvas"); clearTimeout(timer); timer = setTimeout(() => salvar(), 4000); calcImc(); });
  libera.addEventListener("change", () => { sujo = true; salvar(); });
  form.addEventListener("submit", e => e.preventDefault());
  calcImc();
  salvarEditorAtual = () => sujo ? salvar() : Promise.resolve(true);
  const finalizar = P(async ev => {
    if (!await salvar()) return;
    if (!M.secoes.some(s => s.campos.some(c => form.elements[c.id].value.trim() !== ""))) { mostrar(2); return toast("Preencha o registro do atendimento antes de finalizar.", true); }
    if (!await confirmar("Finalizar atendimento?", "Depois de finalizado, o registro não pode mais ser alterado nem apagado. Correções serão feitas por adendo, que fica registrado com data e autor.", "Finalizar registro")) return;
    await enviando(ev.target.closest("button"), () => api(`/prof/atendimentos/${a.id}/finalizar`, { metodo: "POST", dados: {} }));
    sujo = false; toast("Atendimento finalizado."); shell.ir();
  });
  el.replaceChildren(...[voltar, titulo, conf].filter(Boolean), passos, h("div", { class: "editor" }, h("div", {}, form, rodape),
    h("div", { class: "lateral" },
      M.confidencial || a.modelo !== "nutricao" ? null : cardResumoIA({ atendimentoId: a.id, campos: M.secoes.flatMap(x => x.campos), form, resumo, aoAplicar: () => mostrar(2) }),
      card("Rascunho", "clipboard", h("div", {},
        h("ul", { class: "lista mb" }, h("li", { class: "item" }, avPaciente(pac || { nome: a.paciente }), h("div", { class: "corpo" }, h("b", {}, a.paciente), h("span", { class: "meta" }, `${dataBR(a.data)} · ${a.servicoNome}`)))),
        status, h("p", { class: "rot" }, "Salvamento automático a cada alteração."),
        h("div", { class: "grade" }, h("button", { class: "bt bt-lin", type: "button", onclick: () => salvar(false) }, "Salvar agora"),
          h("button", { class: "bt bt-sec", type: "button", onclick: () => mostrar(ETAPAS.length - 1) }, ic("cadeado"), "Revisar e finalizar")))))));
  mostrar(atualE);
}
const ETAPA_EDITOR = {};

function docsAtendimento(a, embutido = false) {
  const conteudo = h("div", {}, a.documentos.length ? listaDocs(a.documentos, true) : h("p", { class: "rot" }, embutido ? "Nenhum anexo ainda. Exames, avaliações e materiais entregues ao paciente ficam ligados a este atendimento." : "Nenhum documento neste atendimento."),
    pode("documentos.enviar") && a.meu ? h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: P(async () => { if (embutido && salvarEditorAtual) await salvarEditorAtual(); enviarDocumento({ pacienteId: a.paciente_id, atendimento: a.id }); }) }, ic("subir"), "Anexar documento") : null);
  return embutido ? conteudo : card("Documentos", "docs", conteudo);
}

function compartilhamento(a) {
  const ativos = a.compartilhamentos.filter(s => !s.revogado);
  return card("Compartilhamento", "partilha", h("div", {},
    ativos.length ? h("ul", { class: "lista mb" }, ativos.map(s => h("li", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, s.para), h("span", { class: "meta" }, `Desde ${dataBR(s.em)}`)),
      h("button", { class: "bt bt-perigo bt-xs", onclick: P(async () => { if (!await confirmar("Revogar acesso?", `${s.para} deixará de ver este atendimento.`, "Revogar", true)) return; await api(`/prof/atendimentos/${a.id}/revogar`, { metodo: "POST", dados: { compartilhamento: s.id } }); toast("Acesso revogado."); shell.ir(); }) }, "Revogar"))))
      : h("p", { class: "rot" }, "Não compartilhado. Só você vê este registro."),
    a.status !== "finalizado" ? h("p", { class: "rot" }, "Finalize para poder compartilhar.")
      : pode("compartilhar.registros") ? h("button", { class: "bt bt-lin bt-sm", onclick: P(() => compartilhar(a)) }, ic("partilha"), "Compartilhar com colega") : null));
}
async function compartilhar(a) {
  const { colegas } = await api("/prof/colegas");
  if (!colegas.length) return toast("Nenhum outro profissional com acesso ativo.", true);
  const aviso = h("div");
  const f = h("form", {}, aviso,
    campo("Compartilhar com", h("select", { name: "para", required: true }, colegas.map(c => h("option", { value: c.id }, `${c.nome} · ${c.especialidade}`)))),
    campo("Justificativa assistencial", h("textarea", { name: "justificativa", rows: 3, required: true, minlength: 10, maxlength: 600, placeholder: "Por que o colega precisa deste registro para o cuidado do paciente?" })),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "autorizado", required: true }), h("span", {}, "O paciente autorizou o compartilhamento deste atendimento.")),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Compartilhar")));
  const m = modal("Compartilhar atendimento", "O colega terá acesso apenas de leitura a este atendimento. Você pode revogar quando quiser.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); const d = valores(f);
    try { await enviando(f.querySelector("[type=submit]"), () => api(`/prof/atendimentos/${a.id}/compartilhar`, { metodo: "POST", dados: { para: d.para, justificativa: d.justificativa, autorizado: true } })); m.fechar(); toast("Compartilhado."); shell.ir(); }
    catch (err) { msg(aviso, err.message); }
  });
}

// ================================================================== PRONTUÁRIOS
async function prontuarios(el) {
  const { pacientes: lista } = await api("/prof/pacientes");
  const q = h("input", { type: "search", placeholder: "Buscar paciente pelo nome", "aria-label": "Buscar" }), ul = h("div", { class: "grade g-3" });
  const pinta = () => { const t = q.value.toLowerCase(); const f = lista.filter(p => p.nome.toLowerCase().includes(t));
    ul.replaceChildren(...(f.length ? f.map(p => h("a", { class: "card link", href: "#pacientes/" + p.id },
      h("div", { class: "item" }, avPaciente(p), h("div", { class: "corpo" }, h("b", {}, p.nome), h("span", { class: "meta" }, `${p.total} registro(s) · último ${dataBR(p.ultimo)}`)), p.alergias ? h("span", { class: "etq etq-alerta" }, "Alergias") : null)))
      : [vazio("clipboard", "Nenhum prontuário", "O prontuário é criado no primeiro atendimento registrado.")])); };
  q.addEventListener("input", pinta); pinta();
  el.replaceChildren(
    cabecalho("Prontuários", "Acesse a ficha clínica de cada paciente que você atendeu."),
    h("div", { class: "grade g-3 mb" },
      h("div", { class: "card" }, h("b", {}, "Registros imutáveis"), h("p", { class: "rot" }, "Atendimentos finalizados não podem ser editados. Correções entram como adendo, com data e autor.")),
      h("div", { class: "card" }, h("b", {}, "Isolamento"), h("p", { class: "rot" }, "Cada profissional vê só os próprios registros. Compartilhar exige justificativa e autorização do paciente.")),
      h("div", { class: "card" }, h("b", {}, "Rastreabilidade"), h("p", { class: "rot" }, "Toda abertura de ficha e registro é anotada na trilha de auditoria da clínica e aparece para o paciente."))),
    h("label", { class: "busca mb" }, ic("lupa"), q), ul);
  el.querySelector(".busca").style.display = "block";
}

// ================================================================== DOCUMENTOS
function listaDocs(docs, compacto = false) {
  return h("ul", { class: "lista" }, docs.map(d => h("li", { class: "item" + (compacto ? "" : " branco") }, ic("doc"),
    h("div", { class: "corpo" }, h("b", {}, d.titulo), h("span", { class: "meta" }, h("span", { class: "etq etq-bege sem-ponto" }, CATEGORIAS_DOC[d.categoria] || "Documentos"), d.paciente ? h("span", {}, d.paciente) : null, h("span", {}, `${(d.tipo || "").toUpperCase()} · ${tamanho(d.tamanho)}`), h("span", {}, dataBR(d.data)))),
    h("div", { class: "dir" },
      h("span", { class: "etq " + (d.visibilidade === "paciente" ? "etq-verde" : "etq-cinza") }, d.visibilidade === "paciente" ? "Visível ao paciente" : "Só profissional"),
      h("button", { class: "bt bt-lin bt-xs", onclick: () => abrirDocumento(d.id) }, ic("olho"), "Abrir"),
      compacto ? null : [
        h("select", { class: "ctl ctl-xs", "aria-label": "Categoria de " + d.titulo, onchange: P(async e => { await api(`/prof/documentos/${d.id}/categoria`, { metodo: "POST", dados: { categoria: e.target.value } }); toast("Categoria atualizada."); d.categoria = e.target.value; }) },
          Object.entries(CATEGORIAS_DOC).map(([k, r]) => h("option", { value: k, selected: d.categoria === k }, r))),
        h("button", { class: "bt bt-ghost bt-xs", onclick: P(async () => { const v = d.visibilidade === "paciente" ? "privado" : "paciente"; await api(`/prof/documentos/${d.id}/visibilidade`, { metodo: "POST", dados: { visibilidade: v } }); toast(v === "paciente" ? "Documento liberado ao paciente." : "Documento ocultado do paciente."); shell.ir(); }) },
          d.visibilidade === "paciente" ? "Ocultar" : "Liberar"),
        h("button", { class: "bt bt-perigo bt-xs", onclick: P(async () => { if (!await confirmar("Remover documento?", `"${d.titulo}" deixará de estar disponível.`, "Remover", true)) return; await api(`/prof/documentos/${d.id}/remover`, { metodo: "POST", dados: {} }); toast("Documento removido."); shell.ir(); }) }, "Remover")]))));
}
let FD = { cat: "", q: "" };
async function documentos(el) {
  const { documentos: docs } = await api("/prof/documentos");
  const area = h("div");
  const pinta = () => {
    const t = FD.q.trim().toLowerCase();
    const f = docs.filter(d => (!FD.cat || d.categoria === FD.cat) && (!t || d.titulo.toLowerCase().includes(t) || String(d.paciente || "").toLowerCase().includes(t)));
    area.replaceChildren(f.length ? listaDocs(f) : vazio("docs", docs.length ? "Nada com esses filtros" : "Nenhum documento enviado", docs.length ? "Troque a categoria ou a busca." : "PDF, JPG, PNG ou WEBP de até 8 MB."));
  };
  const busca = h("input", { type: "search", placeholder: "Buscar por título ou paciente", valor: FD.q, "aria-label": "Buscar documento" });
  busca.addEventListener("input", () => { FD.q = busca.value; pinta(); });
  const cats = h("div", { class: "chips", role: "group", "aria-label": "Categorias" }, [["", "Todas"], ...Object.entries(CATEGORIAS_DOC)].map(([k, r]) =>
    h("button", { type: "button", class: "chip", "aria-pressed": String(FD.cat === k), onclick: e => { FD.cat = k; cats.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); pinta(); } },
      r, h("small", {}, String(k ? docs.filter(d => d.categoria === k).length : docs.length)))));
  el.replaceChildren(
    cabecalho("Documentos", "Exames, avaliações e orientações que você enviou. Links de abertura valem 1 minuto e cada acesso é registrado.",
      pode("documentos.enviar") ? h("button", { class: "bt bt-pri", onclick: P(() => enviarDocumento()) }, ic("subir"), "Enviar documento") : null),
    h("section", { class: "card" }, cats, h("div", { class: "filtros" }, h("label", { class: "busca" }, ic("lupa"), busca)), area));
  pinta();
}
async function enviarDocumento({ pacienteId, atendimento } = {}) {
  const { pacientes: meus } = await api("/prof/pacientes");
  if (!meus.length) return toast("Registre um atendimento antes de enviar documentos.", true);
  const aviso = h("div");
  const arq = h("input", { type: "file", name: "arquivo", required: true, accept: ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" });
  const f = h("form", {}, aviso,
    campo("Paciente", h("select", { name: "paciente", required: true, disabled: Boolean(pacienteId) }, meus.map(p => h("option", { value: p.id, selected: p.id === pacienteId }, p.nome)))),
    campo("Título", h("input", { name: "titulo", required: true, maxlength: 120, placeholder: "Ex.: Plano alimentar, Resultado de bioimpedância" })),
    campo("Categoria", h("select", { name: "categoria" }, Object.entries(CATEGORIAS_DOC).map(([k, r]) => h("option", { value: k, selected: k === (atendimento ? "avaliacoes" : "documentos") }, r)))),
    campo("Arquivo", arq, "PDF, JPG, PNG ou WEBP, até 8 MB."),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "visivel" }), h("span", {}, "Disponibilizar na área do paciente")),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("subir"), "Enviar")));
  const m = modal("Enviar documento", atendimento ? "O documento fica ligado a este atendimento." : "O documento fica guardado na ficha do paciente.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); msg(aviso, "");
    const file = arq.files[0], d = valores(f), pac = pacienteId || d.paciente;
    if (!file) return msg(aviso, "Escolha o arquivo.");
    if (!TIPOS_DOC[file.type]) return msg(aviso, "Tipo não permitido. Envie PDF, JPG, PNG ou WEBP.");
    if (file.size > 8 * 1048576) return msg(aviso, "Arquivo acima de 8 MB.");
    const headers = { "content-type": file.type, "x-paciente": pac, "x-titulo": encodeURIComponent(d.titulo), "x-visibilidade": d.visivel ? "paciente" : "privado", "x-categoria": d.categoria || "documentos" };
    if (atendimento) headers["x-atendimento"] = atendimento;
    try { await enviando(f.querySelector("[type=submit]"), () => api("/prof/documentos", { metodo: "POST", corpo: file, headers })); m.fechar(); toast("Documento enviado."); shell.ir(); }
    catch (err) { if (err.status === 401) return location.replace("/clinica/profissional/login/?sessao=1"); msg(aviso, err.message); }
  });
}

// ================================================================== PERFIL
async function perfil(el) {
  const { perfil: p, permissoesDescricao } = await api("/prof/perfil");
  el.replaceChildren(
    cabecalho("Meu perfil", "Dados profissionais exibidos para pacientes e equipe. Para alterar, fale com a administração da clínica."),
    h("div", { class: "grade g-12" },
      h("section", { class: "card" }, h("div", { class: "ficha-cab" }, p.foto ? h("img", { src: foto(p.foto), alt: "", class: "foto-perfil" }) : h("span", { class: "av" }, iniciais(p.nome)),
        h("div", {}, h("h2", {}, p.nome), h("div", { class: "meta" }, h("span", {}, p.especialidade), p.registro ? h("span", {}, p.registro) : null))),
        h("dl", { class: "reg-campos" },
          h("div", {}, h("dt", {}, "E-mail de acesso"), h("dd", {}, p.email || EU.email || "–")),
          h("div", {}, h("dt", {}, "Atendimentos que realiza"), h("dd", {}, p.servicos.map(servNome).join(", "))),
          p.areas.length ? h("div", {}, h("dt", {}, "Áreas de atuação"), h("dd", {}, p.areas.join(", "))) : null),
        h("div", { class: "acoes" }, h("button", { class: "bt bt-sec", onclick: trocarSenha }, ic("chave"), "Trocar senha"))),
      card("Minhas permissões", "escudo", h("div", {},
        h("ul", { class: "lista" }, Object.entries(permissoesDescricao).map(([k, txt]) => h("li", { class: "item" }, ic(p.permissoes.includes(k) ? "ok" : "x"), h("div", { class: "corpo" }, h("b", {}, txt)),
          h("span", { class: "etq " + (p.permissoes.includes(k) ? "etq-verde" : "etq-cinza") }, p.permissoes.includes(k) ? "Ativa" : "Desativada")))),
        h("p", { class: "rot" }, "Permissões são definidas pela administração. Você sempre vê apenas os seus próprios pacientes e registros."))),
      await cardAssinatura(),
      await cardGoogleProf(),
      await cartaoAgendaGoogle()));
  const img = el.querySelector(".foto-perfil"); if (img) Object.assign(img.style, { width: "72px", height: "72px", borderRadius: "50%", objectFit: "cover", objectPosition: "50% 15%" });
  el.querySelector(".reg-campos").style.marginTop = "18px";
  el.querySelector("section .acoes").style.marginTop = "18px";
  el.querySelectorAll("p.rot").forEach(x => { x.style.marginTop = "14px"; });
}
