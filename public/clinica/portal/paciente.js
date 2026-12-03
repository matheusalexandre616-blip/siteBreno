// CORPUS CONNECT · Portal do paciente (simples, acolhedor e intuitivo)
import { api, h, ic, foto, primeiro, dataBR, dataHoraBR, dataExtenso, mesCurto, telBR, hoje, somaDias, tamanho, numBR, etqStatus, toast, msg, enviando, modal, confirmar,
  campo, senhaInput, valores, soDigitos, mascaraTel, mascaraCpf, cpfValido, vazio, grafico, exigirSessao, montarShell, cabecalho, card, abrirDocumento, protegido, trocarSenha } from "/clinica/portal/nucleo.js";

const ZAP = "https://wa.me/5531971694311?text=" + encodeURIComponent("Olá! Sou paciente da Clínica Corpus e preciso de ajuda.");
const ACOES = { prontuario_visualizado: "abriu a sua ficha", registro_clinico_visualizado: "consultou um registro de atendimento", atendimento_criado: "registrou um atendimento",
  atendimento_finalizado: "finalizou um atendimento", adendo_registrado: "registrou um adendo", documento_enviado: "enviou um documento", liberado_ao_paciente: "liberou informações para você",
  admin_cadastro_visualizado: "consultou o seu cadastro", paciente_aprovar: "aprovou o seu cadastro", paciente_suspender: "suspendeu a sua conta", paciente_reativar: "reativou a sua conta",
  consulta_criada: "marcou uma consulta", prontuario_acesso_negado: "tentou abrir a sua ficha (acesso bloqueado)", registro_compartilhado: "compartilhou um atendimento com outro profissional",
  paciente_cadastrado: "fez o seu cadastro na clínica", convite_paciente_gerado: "gerou o seu convite de acesso", redefinicao_gerada_admin: "gerou um link de nova senha" };

const ITENS = [
  { titulo: "Minha área" },
  { id: "inicio", rotulo: "Início", icone: "casa" },
  { id: "consultas", rotulo: "Minhas consultas", curto: "Consultas", icone: "cal" },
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
  shell = montarShell({ ambiente: "pac", portal: "paciente", eu: EU, itens: ITENS, celular: ["inicio", "consultas", "historico", "documentos", "perfil"], tag: "Área do Paciente", aoNavegar: abrir });
})();

async function abrir(id, el) {
  const telas = { inicio, consultas, historico, documentos, profissionais, perfil, notificacoes, privacidade };
  await telas[id](el);
}

// ------------------------------------------------------------------ início
async function inicio(el) {
  PAINEL = await api("/paciente/painel");
  const d = PAINEL, p = d.perfil;
  const prox = d.proxima;
  const infos = h("div", { class: "grade g-4 mb" },
    h("div", { class: "card info-card" }, h("div", { class: "ic" }, ic("calok")), h("span", { class: "rot" }, "Próxima consulta"),
      prox ? [h("b", {}, `${dataBR(prox.data)} às ${prox.hora}`), h("span", {}, `${prox.servico} · ${prox.profissional}`), etqStatus(prox.status)] : [h("b", {}, "Nenhuma agendada"), h("a", { href: "#consultas" }, "Agendar agora")]),
    h("div", { class: "card info-card" }, h("div", { class: "ic" }, ic("hist")), h("span", { class: "rot" }, "Último atendimento"),
      d.ultimo ? [h("b", {}, dataBR(d.ultimo.data)), h("span", {}, `${d.ultimo.servico} · ${d.ultimo.profissional}`)] : [h("b", {}, "Ainda não há"), h("span", {}, "Aparece aqui depois da primeira consulta.")]),
    h("div", { class: "card info-card" }, h("div", { class: "ic" }, ic("equipe")), h("span", { class: "rot" }, "Profissional responsável"),
      d.responsavel ? h("div", { class: "prof" }, d.responsavel.foto ? h("img", { src: foto(d.responsavel.foto), alt: "" }) : null, h("div", {}, h("b", {}, d.responsavel.nome), h("span", {}, [d.responsavel.especialidade, d.responsavel.registro].filter(Boolean).join(" · "))))
        : [h("b", {}, "A definir"), h("span", {}, "Definido no seu primeiro agendamento.")]),
    h("div", { class: "card info-card" }, h("div", { class: "ic" }, ic("docs")), h("span", { class: "rot" }, "Documentos disponíveis"),
      h("b", {}, String(d.documentos)), h("a", { href: "#documentos" }, d.documentos ? "Ver documentos" : "Nenhum por enquanto")));

  const hist = await api("/paciente/historico");
  const orient = hist.historico.filter(x => x.orientacoes).slice(0, 3);
  el.replaceChildren(
    h("section", { class: "hero-pac" },
      h("p", { class: "tag" }, "Área exclusiva"),
      h("h2", {}, `Olá, ${primeiro(p.nome)}`),
      h("p", {}, "Bem-vindo à sua área exclusiva da Clínica Corpus."),
      p.menor && p.responsavel ? h("p", {}, `Conta acompanhada por ${p.responsavel.nome} (${p.responsavel.parentesco}).`) : null,
      h("div", { class: "acoes" }, h("button", { class: "bt bt-pri", onclick: () => agendar() }, ic("mais"), "Agendar consulta"), h("a", { class: "bt bt-lin", href: ZAP, target: "_blank", rel: "noopener" }, ic("zap"), "Falar com a clínica"))),
    infos,
    h("div", { class: "grade g-21" },
      card("Orientações recentes", "chat", orient.length ? h("ul", { class: "lista" }, orient.map(o => h("li", { class: "item" }, o.foto ? h("img", { class: "ft", src: foto(o.foto), alt: "" }) : null,
        h("div", { class: "corpo" }, h("b", {}, o.profissional), h("span", { class: "meta" }, `${dataBR(o.data)} · ${o.servico}`), h("p", { class: "pre" }, o.orientacoes)))))
        : vazio("chat", "Sem orientações ainda", "Quando o seu profissional liberar orientações de um atendimento, elas aparecem aqui."), h("a", { href: "#historico", class: "bt bt-ghost bt-sm" }, "Ver histórico")),
      card("Minha evolução", "grafico", grafico(hist.medidas) || vazio("grafico", "Sem medidas ainda", "Peso e composição corporal registrados nas consultas formam o seu gráfico aqui."))));
  el.querySelectorAll(".pre").forEach(x => { x.style.whiteSpace = "pre-wrap"; x.style.marginTop = "6px"; });
}

// ------------------------------------------------------------------ consultas
async function consultas(el) {
  const { consultas: lista } = await api("/paciente/consultas");
  const futuras = lista.filter(c => c.data >= hoje() && ["agendada", "confirmada", "reagendamento_solicitado"].includes(c.status)).reverse();
  const passadas = lista.filter(c => !futuras.includes(c));
  const linha = (c, acoes) => h("li", { class: "item branco" },
    h("div", { class: "dia" }, h("small", {}, mesCurto(c.data)), h("b", {}, c.data.slice(8))),
    h("div", { class: "corpo" }, h("b", {}, `${c.servico} · ${c.hora}`), h("span", { class: "meta" }, h("span", {}, c.profissional), h("span", {}, c.especialidade), h("span", {}, `${c.duracao} min`))),
    h("div", { class: "dir" }, etqStatus(c.status), acoes ? [
      c.status !== "reagendamento_solicitado" ? h("button", { class: "bt bt-lin bt-xs", onclick: P(() => mudar(c, "reagendar")) }, "Pedir reagendamento") : null,
      h("button", { class: "bt bt-perigo bt-xs", onclick: P(() => mudar(c, "cancelar")) }, "Cancelar")] : null));
  el.replaceChildren(
    cabecalho("Minhas consultas", "Acompanhe, agende e peça reagendamento.", h("button", { class: "bt bt-pri", onclick: () => agendar() }, ic("mais"), "Agendar consulta")),
    card("Próximas", "calok", futuras.length ? h("ul", { class: "lista" }, futuras.map(c => linha(c, true))) : vazio("cal", "Nenhuma consulta marcada", "Escolha o profissional e o melhor horário para você.", h("button", { class: "bt bt-sec bt-sm", onclick: () => agendar() }, "Agendar consulta"))),
    h("div", { class: "mb" }),
    card("Anteriores", "hist", passadas.length ? h("ul", { class: "lista" }, passadas.map(c => linha(c, false))) : vazio("hist", "Sem consultas anteriores")));
  async function mudar(c, acao) {
    const motivo = h("input", { maxlength: 200, placeholder: "Opcional" });
    const ok = await new Promise(res => {
      const m = modal(acao === "cancelar" ? "Cancelar consulta?" : "Pedir reagendamento?", `${c.servico} com ${c.profissional}, ${dataBR(c.data)} às ${c.hora}.`,
        h("div", {}, campo("Motivo", motivo), h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-lin", onclick: () => { m.fechar(); res(false); } }, "Voltar"),
          h("button", { class: "bt " + (acao === "cancelar" ? "bt-perigo" : "bt-pri"), onclick: () => { m.fechar(); res(true); } }, acao === "cancelar" ? "Cancelar consulta" : "Pedir reagendamento"))));
    });
    if (!ok) return;
    await api(`/paciente/consultas/${c.id}/${acao}`, { metodo: "POST", dados: { motivo: motivo.value } });
    toast(acao === "cancelar" ? "Consulta cancelada." : "Pedido enviado. A clínica fala com você para combinar o novo horário.");
    shell.ir();
  }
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
async function documentos(el) {
  const { documentos: docs } = await api("/paciente/documentos");
  el.replaceChildren(cabecalho("Meus documentos", "Planos, orientações e exames liberados pela clínica. Os links de abertura valem por 1 minuto."),
    card(null, null, docs.length ? h("ul", { class: "lista" }, docs.map(d => h("li", { class: "item branco" },
      h("div", { class: "dia" }, ic("doc")), h("div", { class: "corpo" }, h("b", {}, d.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(d.data)), h("span", {}, d.enviadoPor), h("span", {}, `${d.tipo.toUpperCase()} · ${tamanho(d.tamanho)}`))),
      h("div", { class: "dir" }, h("button", { class: "bt bt-pri bt-sm", onclick: () => abrirDocumento(d.id) }, ic("baixar"), d.tipo === "pdf" ? "Baixar" : "Abrir")))))
      : vazio("docs", "Nenhum documento ainda", "Quando um profissional liberar um plano alimentar, orientação ou exame, ele aparece aqui.")));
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
  el.replaceChildren(cabecalho("Meu perfil", `Paciente desde ${dataBR(p.desde)}.`, h("a", { class: "bt bt-lin", href: "#privacidade" }, ic("escudo"), "Privacidade e segurança")), card(null, null, f));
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
