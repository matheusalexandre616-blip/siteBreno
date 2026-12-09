// CORPUS CONNECT · Portal do paciente (simples, acolhedor e intuitivo)
import { CATEGORIAS_DOC } from "/clinica/portal/modelos.js";
import { telaPlano, telaDiario } from "/clinica/portal/paciente-nutri.js";
import { cardPrefsPaciente } from "/clinica/portal/integracoes-ui.js";
import { telaLembretes, registrarLembretes } from "/clinica/portal/lembretes-ui.js";
import { API, api, h, ic, foto, iniciais, primeiro, dataBR, dataHoraBR, dataExtenso, mesCurto, telBR, hoje, somaDias, tamanho, numBR, etqStatus, toast, msg, enviando, modal, confirmar,
  campo, senhaInput, valores, soDigitos, mascaraTel, mascaraCpf, cpfValido, vazio, grafico, exigirSessao, montarShell, cabecalho, card, abrirDocumento, protegido, trocarSenha } from "/clinica/portal/nucleo.js";

const ZAP = "https://wa.me/5531971694311?text=" + encodeURIComponent("Olá! Sou paciente da Clínica Corpus e preciso de ajuda.");
const ACOES = { prontuario_visualizado: "abriu a sua ficha", registro_clinico_visualizado: "consultou um registro de atendimento", atendimento_criado: "registrou um atendimento",
  atendimento_finalizado: "finalizou um atendimento", adendo_registrado: "registrou um adendo", documento_enviado: "enviou um documento", liberado_ao_paciente: "liberou informações para você",
  admin_cadastro_visualizado: "consultou o seu cadastro", paciente_aprovar: "aprovou o seu cadastro", paciente_suspender: "suspendeu a sua conta", paciente_reativar: "reativou a sua conta",
  consulta_criada: "marcou uma consulta", prontuario_acesso_negado: "tentou abrir a sua ficha (acesso bloqueado)", registro_compartilhado: "compartilhou um atendimento com outro profissional",
  paciente_cadastrado: "fez o seu cadastro na clínica", convite_paciente_gerado: "gerou o seu convite de acesso", redefinicao_gerada_admin: "gerou um link de nova senha",
  ferramentas_visualizadas: "consultou as suas avaliações e planos", ferramenta_registrada: "registrou uma avaliação ou plano", ferramenta_atualizada: "atualizou uma avaliação ou plano",
  ferramenta_removida: "removeu um registro de avaliação ou plano", diario_comentado: "comentou o seu diário alimentar", liberacao_desfeita: "ocultou um material da sua área" };

const ITENS = [
  { titulo: "Minha área" },
  { id: "inicio", rotulo: "Início", icone: "casa" },
  { id: "consultas", rotulo: "Minhas consultas", curto: "Consultas", icone: "cal" },
  { id: "plano", rotulo: "Meu plano", curto: "Plano", icone: "clipboard" },
  { id: "diario", rotulo: "Diário alimentar", curto: "Diário", icone: "editar" },
  { id: "lembretes", rotulo: "Lembretes de refeição e água", curto: "Lembretes", icone: "sino" },
  { id: "historico", rotulo: "Meu histórico", curto: "Histórico", icone: "hist" },
  { id: "documentos", rotulo: "Meus documentos", curto: "Documentos", icone: "docs" },
  { id: "profissionais", rotulo: "Meus profissionais", icone: "equipe" },
  { titulo: "Conta" },
  { id: "perfil", rotulo: "Meu perfil", curto: "Perfil", icone: "user" },
  { id: "notificacoes", rotulo: "Notificações", icone: "sino" },
  { id: "privacidade", rotulo: "Privacidade e segurança", icone: "escudo" }
];

let EU, PAINEL, shell;
const P = fn => protegido("paciente", fn);

(async () => {
  EU = await exigirSessao("patient", "paciente"); if (!EU) return;
  registrarLembretes();
  shell = montarShell({ ambiente: "pac", portal: "paciente", eu: EU, itens: ITENS, celular: ["inicio", "consultas", "plano", "diario"], tag: "Área do Paciente", aoNavegar: abrir });
})();

async function abrir(id, el) {
  const telas = { inicio, consultas, historico, documentos, profissionais, perfil, notificacoes, privacidade, plano: e => telaPlano(e, EU), diario: telaDiario, lembretes: telaLembretes };
  await telas[id](el);
}

// ------------------------------------------------------------------ início
const ATIVAS = ["agendada", "aguardando_confirmacao", "confirmada", "reagendamento_solicitado"];
const fotoEu = p => p.foto ? h("img", { class: "hero-foto", src: `${API}/paciente/foto?v=${encodeURIComponent(p.foto)}`, alt: "" }) : h("span", { class: "hero-foto av av-bege" }, iniciais(p.nome));
async function inicio(el) {
  const [painel, hist, cons, notif] = await Promise.all([api("/paciente/painel"), api("/paciente/historico"), api("/paciente/consultas"), api("/notificacoes").catch(() => ({ notificacoes: [] }))]);
  PAINEL = painel;
  const d = PAINEL, p = d.perfil, prox = d.proxima;
  const hr = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" })) % 24, saud = hr < 12 ? "Bom dia" : hr < 18 ? "Boa tarde" : "Boa noite";
  // próxima consulta em destaque
  const destaque = prox ? h("section", { class: "card prox-consulta" },
      h("div", { class: "pc-topo" }, h("span", { class: "rot" }, "Sua próxima consulta"), etqStatus(prox.status)),
      h("div", { class: "pc-corpo" },
        h("div", { class: "pc-data" }, h("small", {}, mesCurto(prox.data)), h("b", {}, prox.data.slice(8)), h("span", {}, prox.hora)),
        h("div", { class: "pc-prof" }, prox.foto ? h("img", { src: foto(prox.foto), alt: "" }) : null,
          h("div", {}, h("b", {}, prox.profissional), h("span", {}, prox.especialidade), h("span", { class: "meta" }, `${prox.servico} · ${dataExtenso(prox.data)}`)))),
      h("div", { class: "acoes" }, h("button", { class: "bt bt-pri", onclick: () => verConsulta(prox) }, ic("olho"), "Visualizar consulta"),
        h("a", { class: "bt bt-lin", href: ZAP, target: "_blank", rel: "noopener" }, ic("zap"), "Falar com a clínica")))
    : h("section", { class: "card prox-consulta vazia" }, h("span", { class: "rot" }, "Sua próxima consulta"),
      vazio("cal", "Nenhuma consulta marcada", "Escolha o profissional, o dia e o horário em poucos toques.", h("button", { class: "bt bt-pri", onclick: () => agendar() }, ic("mais"), "Agendar consulta")));
  // atalhos
  const atalho = (icone, rot, sub, acao) => h(typeof acao === "string" ? "a" : "button", { class: "atalho", href: typeof acao === "string" ? acao : null, onclick: typeof acao === "function" ? acao : null, type: typeof acao === "function" ? "button" : null },
    h("span", { class: "ic" }, ic(icone)), h("b", {}, rot), h("small", {}, sub));
  const atalhos = h("div", { class: "atalhos mb" },
    atalho("calok", d.ultimo ? "Agendar retorno" : "Agendar consulta", "Escolha dia e horário", () => agendar()),
    atalho("docs", "Meus documentos", d.documentos ? `${d.documentos} disponível(is)` : "Exames e orientações", "#documentos"),
    atalho("hist", "Meu histórico", hist.historico.length ? `${hist.historico.length} atendimento(s)` : "Seus atendimentos", "#historico"),
    atalho("equipe", "Meus profissionais", "Quem cuida de você", "#profissionais"));
  // linha do tempo: consultas e atendimentos, do mais recente ao mais antigo
  const eventos = [
    ...cons.consultas.filter(c => c.status !== "realizada").map(c => ({ data: c.data, hora: c.hora, tipo: ATIVAS.includes(c.status) && c.data >= hoje() ? "futuro" : c.status === "cancelada" ? "cancelado" : "consulta",
      titulo: c.servico, sub: c.profissional, etq: etqStatus(c.status), acao: () => verConsulta(c) })),
    ...hist.historico.map(x => ({ data: x.data, hora: x.hora || "", tipo: "realizado", titulo: x.servico, sub: x.profissional, etq: h("span", { class: "etq etq-cinza" }, "Realizado"), href: "#historico" }))
  ].sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora)).slice(0, 6);
  const linhaTempo = eventos.length ? h("ol", { class: "tl" }, eventos.map(e => h("li", { class: "tl-" + e.tipo },
    h(e.href ? "a" : "button", { class: "tl-item", href: e.href || null, type: e.href ? null : "button", onclick: e.acao || null },
      h("span", { class: "tl-data" }, dataBR(e.data).slice(0, 5)), h("span", { class: "tl-tx" }, h("b", {}, e.titulo), h("small", {}, [e.sub, e.hora].filter(Boolean).join(" · "))), e.etq))))
    : vazio("hist", "Sua jornada começa aqui", "Consultas e atendimentos aparecem nesta linha do tempo.");
  const orient = hist.historico.filter(x => x.orientacoes).slice(0, 2);
  const avisos = notif.notificacoes.slice(0, 3);
  el.replaceChildren(
    h("section", { class: "hero-pac" },
      h("div", { class: "hero-l" }, fotoEu(p),
        h("div", {}, h("p", { class: "tag" }, "Área do Paciente"), h("h2", {}, `${saud}, ${primeiro(p.nome)}`),
          h("p", {}, prox ? `Sua próxima consulta é ${prox.data === hoje() ? "hoje" : "em " + dataBR(prox.data)} às ${prox.hora}.` : "Bem-vindo à sua área exclusiva da Clínica Corpus."),
          p.menor && p.responsavel ? h("p", {}, `Conta acompanhada por ${p.responsavel.nome} (${p.responsavel.parentesco}).`) : null)),
      p.foto ? null : h("a", { class: "bt bt-vidro bt-sm", href: "#perfil" }, ic("user"), "Adicionar foto")),
    h("div", { class: "grade g-21 mb alinha-topo" }, destaque,
      card("Avisos", "sino", avisos.length ? h("ul", { class: "lista" }, avisos.map(n => h("li", {}, h("a", { class: "item" + (n.lida ? "" : " branco"), href: n.secao ? "#" + n.secao : "#notificacoes" },
        h("div", { class: "corpo" }, h("b", {}, n.titulo), n.texto ? h("span", { class: "meta" }, n.texto) : null), n.lida ? null : h("span", { class: "etq" }, "Nova")))))
        : vazio("sino", "Nenhum aviso", "Confirmações, documentos e novidades aparecem aqui."), h("a", { href: "#notificacoes", class: "bt bt-ghost bt-sm" }, "Ver todos"))),
    atalhos,
    h("div", { class: "grade g-21 alinha-topo" + (hist.medidas.length > 1 ? " mb" : "") },
      card("Minha linha do tempo", "hist", linhaTempo, h("a", { href: "#consultas", class: "bt bt-ghost bt-sm" }, "Consultas")),
        card("Orientações recentes", "chat", orient.length ? h("ul", { class: "lista" }, orient.map(o => h("li", { class: "item" }, o.foto ? h("img", { class: "ft", src: foto(o.foto), alt: "" }) : null,
          h("div", { class: "corpo" }, h("b", {}, o.profissional), h("span", { class: "meta" }, `${dataBR(o.data)} · ${o.servico}`), h("p", { class: "pre" }, o.orientacoes)))))
          : vazio("chat", "Sem orientações ainda", "Quando o seu profissional liberar orientações de um atendimento, elas aparecem aqui."), h("a", { href: "#historico", class: "bt bt-ghost bt-sm" }, "Histórico"))),
    hist.medidas.length > 1 ? card("Minha evolução", "grafico", grafico(hist.medidas)) : null);
}

// detalhes de uma consulta (com ações quando ainda está ativa)
function verConsulta(c) {
  const ativa = ATIVAS.includes(c.status) && c.data >= hoje();
  const m = modal(c.servico, `${dataExtenso(c.data)}, às ${c.hora} · ${c.duracao} minutos`, h("div", {},
    h("div", { class: "item mb" }, c.foto ? h("img", { class: "ft", src: foto(c.foto), alt: "" }) : null, h("div", { class: "corpo" }, h("b", {}, c.profissional), h("span", { class: "meta" }, c.especialidade)), etqStatus(c.status)),
    h("dl", { class: "reg-campos" },
      h("div", {}, h("dt", {}, "Local"), h("dd", {}, "Clínica Corpus · Rua Doutor Chassim, 395, Centro, Sete Lagoas/MG")),
      h("div", {}, h("dt", {}, "Pagamento"), h("dd", {}, "Dinheiro, Pix, cartão de crédito ou débito. Plano de saúde tem 50% de desconto.")),
      c.notas ? h("div", {}, h("dt", {}, "Observações"), h("dd", {}, c.notas)) : null),
    ativa ? h("div", { class: "cx-bloco" }, h("h4", {}, "Adicionar à minha agenda"),
      h("p", { class: "cx-nota" }, "Escolha o aplicativo do seu celular. A consulta só entra na sua agenda se você confirmar lá."),
      h("div", { class: "cx-acoes mb" },
        c.google ? h("a", { class: "bt bt-lin bt-sm", href: c.google, target: "_blank", rel: "noopener" }, ic("cal"), "Google Agenda") : null,
        h("a", { class: "bt bt-lin bt-sm", href: `/clinica/api/portal/paciente/consultas/${encodeURIComponent(c.id)}/ics` }, ic("baixar"), "Apple, Outlook e outros (.ics)"))) : null,
    h("div", { class: "modal-acoes" },
      ativa && ["agendada", "aguardando_confirmacao"].includes(c.status) ? h("button", { class: "bt bt-ok", onclick: () => { m.fechar(); mudarConsulta(c, "confirmar"); } }, ic("ok"), "Confirmar presença") : null,
      ativa && c.status !== "reagendamento_solicitado" ? h("button", { class: "bt bt-lin", onclick: () => { m.fechar(); mudarConsulta(c, "reagendar"); } }, "Pedir reagendamento") : null,
      ativa ? h("button", { class: "bt bt-perigo", onclick: () => { m.fechar(); mudarConsulta(c, "cancelar"); } }, "Cancelar consulta") : null,
      h("a", { class: "bt bt-pri", href: ZAP, target: "_blank", rel: "noopener" }, ic("zap"), "WhatsApp da clínica"))));
}
const mudarConsulta = (c, acao) => P(async () => {
  const motivo = h("input", { maxlength: 200, placeholder: "Opcional" });
  const ok = await new Promise(res => {
    const tit = { cancelar: "Cancelar consulta?", reagendar: "Pedir reagendamento?", confirmar: "Confirmar presença?" }[acao];
    const rot = { cancelar: "Cancelar consulta", reagendar: "Pedir reagendamento", confirmar: "Confirmar presença" }[acao];
    const m = modal(tit, `${c.servico} com ${c.profissional}, ${dataBR(c.data)} às ${c.hora}.`,
      h("div", {}, acao === "confirmar" ? null : campo("Motivo", motivo), h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-lin", onclick: () => { m.fechar(); res(false); } }, "Voltar"),
        h("button", { class: "bt " + (acao === "cancelar" ? "bt-perigo" : "bt-pri"), onclick: () => { m.fechar(); res(true); } }, rot))));
  });
  if (!ok) return;
  await api(`/paciente/consultas/${c.id}/${acao}`, { metodo: "POST", dados: { motivo: motivo.value } });
  toast({ cancelar: "Consulta cancelada.", reagendar: "Pedido enviado. A clínica fala com você para combinar o novo horário.", confirmar: "Presença confirmada. Até lá!" }[acao]);
  shell.ir();
})();

// pré-consulta opcional (objetivo, medicamentos, exames e observações), só para o profissional da consulta
const EXAMES_PRE = [["sim", "Sim, vou levar"], ["nao", "Não tenho"], ["nao_sei", "Ainda não sei"]];
const preConsulta = c => P(async () => {
  const { preConsulta: atual } = await api(`/paciente/consultas/${c.id}/pre-consulta`);
  const v = atual || {};
  const obj = h("input", { maxlength: 300, value: v.objetivo || "", placeholder: "Ex.: entender meu metabolismo" });
  const med = h("textarea", { rows: 2, maxlength: 600, placeholder: "Nome e dose, se souber" }, v.medicamentos || "");
  const ex = h("select", {}, h("option", { value: "" }, "—"), EXAMES_PRE.map(([k, r]) => h("option", { value: k, selected: v.exames === k }, r)));
  const obs = h("textarea", { rows: 2, maxlength: 800 }, v.observacoes || "");
  const aceite = h("input", { type: "checkbox", checked: Boolean(atual) });
  const erro = h("div"), bt = h("button", { class: "bt bt-pri", type: "submit" }, "Enviar pré-consulta");
  const m = modal("Pré-consulta", `${c.servico} com ${c.profissional}, ${dataBR(c.data)} às ${c.hora}. Opcional, leva menos de 1 minuto.`, h("form", { onsubmit: async e => {
    e.preventDefault(); msg(erro, "");
    if (!aceite.checked) return msg(erro, "Marque a autorização para enviar.");
    await enviando(bt, async () => {
      try { await api(`/paciente/consultas/${c.id}/pre-consulta`, { metodo: "PUT", dados: { objetivo: obj.value, medicamentos: med.value, exames: ex.value, observacoes: obs.value } }); m.fechar(); toast("Pré-consulta enviada. Obrigado!"); }
      catch (er) { msg(erro, er.message); }
    });
  } }, campo("Seu principal objetivo", obj), campo("Medicamentos ou suplementos em uso", med), campo("Vai levar exames recentes?", ex), campo("Observações", obs),
    h("label", { class: "check" }, aceite, h("span", {}, "Autorizo o envio destas informações de saúde só para o profissional que vai me atender, para preparar a consulta.")),
    erro, h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => m.fechar() }, "Agora não"), bt)));
})();

// ------------------------------------------------------------------ consultas
async function consultas(el) {
  const { consultas: lista } = await api("/paciente/consultas");
  const futuras = lista.filter(c => c.data >= hoje() && ATIVAS.includes(c.status)).reverse();
  const passadas = lista.filter(c => !futuras.includes(c));
  const linha = (c, acoes) => h("li", { class: "item branco" },
    h("div", { class: "dia" }, h("small", {}, mesCurto(c.data)), h("b", {}, c.data.slice(8))),
    h("div", { class: "corpo" }, h("b", {}, `${c.servico} · ${c.hora}`), h("span", { class: "meta" }, h("span", {}, c.profissional), h("span", {}, c.especialidade), h("span", {}, `${c.duracao} min`))),
    h("div", { class: "dir" }, etqStatus(c.status), h("button", { class: "bt bt-lin bt-xs", onclick: () => verConsulta(c) }, ic("olho"), "Detalhes"), acoes ? [
      ["agendada", "aguardando_confirmacao"].includes(c.status) ? h("button", { class: "bt bt-ok bt-xs", onclick: () => mudarConsulta(c, "confirmar") }, "Confirmar") : null,
      c.status !== "reagendamento_solicitado" ? h("button", { class: "bt bt-lin bt-xs", onclick: () => mudarConsulta(c, "reagendar") }, "Reagendar") : null,
      h("button", { class: "bt bt-lin bt-xs", onclick: () => preConsulta(c) }, ic("clipboard"), "Pré-consulta"),
      h("button", { class: "bt bt-perigo bt-xs", onclick: () => mudarConsulta(c, "cancelar") }, "Cancelar")] : null));
  el.replaceChildren(
    cabecalho("Minhas consultas", "Acompanhe, agende e peça reagendamento.", h("button", { class: "bt bt-pri", onclick: () => agendar() }, ic("mais"), "Agendar consulta")),
    card("Próximas", "calok", futuras.length ? h("ul", { class: "lista" }, futuras.map(c => linha(c, true))) : vazio("cal", "Nenhuma consulta marcada", "Escolha o profissional e o melhor horário para você.", h("button", { class: "bt bt-sec bt-sm", onclick: () => agendar() }, "Agendar consulta"))),
    h("div", { class: "mb" }),
    card("Anteriores", "hist", passadas.length ? h("ul", { class: "lista" }, passadas.map(c => linha(c, false))) : vazio("hist", "Sem consultas anteriores")));
}

// agendamento em 3 passos: profissional e serviço → dia → horário
async function agendar() {
  if (!PAINEL) PAINEL = await api("/paciente/painel");
  const sel = { prof: null, serv: null, data: null, hora: null };
  const corpo = h("div");
  const m = modal("Agendar consulta", "Escolha o profissional, o dia e o horário.", corpo, { largo: true });
  const passo1 = () => corpo.replaceChildren(
    h("div", { class: "equipe-login" }, PAINEL.agendaveis.map(p => h("button", { type: "button", class: "eq-op", "aria-pressed": String(sel.prof?.slug === p.slug), onclick: () => { sel.prof = p; sel.serv = p.servicos.length === 1 ? p.servicos[0] : null; passo1(); } },
      h("img", { src: foto(p.foto), alt: "" }), h("b", {}, p.nome.split(" ")[0]), h("span", {}, p.especialidade)))),
    sel.prof ? h("div", {}, h("p", { class: "rot" }, "Serviço"), h("div", { class: "lista" }, sel.prof.servicos.map(s => h("label", { class: "item branco" }, h("input", { type: "radio", name: "serv", checked: sel.serv?.id === s.id, onchange: () => { sel.serv = s; passo1(); } }), h("div", { class: "corpo" }, h("b", {}, s.nome), h("span", { class: "meta" }, `${s.min} minutos`)))))) : null,
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", disabled: !(sel.prof && sel.serv), onclick: passo2 }, "Escolher dia", ic("setad"))));
  async function passo2() {
    const dias = []; for (let i = 1; dias.length < 24 && i < 60; i++) { const d = somaDias(hoje(), i); const w = new Date(d + "T12:00:00").getDay(); if (w > 0 && w < 6) dias.push(d); }
    const horas = h("div", { class: "lista" });
    corpo.replaceChildren(h("p", { class: "rot" }, `${sel.serv.nome} com ${sel.prof.nome}`),
      h("div", { class: "seg", role: "group", "aria-label": "Dias" }, ""),
      h("div", { class: "filtros" }, dias.map(d => h("button", { class: "bt bt-lin bt-sm" + (sel.data === d ? " bt-sec" : ""), onclick: async ev => {
        sel.data = d; corpo.querySelectorAll(".filtros .bt").forEach(b => b.classList.remove("bt-sec")); ev.currentTarget.classList.add("bt-sec");
        horas.replaceChildren(h("div", { class: "giro" }));
        try {
          const { horarios } = await api(`/paciente/horarios?profissional=${encodeURIComponent(sel.prof.slug)}&servico=${encodeURIComponent(sel.serv.id)}&data=${d}`);
          horas.replaceChildren(horarios.length ? h("div", { class: "filtros" }, horarios.map(hr => h("button", { class: "bt bt-lin bt-sm", onclick: () => { sel.hora = hr; passo3(); } }, hr))) : vazio("relogio", "Sem horários neste dia", "Escolha outro dia."));
        } catch (e) { horas.replaceChildren(h("p", { class: "msg msg-erro" }, e.message)); }
      } }, h("span", {}, new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }))))),
      h("p", { class: "rot" }, "Horários"), horas,
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-lin", onclick: passo1 }, ic("seta"), "Voltar")));
  }
  function passo3() {
    const aviso = h("div"), notas = h("textarea", { maxlength: 300, placeholder: "Opcional: algo que a clínica precise saber" });
    const bt = h("button", { class: "bt bt-pri", onclick: async () => {
      try { await enviando(bt, () => api("/paciente/consultas", { metodo: "POST", dados: { profissional: sel.prof.slug, servico: sel.serv.id, data: sel.data, hora: sel.hora, notas: notas.value } }));
        m.fechar(); toast("Consulta agendada! A clínica confirma pelo WhatsApp."); location.hash = "#consultas"; shell.ir(); }
      catch (e) { if (e.status === 401) location.replace("/clinica/paciente/login/?sessao=1"); msg(aviso, e.message); }
    } }, ic("ok"), "Confirmar agendamento");
    corpo.replaceChildren(aviso, h("div", { class: "item" }, h("img", { class: "ft", src: foto(sel.prof.foto), alt: "" }),
      h("div", { class: "corpo" }, h("b", {}, `${sel.serv.nome} com ${sel.prof.nome}`), h("span", { class: "meta" }, `${dataExtenso(sel.data)}, às ${sel.hora} · ${sel.serv.min} min`))),
      h("div", { class: "mb" }), campo("Observações", notas),
      h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Plano de saúde tem 50% de desconto. Pagamento na clínica: dinheiro, Pix, cartão de crédito ou débito.")),
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-lin", onclick: passo2 }, "Voltar"), bt));
  }
  passo1();
}

// ------------------------------------------------------------------ histórico
async function historico(el) {
  const { historico: lista, medidas } = await api("/paciente/historico");
  el.replaceChildren(cabecalho("Meu histórico", "Atendimentos realizados e as informações que os profissionais liberaram para você."),
    medidas.length > 1 ? h("div", { class: "mb" }, card("Minha evolução de peso", "grafico", grafico(medidas))) : null,
    lista.length ? h("div", { class: "linha-tempo" }, lista.map(a => h("div", { class: "lt-item" }, h("div", { class: "card" },
      h("div", { class: "ficha-cab" }, a.foto ? h("img", { src: foto(a.foto), alt: "", class: "ft" }) : null,
        h("div", {}, h("b", {}, `${a.servico}`), h("div", { class: "meta" }, h("span", {}, dataBR(a.data) + (a.hora ? " às " + a.hora : "")), h("span", {}, a.profissional), h("span", {}, a.especialidade)))),
      a.liberado ? [
        a.orientacoes ? h("div", { class: "adendo" }, h("small", {}, "Orientações"), h("div", { class: "pre" }, a.orientacoes)) : null,
        a.medidas ? h("div", { class: "alertas" }, [["Peso", a.medidas.peso, "kg"], ["% gordura", a.medidas.gordura, "%"], ["Massa magra", a.medidas.massa_magra, "kg"], ["Cintura", a.medidas.cintura, "cm"]].filter(x => x[1] != null).map(([r, v, u]) => h("div", {}, h("b", {}, r), `${numBR(v)} ${u}`))) : null
      ] : h("p", { class: "meta" }, "As informações deste atendimento ficam com o profissional. Se precisar de algo, fale com a clínica."),
      a.documentos.length ? h("div", { class: "filtros" }, a.documentos.map(d => h("button", { class: "bt bt-sec bt-sm", onclick: () => abrirDocumento(d.id) }, ic("doc"), d.titulo))) : null))))
      : card(null, null, vazio("hist", "Seu histórico começa na primeira consulta", "Depois de cada atendimento, as orientações liberadas pelo profissional aparecem aqui.")));
  el.querySelectorAll(".pre").forEach(x => x.style.whiteSpace = "pre-wrap");
  el.querySelectorAll(".lt-item img.ft").forEach(x => { x.style.width = "44px"; x.style.height = "44px"; x.style.borderRadius = "50%"; x.style.objectFit = "cover"; });
}

// ------------------------------------------------------------------ documentos
let CAT = "";
async function documentos(el) {
  const { documentos: docs } = await api("/paciente/documentos");
  const area = h("div");
  const pinta = () => {
    const f = docs.filter(d => !CAT || d.categoria === CAT);
    area.replaceChildren(f.length ? h("ul", { class: "lista" }, f.map(d => h("li", { class: "item branco" },
      h("div", { class: "dia" }, ic("doc")), h("div", { class: "corpo" }, h("b", {}, d.titulo), h("span", { class: "meta" }, h("span", { class: "etq etq-bege sem-ponto" }, CATEGORIAS_DOC[d.categoria] || "Documentos"),
        h("span", {}, dataBR(d.data)), h("span", {}, d.enviadoPor), h("span", {}, `${d.tipo.toUpperCase()} · ${tamanho(d.tamanho)}`))),
      h("div", { class: "dir" }, h("button", { class: "bt bt-pri bt-sm", onclick: () => abrirDocumento(d.id) }, ic(d.tipo === "pdf" ? "baixar" : "olho"), d.tipo === "pdf" ? "Baixar" : "Visualizar")))))
      : vazio("docs", docs.length ? "Nada nesta categoria" : "Nenhum documento ainda", docs.length ? "Escolha outra categoria." : "Quando um profissional liberar um plano alimentar, orientação ou exame, ele aparece aqui."));
  };
  const cats = h("div", { class: "chips", role: "group", "aria-label": "Categorias" }, [["", "Todos"], ...Object.entries(CATEGORIAS_DOC)].map(([k, r]) =>
    h("button", { type: "button", class: "chip", "aria-pressed": String(CAT === k), onclick: e => { CAT = k; cats.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); pinta(); } },
      r, h("small", {}, String(k ? docs.filter(d => d.categoria === k).length : docs.length)))));
  el.replaceChildren(cabecalho("Meus documentos", "Exames, avaliações e orientações liberados pela clínica. Os links de abertura valem por 1 minuto e cada acesso é registrado."),
    card(null, null, h("div", {}, cats, area)));
  pinta();
}

// ------------------------------------------------------------------ profissionais
async function profissionais(el) {
  const { profissionais: lista } = await api("/paciente/profissionais");
  el.replaceChildren(cabecalho("Meus profissionais", "A equipe que acompanha você na Clínica Corpus."),
    lista.length ? h("div", { class: "grade g-3" }, lista.map(p => h("div", { class: "card" },
      h("div", { class: "ficha-cab" }, h("img", { src: foto(p.foto), alt: "", class: "ft-g" }), h("div", {}, h("h3", {}, p.nome), h("div", { class: "meta" }, h("span", {}, p.especialidade), p.registro ? h("span", {}, p.registro) : null))),
      h("div", { class: "filtros" }, (p.areas || []).map(a => h("span", { class: "etq etq-bege sem-ponto" }, a))),
      h("p", { class: "meta" }, `${p.atendimentos} atendimento(s) realizado(s)`),
      h("div", { class: "mb" }), h("button", { class: "bt bt-sec bt-sm", onclick: () => agendar() }, ic("cal"), "Agendar"))))
      : card(null, null, vazio("equipe", "Sua equipe aparece aqui", "Depois do seu primeiro agendamento, você vê aqui os profissionais que cuidam de você.", h("button", { class: "bt bt-sec bt-sm", onclick: () => agendar() }, "Agendar consulta"))));
  el.querySelectorAll(".ft-g").forEach(x => { x.style.width = "64px"; x.style.height = "64px"; x.style.borderRadius = "50%"; x.style.objectFit = "cover"; x.style.objectPosition = "50% 15%"; });
  el.querySelectorAll(".card .filtros").forEach(x => x.style.margin = "14px 0 6px");
}

// ------------------------------------------------------------------ perfil
async function perfil(el) {
  const { perfil: p } = await api("/paciente/perfil");
  const aviso = h("div", { "aria-live": "polite" });
  const ta = (n, ph) => h("textarea", { name: n, maxlength: 600, placeholder: ph, rows: 3 }, p[n] || "");
  const f = h("form", { novalidate: true }, aviso,
    h("fieldset", {}, h("legend", {}, "Dados pessoais"),
      h("div", { class: "g2" }, campo("Nome completo", h("input", { valor: p.nome, disabled: true })), campo("Data de nascimento", h("input", { valor: dataBR(p.nascimento), disabled: true }))),
      h("p", { class: "meta" }, "Nome e nascimento identificam o seu prontuário. Para corrigir, fale com a clínica."),
      h("div", { class: "mb" }),
      h("div", { class: "g2" }, campo("Celular (WhatsApp)", mascaraTel(h("input", { type: "tel", name: "telefone", valor: telBR(p.telefone), autocomplete: "tel-national", required: true }))),
        campo("Sexo", h("select", { name: "sexo" }, [["", "Prefiro não informar"], ["F", "Feminino"], ["M", "Masculino"], ["O", "Outro"]].map(([v, t]) => h("option", { value: v, selected: p.sexo === v }, t))))),
      h("div", { class: "g2" }, campo("CPF", mascaraCpf(h("input", { name: "cpf", valor: p.cpf, inputmode: "numeric" })), "Só se precisar de recibo ou plano de saúde."), campo("E-mail (login)", h("input", { valor: p.email, disabled: true }))),
      campo("Endereço", h("input", { name: "endereco", valor: p.endereco, maxlength: 300, autocomplete: "street-address" }), "Opcional.")),
    p.menor && p.responsavel ? h("p", { class: "msg msg-info" }, ic("user"), h("span", {}, `Responsável legal: ${p.responsavel.nome} (${p.responsavel.parentesco}), ${telBR(p.responsavel.telefone)}.`)) : null,
    h("fieldset", { class: "secao-form" }, h("legend", {}, "Informações de saúde"),
      h("p", { class: "meta" }, "Ajudam o profissional a preparar o atendimento. Só quem atende você vê estas informações."), h("div", { class: "mb" }),
      campo("Qual é o seu objetivo?", ta("objetivo", "Ex.: emagrecer com saúde, ganhar massa muscular, melhorar exames…")),
      h("div", { class: "g2" }, campo("Alergias e intolerâncias", ta("alergias", "Se não tiver, deixe em branco.")), campo("Medicamentos e suplementos", ta("medicamentos", "Nome e dose, se souber."))),
      campo("Condições de saúde e cirurgias", ta("condicoes", "Ex.: diabetes, hipertensão, bariátrica em 2023…")),
      campo("Contato de emergência", h("input", { name: "contato_emergencia", valor: p.contato_emergencia, maxlength: 160, placeholder: "Nome e telefone" }))),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("ok"), "Salvar alterações")));
  f.addEventListener("submit", P(async e => {
    e.preventDefault(); const v = valores(f);
    if (soDigitos(v.telefone).length < 10) return msg(aviso, "Informe o celular com DDD.");
    if (v.cpf && !cpfValido(v.cpf)) return msg(aviso, "CPF inválido.");
    try { await enviando(f.querySelector("[type=submit]"), () => api("/paciente/perfil", { metodo: "PUT", dados: { ...v, telefone: soDigitos(v.telefone), cpf: soDigitos(v.cpf) } })); msg(aviso, "Dados salvos.", "ok"); toast("Dados salvos."); }
    catch (err) { if (err.status === 401) throw err; msg(aviso, err.message); }
  }));
  // foto de perfil: redimensionada no aparelho (máx. 320 px) antes de enviar; só você e quem atende você veem
  const entradaFoto = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
  const fotoBox = h("div", { class: "foto-box" }, fotoEu(p),
    h("div", {}, h("b", {}, p.nome), h("span", { class: "meta" }, "A foto aparece para você e para os profissionais que atendem você."),
      h("div", { class: "acoes" }, h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => entradaFoto.click() }, ic("subir"), p.foto ? "Trocar foto" : "Adicionar foto"),
        p.foto ? h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: P(async () => { if (!await confirmar("Remover foto?", "Voltam a aparecer as suas iniciais.", "Remover", true)) return; await api("/paciente/foto/remover", { metodo: "POST", dados: {} }); toast("Foto removida."); location.reload(); }) }, "Remover") : null)), entradaFoto);
  entradaFoto.addEventListener("change", P(async () => {
    const arq = entradaFoto.files[0]; if (!arq) return;
    if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) return toast("Escolha uma imagem JPG, PNG ou WEBP.", true);
    if (arq.size > 15 * 1048576) return toast("Imagem muito grande (máx. 15 MB).", true);
    const blob = await reduzirImagem(arq, 320);
    await api("/paciente/foto", { metodo: "PUT", corpo: blob, headers: { "content-type": blob.type } });
    toast("Foto atualizada."); location.reload();
  }));
  el.replaceChildren(cabecalho("Meu perfil", `Paciente desde ${dataBR(p.desde)}.`, h("a", { class: "bt bt-lin", href: "#privacidade" }, ic("escudo"), "Privacidade e segurança")), h("section", { class: "card mb" }, fotoBox), card(null, null, f));
}
async function reduzirImagem(arq, lado) {
  const bmp = await createImageBitmap(arq).catch(() => null);
  if (!bmp) throw Object.assign(new Error("Não foi possível ler a imagem."), { status: 400 });
  const lad = Math.min(bmp.width, bmp.height), tam = Math.min(lado, lad), cv = document.createElement("canvas"); cv.width = cv.height = tam; // recorte quadrado central
  cv.getContext("2d").drawImage(bmp, (bmp.width - lad) / 2, (bmp.height - lad) / 2, lad, lad, 0, 0, tam, tam);
  const b = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.86));
  if (!b || b.size > 400 * 1024) throw Object.assign(new Error("Não foi possível preparar a foto. Tente outra imagem."), { status: 400 });
  return b;
}

// ------------------------------------------------------------------ notificações
async function notificacoes(el) {
  const { notificacoes: lista } = await api("/notificacoes");
  if (lista.some(n => !n.lida)) api("/notificacoes/lidas", { metodo: "POST", dados: {} }).catch(() => {});
  el.replaceChildren(cabecalho("Notificações", "Avisos sobre as suas consultas, documentos e conta."),
    card(null, null, lista.length ? h("ul", { class: "lista" }, lista.map(n => h("li", {}, h("a", { class: "item" + (n.lida ? "" : " branco"), href: n.secao ? "#" + n.secao : "#notificacoes" },
      h("div", { class: "dia" }, ic("sino")), h("div", { class: "corpo" }, h("b", {}, n.titulo), n.texto ? h("span", { class: "meta" }, n.texto) : null, h("span", { class: "meta" }, dataHoraBR(n.em))), n.lida ? null : h("span", { class: "etq" }, "Nova")))))
      : vazio("sino", "Nenhuma notificação", "Quando houver novidade, avisamos aqui.")));
  el.querySelectorAll("a.item").forEach(a => { a.style.textDecoration = "none"; a.style.color = "inherit"; });
}

// ------------------------------------------------------------------ privacidade
async function privacidade(el) {
  const [{ perfil: p }, { consentimentos }] = await Promise.all([api("/paciente/perfil"), api("/paciente/consentimentos")]);
  const avisosWa = await cardPrefsPaciente();
  const NOMES = { termo_privacidade_e_uso: "Política de Privacidade e Termos de Uso", autorizacao_responsavel_legal: "Autorização do responsável legal", cadastro_presencial: "Cadastro autorizado na clínica" };
  el.replaceChildren(cabecalho("Privacidade e segurança", "Seus direitos pela LGPD, sempre ao alcance."),
    h("div", { class: "grade g-2" },
      card("Segurança da conta", "cadeado", h("div", {},
        h("p", { class: "meta" }, `Login: ${p.email}`), h("div", { class: "mb" }),
        h("button", { class: "bt bt-sec", onclick: trocarSenha }, ic("chave"), "Trocar senha"),
        h("p", { class: "meta" }, "Sua sessão se encerra sozinha após 1 hora sem uso."))),
      card("Seus dados", "escudo", h("div", { class: "lista" },
        h("button", { class: "bt bt-lin", onclick: P(exportar) }, ic("baixar"), "Baixar uma cópia dos meus dados"),
        h("button", { class: "bt bt-lin", onclick: P(acessos) }, ic("olho"), "Ver quem acessou meus dados"),
        p.exclusao_solicitada_em ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, `Pedido de exclusão registrado em ${dataHoraBR(p.exclusao_solicitada_em)}. A clínica vai entrar em contato.`))
          : h("button", { class: "bt bt-perigo", onclick: P(excluir) }, "Pedir exclusão dos meus dados"))),
      avisosWa,
      card("Consentimentos", "clipboard", h("ul", { class: "lista" }, consentimentos.map(c => h("li", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, NOMES[c.tipo] || c.tipo), h("span", { class: "meta" }, `Versão ${c.versao} · aceito em ${dataHoraBR(c.em)}`)), c.revogado ? h("span", { class: "etq etq-cinza" }, "Revogado") : h("span", { class: "etq etq-verde" }, "Ativo"))))),
      card("Documentos legais", "doc", h("div", { class: "lista" }, h("a", { class: "bt bt-ghost", href: "/clinica/portal/privacidade/", target: "_blank" }, "Política de Privacidade"), h("a", { class: "bt bt-ghost", href: "/clinica/portal/termos/", target: "_blank" }, "Termos de Uso")))));
}
async function exportar() {
  const dados = await api("/paciente/exportar");
  const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
  const a = h("a", { href: url, download: "meus-dados-clinica-corpus.json" }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000); toast("Cópia dos seus dados baixada.");
}
async function acessos() {
  const { acessos: lista } = await api("/paciente/acessos");
  modal("Quem acessou meus dados", "Registro automático de cada vez que alguém da clínica abriu ou alterou a sua ficha.",
    lista.length ? h("ul", { class: "lista" }, lista.map(a => h("li", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, a.quem + (a.cargo ? " · " + a.cargo : "")), h("span", { class: "meta" }, `${ACOES[a.acao] || a.acao.replace(/_/g, " ")} · ${dataHoraBR(a.quando)}`)))))
      : vazio("escudo", "Nenhum acesso registrado", "Ninguém da equipe acessou a sua ficha até agora."), { largo: true });
}
async function excluir() {
  const ok = await confirmar("Pedir exclusão dos seus dados?", "A clínica vai entrar em contato para concluir. Os registros de atendimento (prontuário) são guardados pelo prazo exigido pelos conselhos profissionais e depois eliminados; os demais dados são excluídos.", "Confirmar pedido", true);
  if (!ok) return;
  await api("/paciente/exclusao", { metodo: "POST", dados: {} }); toast("Pedido registrado."); shell.ir();
}
