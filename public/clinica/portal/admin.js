// CORPUS CONNECT · Painel administrativo (indicadores, contas, agenda, permissões e auditoria; sem acesso ao conteúdo clínico)
import { api, h, ic, foto, iniciais, dataBR, dataHoraBR, mesCurto, idade, telBR, hoje, somaDias, etqStatus, toast, msg, enviando, modal, confirmar,
  mostrarLink, campo, valores, vazio, esqueleto, exigirSessao, montarShell, cabecalho, card, kpi, protegido, trocarSenha } from "/clinica/portal/nucleo.js";

const ITENS = [
  { titulo: "Gestão" },
  { id: "inicio", rotulo: "Painel", curto: "Painel", icone: "grafico" },
  { id: "pacientes", rotulo: "Pacientes", icone: "users" },
  { id: "profissionais", rotulo: "Profissionais", curto: "Equipe", icone: "equipe" },
  { id: "agenda", rotulo: "Agenda da clínica", curto: "Agenda", icone: "cal" },
  { titulo: "Controle" },
  { id: "auditoria", rotulo: "Auditoria", icone: "auditoria" },
  { id: "config", rotulo: "Configurações", curto: "Ajustes", icone: "config" }
];
const ST_PAC = { active: ["Ativo", "etq-verde"], suspended: ["Suspenso", "etq-alerta"], pending_approval: ["Aguardando aprovação", "etq-amar"], pending_verification: ["E-mail não confirmado", "etq-amar"], no_access: ["Sem acesso online", "etq-cinza"] };
const ST_PROF = { active: ["Ativo", "etq-verde"], invited: ["Aguardando primeiro acesso", "etq-amar"], suspended: ["Suspenso", "etq-alerta"] };
const etq = (mapa, s) => h("span", { class: "etq " + (mapa[s] || [s, ""])[1] }, (mapa[s] || [s])[0]);
const PAPEL = { patient: "Paciente", professional: "Profissional", admin: "Administração" };

let EU, shell;
const P = fn => protegido("admin", fn);
const sessao = e => { if (e.status === 401) { location.replace("/clinica/admin/login/?sessao=1"); return true; } return false; };

(async () => {
  EU = await exigirSessao("admin", "admin"); if (!EU) return;
  shell = montarShell({ ambiente: "admin", portal: "admin", eu: EU, itens: ITENS, celular: ["inicio", "pacientes", "profissionais", "agenda", "config"], tag: "Administração", aoNavegar: abrir });
})();

async function abrir(id, el, args) {
  if (id === "pacientes" && args[0]) return fichaPaciente(el, args[0]);
  await ({ inicio, pacientes, profissionais, agenda, auditoria, config })[id](el);
}

// ================================================================== PAINEL
async function inicio(el) {
  const d = await api("/admin/painel"), i = d.indicadores;
  shell.contadores("pacientes", i.aguardandoAprovacao + i.pedidosExclusao);
  const max = Math.max(1, ...d.semana.map(x => x.n));
  const barras = h("div", { class: "barras", role: "img", "aria-label": "Consultas por dia nesta semana" }, d.semana.map(x => {
    const b = h("i", { class: x.data === d.hoje ? "hoje" : "" }); b.style.height = Math.max(3, x.n / max * 100) + "%";
    return h("div", {}, h("b", {}, String(x.n)), b, h("small", {}, new Date(x.data + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")));
  }));
  const alertas = [
    i.aguardandoAprovacao ? h("a", { class: "item", href: "#pacientes", onclick: () => { FPA.status = "pendente"; } }, ic("alerta"), h("div", { class: "corpo" }, h("b", {}, `${i.aguardandoAprovacao} cadastro(s) aguardando aprovação`), h("span", { class: "meta" }, "Confira os dados e aprove ou recuse.")), ic("setad")) : null,
    i.pedidosExclusao ? h("a", { class: "item", href: "#pacientes", onclick: () => { FPA.status = "exclusao"; } }, ic("alerta"), h("div", { class: "corpo" }, h("b", {}, `${i.pedidosExclusao} pedido(s) de exclusão de dados`), h("span", { class: "meta" }, "Responda dentro do prazo legal (LGPD).")), ic("setad")) : null,
    !d.email ? h("div", { class: "item" }, ic("info"), h("div", { class: "corpo" }, h("b", {}, "Envio de e-mail desligado"), h("span", { class: "meta" }, "Sem e-mail, os links de nova senha são gerados por aqui. Novos cadastros entram liberados (a não ser que a aprovação manual esteja ligada em Configurações)."))) : null
  ].filter(Boolean);
  el.replaceChildren(
    cabecalho("Painel da clínica", "Indicadores de operação. O conteúdo dos prontuários não aparece aqui."),
    h("div", { class: "grade g-4 mb" },
      kpi("Pacientes cadastrados", String(i.pacientes), "users", "", `${i.novosCadastros} novos em 7 dias`, () => location.hash = "#pacientes"),
      kpi("Profissionais ativos", String(i.profissionaisAtivos), "equipe", "bege", "Com acesso liberado", () => location.hash = "#profissionais"),
      kpi("Consultas hoje", String(i.consultasHoje), "calok", "verde", `${i.consultasSemana} nesta semana`, () => location.hash = "#agenda"),
      kpi("Pendências", String(i.agendamentosPendentes + i.aguardandoAprovacao), "alerta", i.agendamentosPendentes + i.aguardandoAprovacao ? "amar" : "", "Consultas a confirmar e cadastros", () => location.hash = "#agenda")),
    alertas.length ? h("ul", { class: "lista mb" }, alertas.map(a => h("li", {}, a))) : null,
    h("div", { class: "grade g-21" },
      card("Consultas nesta semana", "grafico", barras),
      card("Atendimentos realizados", "estetoscopio", h("div", { class: "kpi" }, h("b", {}, String(i.atendimentosRealizados)), h("small", {}, "Registros finalizados pelos profissionais")))),
    h("div", { class: "mb" }),
    card("Equipe", "equipe", h("div", { class: "tab-wrap" }, h("table", { class: "tabela" },
      h("thead", {}, h("tr", {}, ["Profissional", "Situação", "Consultas na semana", "Pacientes"].map(x => h("th", {}, x)))),
      h("tbody", {}, d.porProfissional.map(p => h("tr", {}, h("td", {}, h("div", { class: "pessoa" }, p.foto ? h("img", { src: foto(p.foto), alt: "" }) : h("span", { class: "av" }, iniciais(p.nome)), h("b", {}, p.nome))),
        h("td", {}, etq(ST_PROF, p.status)), h("td", { class: "num" }, String(p.semana)), h("td", { class: "num" }, String(p.pacientes)))))))));
}

// ================================================================== PACIENTES
const FPA = { q: "", status: "" };
async function pacientes(el) {
  const lista = h("div");
  const busca = h("input", { type: "search", placeholder: "Nome, e-mail ou telefone", valor: FPA.q, "aria-label": "Buscar paciente" });
  let t; busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { FPA.q = busca.value; carregar(); }, 300); });
  const st = h("select", { "aria-label": "Situação", onchange: e => { FPA.status = e.target.value; carregar(); } },
    [["", "Todas as situações"], ["pendente", "Aguardando aprovação"], ["active", "Ativos"], ["no_access", "Sem acesso online"], ["suspended", "Suspensos"], ["exclusao", "Pedido de exclusão"]].map(([v, r]) => h("option", { value: v, selected: FPA.status === v }, r)));
  el.replaceChildren(cabecalho("Pacientes", "Dados cadastrais e situação da conta. Prontuários ficam só com o profissional responsável."),
    h("section", { class: "card" }, h("div", { class: "filtros" }, h("label", { class: "busca" }, ic("lupa"), busca), st), lista));
  async function carregar() {
    lista.replaceChildren(esqueleto(4, 52));
    const qs = new URLSearchParams(Object.entries(FPA).filter(([, v]) => v));
    let d; try { d = await api("/admin/pacientes?" + qs); } catch (e) { if (!sessao(e)) lista.replaceChildren(vazio("alerta", "Não foi possível carregar", e.message)); return; }
    lista.replaceChildren(d.pacientes.length ? h("div", {}, h("p", { class: "rot" }, `${d.total} paciente(s)`), h("div", { class: "tab-wrap" }, h("table", { class: "tabela" },
      h("thead", {}, h("tr", {}, ["Paciente", "Contato", "Cadastro", "Situação", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, d.pacientes.map(p => h("tr", { class: "click", tabindex: "0", onclick: () => location.hash = "#pacientes/" + p.id, onkeydown: e => { if (e.key === "Enter") location.hash = "#pacientes/" + p.id; } },
        h("td", {}, h("div", { class: "pessoa" }, h("span", { class: "av" }, iniciais(p.nome)), h("div", {}, h("b", {}, p.nome), h("small", {}, [idade(p.nascimento), p.menor ? "menor de idade" : ""].filter(Boolean).join(" · "))))),
        h("td", {}, h("div", {}, p.email || "–"), h("small", {}, telBR(p.telefone))),
        h("td", { class: "num" }, h("div", {}, dataBR(p.desde)), h("small", {}, p.origem)),
        h("td", {}, etq(ST_PAC, p.status), p.exclusaoSolicitada ? h("span", { class: "etq etq-alerta" }, "Pediu exclusão") : null),
        h("td", {}, ic("setad"))))))))
      : vazio("users", "Nenhum paciente encontrado", FPA.q || FPA.status ? "Ajuste a busca ou os filtros." : "Os cadastros feitos pelo site e pelos profissionais aparecem aqui."));
  }
  await carregar();
}

async function fichaPaciente(el, id) {
  const d = await api("/admin/pacientes/" + encodeURIComponent(id)), p = d.paciente;
  const acao = a => P(async () => {
    const txt = { aprovar: ["Aprovar cadastro?", "A pessoa passa a entrar na Área do Paciente.", "Aprovar", false], suspender: ["Suspender conta?", "A pessoa perde o acesso e as sessões abertas são encerradas.", "Suspender", true], reativar: ["Reativar conta?", "O acesso volta a funcionar com a senha atual.", "Reativar", false] }[a];
    if (!await confirmar(...txt)) return;
    await api(`/admin/pacientes/${p.id}/status`, { metodo: "POST", dados: { acao: a } }); toast("Conta atualizada."); shell.ir();
  });
  const link = P(async () => {
    const conv = p.status === "no_access";
    if (!await confirmar(conv ? "Gerar convite de primeiro acesso?" : "Gerar link de nova senha?", conv ? "O link permite que o paciente crie a senha. Vale 72 horas." : "O link permite criar uma nova senha. Vale 24 horas.", "Gerar link")) return;
    const r = await api(`/admin/pacientes/${p.id}/redefinir`, { metodo: "POST", dados: {} });
    mostrarLink(r.convite ? "Convite de primeiro acesso" : "Link de nova senha", `Válido por ${r.validade}. Confira a identidade antes de enviar.`, r.link);
  });
  const exportar = P(async () => {
    const dados = await api(`/admin/pacientes/${p.id}/exportar`);
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" })), download: `cadastro-${p.id.slice(0, 8)}.json` });
    document.body.append(a); a.click(); a.remove(); toast("Arquivo gerado. Entregue apenas ao titular.");
  });
  const campos = [["E-mail", p.email || "–"], ["Telefone", telBR(p.telefone)], ["Nascimento", `${dataBR(p.nascimento)} ${idade(p.nascimento) ? "(" + idade(p.nascimento) + ")" : ""}`], ["CPF", p.cpf || "Não informado"],
    ["Cadastro", `${dataBR(p.desde)} · ${p.origem}`], ["Último acesso", p.ultimoAcesso ? dataHoraBR(p.ultimoAcesso) : "Nunca"], ["E-mail confirmado", p.emailVerificado ? "Sim" : "Não"], ["Atendimentos registrados", String(d.totalAtendimentos)]];
  if (p.menor) campos.push(["Responsável legal", p.responsavel]);
  const NOMES = { termo_privacidade_e_uso: "Termos e Política de Privacidade", autorizacao_responsavel_legal: "Autorização do responsável legal", cadastro_presencial: "Autorização de cadastro presencial" };
  el.replaceChildren(
    h("a", { class: "bt bt-ghost bt-sm mb", href: "#pacientes" }, ic("seta"), "Pacientes"),
    h("section", { class: "card mb" }, h("div", { class: "ficha-cab" }, h("span", { class: "av" }, iniciais(p.nome)),
      h("div", {}, h("h2", {}, p.nome), h("div", { class: "meta" }, etq(ST_PAC, p.status), p.exclusaoSolicitada ? h("span", { class: "etq etq-alerta" }, `Pediu exclusão em ${dataBR(p.exclusaoSolicitada)}`) : null)),
      h("div", { class: "acoes" },
        p.status.startsWith("pending") ? h("button", { class: "bt bt-pri", onclick: acao("aprovar") }, ic("ok"), "Aprovar") : null,
        p.status === "suspended" ? h("button", { class: "bt bt-sec", onclick: acao("reativar") }, "Reativar") : null,
        ["active", "no_access"].includes(p.status) ? h("button", { class: "bt bt-lin", onclick: link }, ic("link"), p.status === "no_access" ? "Convite de acesso" : "Link de nova senha") : null,
        h("button", { class: "bt bt-lin", onclick: exportar }, ic("baixar"), "Exportar cadastro"),
        ["active", "pending_approval", "pending_verification"].includes(p.status) ? h("button", { class: "bt bt-perigo", onclick: acao("suspender") }, "Suspender") : null)),
      h("dl", { class: "reg-campos g2" }, campos.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))))),
    p.exclusaoSolicitada ? h("p", { class: "msg msg-aviso mb" }, ic("alerta"), h("span", {}, "Pedido de exclusão: confira com o profissional responsável o prazo legal de guarda do prontuário (no mínimo 20 anos, Lei 13.787/2018) antes de apagar dados. Dados sem obrigação de guarda devem ser eliminados e o titular informado.")) : null,
    h("div", { class: "grade g-2" },
      card("Consultas", "cal", d.consultas.length ? h("ul", { class: "lista" }, d.consultas.map(c => h("li", { class: "item" }, h("div", { class: "dia" }, h("small", {}, mesCurto(c.data)), h("b", {}, c.data.slice(8))),
        h("div", { class: "corpo" }, h("b", {}, `${c.servico} · ${c.hora}`), h("span", { class: "meta" }, c.profissional)), etqStatus(c.status)))) : vazio("cal", "Nenhuma consulta")),
      h("div", { class: "grade" },
        card("Profissionais que atendem", "equipe", d.profissionais.length ? h("ul", { class: "lista" }, d.profissionais.map(x => h("li", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, x.nome), h("span", { class: "meta" }, `Desde ${dataBR(x.desde)}`))))) : vazio("equipe", "Ainda sem atendimento")),
        card("Consentimentos", "escudo", d.consentimentos.length ? h("ul", { class: "lista" }, d.consentimentos.map(c => h("li", { class: "item" }, h("div", { class: "corpo" }, h("b", {}, NOMES[c.tipo] || c.tipo), h("span", { class: "meta" }, `Versão ${c.versao} · ${dataHoraBR(c.em)}${c.origem ? " · " + c.origem : ""}`)),
          c.revogado ? h("span", { class: "etq etq-cinza" }, "Revogado") : h("span", { class: "etq etq-verde" }, "Ativo")))) : vazio("escudo", "Sem registro")))));
  el.querySelector(".reg-campos").style.marginTop = "18px";
}

// ================================================================== PROFISSIONAIS
async function profissionais(el) {
  const d = await api("/admin/profissionais");
  el.replaceChildren(cabecalho("Profissionais", "Cadastro, permissões e acesso da equipe. Cada profissional cria a própria senha pelo convite.",
    h("button", { class: "bt bt-pri", onclick: () => editarProf(null, d) }, ic("mais"), "Novo profissional")),
    h("div", { class: "grade g-2" }, d.profissionais.map(p => h("section", { class: "card" },
      h("div", { class: "ficha-cab" }, p.foto ? h("img", { class: "foto-prof", src: foto(p.foto), alt: "" }) : h("span", { class: "av" }, iniciais(p.nome)),
        h("div", {}, h("h2", {}, p.nome), h("div", { class: "meta" }, h("span", {}, p.especialidade), p.registro ? h("span", {}, p.registro) : h("span", {}, "Registro não informado")))),
      h("dl", { class: "reg-campos g2" },
        h("div", {}, h("dt", {}, "Situação"), h("dd", {}, etq(ST_PROF, p.status))),
        h("div", {}, h("dt", {}, "E-mail de acesso"), h("dd", {}, p.email || "Não cadastrado")),
        h("div", {}, h("dt", {}, "Pacientes"), h("dd", {}, String(p.pacientes))),
        h("div", {}, h("dt", {}, "Último acesso"), h("dd", {}, p.ultimoAcesso ? dataHoraBR(p.ultimoAcesso) : "Nunca"))),
      h("div", { class: "lista" }, Object.entries(d.permissoes).map(([k, txt]) => {
        const chk = h("input", { type: "checkbox", checked: p.permissoes.includes(k), onchange: P(async () => {
          const lista = [...el.querySelectorAll(`[data-prof="${p.id}"]`)].filter(x => x.checked).map(x => x.dataset.perm);
          try { await api(`/admin/profissionais/${p.id}/permissoes`, { metodo: "POST", dados: { permissoes: lista } }); toast("Permissão atualizada."); }
          catch (e) { chk.checked = !chk.checked; throw e; }
        }) }); chk.dataset.prof = p.id; chk.dataset.perm = k;
        return h("label", { class: "check" }, chk, h("span", {}, txt));
      })),
      h("div", { class: "acoes" },
        h("button", { class: "bt bt-lin bt-sm", onclick: () => editarProf(p, d) }, ic("editar"), "Editar"),
        p.status !== "suspended" ? h("button", { class: "bt bt-sec bt-sm", onclick: P(() => convite(p)) }, ic("link"), p.status === "invited" ? "Convite de primeiro acesso" : "Link de nova senha") : null,
        p.status === "suspended" ? h("button", { class: "bt bt-sec bt-sm", onclick: P(() => status(p, "ativar")) }, "Reativar") : null,
        p.status === "active" ? h("button", { class: "bt bt-perigo bt-sm", onclick: P(() => status(p, "suspender")) }, "Suspender") : null)))));
  el.querySelectorAll(".foto-prof").forEach(img => Object.assign(img.style, { width: "64px", height: "64px", borderRadius: "50%", objectFit: "cover", objectPosition: "50% 15%" }));
  el.querySelectorAll(".card .reg-campos").forEach(x => { x.style.margin = "16px 0"; });
  el.querySelectorAll(".card > .acoes").forEach(x => Object.assign(x.style, { display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }));
  async function status(p, a) {
    if (!await confirmar(a === "ativar" ? "Reativar acesso?" : "Suspender acesso?", a === "ativar" ? `${p.nome} volta a entrar com a própria senha.` : `${p.nome} perde o acesso imediatamente. Os registros dele continuam guardados.`, a === "ativar" ? "Reativar" : "Suspender", a !== "ativar")) return;
    await api(`/admin/profissionais/${p.id}/status`, { metodo: "POST", dados: { acao: a } }); toast("Acesso atualizado."); shell.ir();
  }
  async function convite(p) {
    if (!p.email) { toast("Cadastre o e-mail do profissional antes (botão Editar).", true); return editarProf(p, d); }
    const r = await api(`/admin/profissionais/${p.id}/convite`, { metodo: "POST", dados: {} });
    mostrarLink(r.primeiro ? "Convite de primeiro acesso" : "Link de nova senha", `${r.enviado ? "Também enviamos por e-mail. " : ""}Válido por ${r.validade}. O profissional cria a própria senha; ninguém mais a conhece.`, r.link);
    shell.ir();
  }
}
function editarProf(p, d) {
  const aviso = h("div");
  const fotos = h("div", { class: "equipe-login" }, [null, ...d.fotos].map(f => h("label", { class: "eq-op" }, h("input", { type: "radio", name: "foto", value: f || "", checked: (p?.foto || null) === f }),
    f ? h("img", { src: foto(f), alt: "" }) : h("span", { class: "av" }, "?"), h("span", {}, f ? f.replace(/^.*\//, "") : "Sem foto"))));
  const f = h("form", {}, aviso,
    h("div", { class: "g2" }, campo("Nome completo", h("input", { name: "nome", required: true, maxlength: 100, valor: p?.nome || "" })), campo("Especialidade", h("input", { name: "especialidade", required: true, maxlength: 80, valor: p?.especialidade || "" }))),
    h("div", { class: "g2" }, campo("Registro profissional", h("input", { name: "registro", maxlength: 40, valor: p?.registro || "", placeholder: "Ex.: CRN-9 00000" }), "Deixe em branco se não tiver. Não invente número."),
      campo("E-mail de acesso", h("input", { type: "email", name: "email", maxlength: 200, valor: p?.email || "" }), "Usado para entrar e receber o convite.")),
    p ? campo("Áreas de atuação (separe por vírgula)", h("input", { name: "areas", maxlength: 400, valor: (p.areas || []).join(", ") })) :
      campo("Tipo de registro de atendimento", h("select", { name: "disciplina" }, h("option", { value: "nutricao" }, "Nutrição (avaliação e medidas)"), h("option", { value: "psicanalise" }, "Psicanálise (registro confidencial)"))),
    h("p", { class: "rot" }, "Foto"), fotos,
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, p ? "Salvar" : "Cadastrar")));
  const m = modal(p ? "Editar profissional" : "Novo profissional", p ? "Mudar o e-mail encerra as sessões abertas do profissional." : "Depois de cadastrar, gere o convite para o profissional criar a senha.", f, { largo: true });
  f.addEventListener("submit", async e => {
    e.preventDefault(); const v = valores(f);
    const dados = { nome: v.nome, especialidade: v.especialidade, registro: v.registro, email: v.email, foto: v.foto || null };
    if (p) dados.areas = v.areas.split(",").map(x => x.trim()).filter(Boolean); else dados.disciplina = v.disciplina;
    try { await enviando(f.querySelector("[type=submit]"), () => api(p ? `/admin/profissionais/${p.id}` : "/admin/profissionais", { metodo: p ? "PUT" : "POST", dados })); m.fechar(); toast(p ? "Dados salvos." : "Profissional cadastrado. Gere o convite."); shell.ir(); }
    catch (err) { if (!sessao(err)) msg(aviso, err.message); }
  });
}

// ================================================================== AGENDA
const FAG = { de: hoje(), dias: 7, prof: "" };
async function agenda(el) {
  const [{ profissionais: profs }, { consultas }] = await Promise.all([api("/admin/profissionais"), api(`/admin/agenda?de=${FAG.de}&ate=${somaDias(FAG.de, FAG.dias - 1)}&profissional=${encodeURIComponent(FAG.prof)}`)]);
  const mudar = (st, c) => P(async () => {
    if (st === "cancelada" && !await confirmar("Cancelar consulta?", `${c.paciente} · ${dataBR(c.data)} às ${c.hora}. Paciente e profissional são avisados no portal.`, "Cancelar consulta", true)) return;
    await api(`/admin/agenda/${c.id}/status`, { metodo: "POST", dados: { status: st } }); toast("Consulta atualizada."); shell.ir();
  });
  const dias = [...new Set(consultas.map(c => c.data))];
  el.replaceChildren(
    cabecalho("Agenda da clínica", "Todas as consultas, de todos os profissionais. Confirme pedidos e trate reagendamentos.", h("button", { class: "bt bt-lin", onclick: P(() => disponibilidade(profs)) }, ic("relogio"), "Horários livres")),
    h("section", { class: "card" },
      h("div", { class: "filtros" },
        h("button", { class: "bt bt-lin bt-icone", "aria-label": "Anterior", onclick: () => { FAG.de = somaDias(FAG.de, -FAG.dias); shell.ir(); } }, ic("seta")),
        h("input", { type: "date", valor: FAG.de, "aria-label": "A partir de", onchange: e => { if (e.target.value) { FAG.de = e.target.value; shell.ir(); } } }),
        h("button", { class: "bt bt-lin bt-icone", "aria-label": "Próximo", onclick: () => { FAG.de = somaDias(FAG.de, FAG.dias); shell.ir(); } }, ic("setad")),
        h("select", { "aria-label": "Período", onchange: e => { FAG.dias = Number(e.target.value); shell.ir(); } }, [[1, "1 dia"], [7, "7 dias"], [30, "30 dias"]].map(([v, r]) => h("option", { value: v, selected: FAG.dias === v }, r))),
        h("select", { "aria-label": "Profissional", onchange: e => { FAG.prof = e.target.value; shell.ir(); } }, h("option", { value: "" }, "Todos os profissionais"), profs.map(p => h("option", { value: p.id, selected: FAG.prof === p.id }, p.nome)))),
      dias.length ? dias.map(d => h("div", { class: "mb" }, h("h3", { class: "rot" }, new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })),
        h("ul", { class: "lista" }, consultas.filter(c => c.data === d).map(c => h("li", { class: "item branco" }, h("span", { class: "hora" }, c.hora),
          h("div", { class: "corpo" }, h("b", {}, c.paciente || "Paciente"), h("span", { class: "meta" }, h("span", {}, c.servicoNome), h("span", {}, c.profissional), c.telefone ? h("span", {}, telBR(c.telefone)) : null,
            h("span", {}, { site: "pelo site", paciente: "pela área do paciente", profissional: "pelo profissional" }[c.origem] || ""))),
          h("div", { class: "dir" }, etqStatus(c.status),
            ["agendada", "reagendamento_solicitado"].includes(c.status) ? h("button", { class: "bt bt-sec bt-xs", onclick: mudar("confirmada", c) }, "Confirmar") : null,
            ["agendada", "confirmada", "reagendamento_solicitado"].includes(c.status) ? h("button", { class: "bt bt-perigo bt-xs", onclick: mudar("cancelada", c) }, "Cancelar") : null))))))
        : vazio("cal", "Nenhuma consulta no período")));
  el.querySelectorAll("h3.rot").forEach(x => { x.style.margin = "6px 0 10px"; x.style.textTransform = "capitalize"; });
}
async function disponibilidade(profs) {
  const res = h("div");
  const pr = h("select", { name: "p" }, profs.filter(p => p.agendaOnline).map(p => h("option", { value: p.id }, p.nome)));
  const dt = h("input", { type: "date", name: "d", valor: hoje() });
  const ver = P(async () => {
    res.replaceChildren(h("div", { class: "giro" }));
    const r = await api(`/admin/disponibilidade?profissional=${encodeURIComponent(pr.value)}&data=${dt.value}`);
    res.replaceChildren(r.horarios.length ? h("div", {}, h("p", { class: "rot" }, `Referência: ${r.servico}`), h("div", { class: "filtros" }, r.horarios.map(x => h("span", { class: "etq " + (x.livre ? "etq-verde" : "etq-cinza") }, `${x.hora} ${x.livre ? "livre" : "ocupado"}`))))
      : vazio("relogio", "Sem horários neste dia", "O profissional não atende neste dia."));
  });
  pr.addEventListener("change", ver); dt.addEventListener("change", ver);
  modal("Horários livres", "Consulte a disponibilidade para orientar o paciente por telefone ou WhatsApp.", h("div", {}, h("div", { class: "g2" }, campo("Profissional", pr), campo("Dia", dt)), res), { largo: true });
  ver();
}

// ================================================================== AUDITORIA
const FAU = { acao: "", resultado: "", de: somaDias(hoje(), -30), ate: hoje() };
const ACAO_NOMES = { login: "Entrou", login_falhou: "Senha ou e-mail errado", login_bloqueado: "Login com conta bloqueada", login_conta_suspensa: "Login de conta suspensa", login_conta_pendente: "Login de conta pendente", logout: "Saiu", prontuario_visualizado: "Abriu ficha de paciente", registro_clinico_visualizado: "Abriu registro de atendimento",
  atendimento_criado: "Criou atendimento", atendimento_finalizado: "Finalizou atendimento", adendo_registrado: "Registrou adendo", documento_enviado: "Enviou documento", permissoes_alteradas: "Alterou permissões",
  prontuario_acesso_negado: "Acesso a ficha bloqueado", atendimento_acesso_negado: "Acesso a atendimento bloqueado", permissao_negada: "Ação sem permissão bloqueada", sobrescrita_bloqueada: "Tentou alterar registro finalizado",
  dados_exportados: "Exportou os próprios dados", rascunho_salvo: "Salvou rascunho", busca_paciente: "Buscou paciente por dado exato", auditoria_consultada: "Consultou a auditoria", consulta_criada: "Marcou consulta", consulta_agendada: "Agendou consulta", admin_exportou_cadastro: "Administração exportou cadastro", registro_compartilhado: "Compartilhou atendimento",
  compartilhamento_revogado: "Revogou compartilhamento", documento_baixado: "Abriu documento", senha_alterada: "Trocou a senha", perfil_atualizado: "Atualizou o perfil", exclusao_solicitada: "Pediu exclusão de dados", upload_rejeitado: "Arquivo rejeitado", profissional_editado: "Editou profissional", profissional_cadastrado: "Cadastrou profissional" };
async function auditoria(el) {
  const qs = new URLSearchParams(Object.entries(FAU).filter(([, v]) => v));
  const { registros } = await api("/admin/auditoria?" + qs);
  const f = h("form", { class: "filtros" },
    h("label", { class: "busca" }, ic("lupa"), h("input", { name: "acao", placeholder: "Ação (ex.: login, prontuario, adendo)", valor: FAU.acao })),
    h("input", { type: "date", name: "de", valor: FAU.de, "aria-label": "De" }), h("input", { type: "date", name: "ate", valor: FAU.ate, "aria-label": "Até" }),
    h("select", { name: "resultado", "aria-label": "Resultado" }, [["", "Todos os resultados"], ["ok", "Permitidos"], ["negado", "Bloqueados"]].map(([v, r]) => h("option", { value: v, selected: FAU.resultado === v }, r))),
    h("button", { class: "bt bt-sec", type: "submit" }, "Filtrar"));
  f.addEventListener("submit", e => { e.preventDefault(); Object.assign(FAU, valores(f)); shell.ir(); });
  el.replaceChildren(cabecalho("Auditoria", "Quem fez o quê e quando. Senhas, tokens e conteúdo clínico nunca entram neste registro. Últimos 500 eventos do filtro."),
    h("section", { class: "card" }, f, registros.length ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela" },
      h("thead", {}, h("tr", {}, ["Quando", "Quem", "Ação", "Paciente envolvido", "Resultado"].map(x => h("th", {}, x)))),
      h("tbody", {}, registros.map(r => h("tr", {}, h("td", { class: "num" }, dataHoraBR(r.em)),
        h("td", {}, h("div", {}, r.usuario), h("small", {}, PAPEL[r.papel] || "Sistema")),
        h("td", {}, h("div", {}, ACAO_NOMES[r.acao] || r.acao.replace(/_/g, " ")), r.recurso ? h("small", {}, `${r.recurso}${r.recursoId ? " · " + r.recursoId : ""}`) : null),
        h("td", {}, r.paciente || "–"),
        h("td", {}, h("span", { class: "etq " + (r.resultado === "ok" ? "etq-verde" : r.resultado === "negado" ? "etq-alerta" : "etq-amar") }, { ok: "Permitido", negado: "Bloqueado", falha: "Falha" }[r.resultado] || r.resultado || "–")))))))
      : vazio("auditoria", "Nenhum evento com esses filtros")));
}

// ================================================================== CONFIGURAÇÕES
async function config(el) {
  const [c, { admins }] = await Promise.all([api("/admin/config"), api("/admin/admins")]);
  const aprov = h("input", { type: "checkbox", checked: c.aprovacaoManual, onchange: P(async e => {
    try { await api("/admin/config", { metodo: "PUT", dados: { aprovacaoManual: e.target.checked } }); toast("Configuração salva."); } catch (err) { e.target.checked = !e.target.checked; throw err; }
  }) });
  el.replaceChildren(cabecalho("Configurações", "Regras de acesso e equipe administrativa."),
    h("div", { class: "grade g-2" },
      card("Cadastro de pacientes", "users", h("div", {},
        h("label", { class: "check" }, aprov, h("span", {}, "Aprovar manualmente todo novo cadastro feito pelo site (desligado: o paciente entra na hora)")),
        h("p", { class: "rot" }, c.email ? "Envio de e-mail ativo: o paciente confirma o e-mail antes de entrar." : "Com a opção desmarcada, o paciente que se cadastra já entra na Área do Paciente na hora."),
        h("p", { class: "rot" }, `Versão dos termos aceitos no cadastro: ${c.termo}`))),
      card("Sessões e segurança", "cadeado", h("dl", { class: "reg-campos" },
        h("div", {}, h("dt", {}, "Paciente inativo"), h("dd", {}, `Sai sozinho após ${c.sessao.pacienteMin} minutos`)),
        h("div", {}, h("dt", {}, "Equipe inativa"), h("dd", {}, `Sai sozinha após ${c.sessao.equipeMin} minutos`)),
        h("div", {}, h("dt", {}, "Duração máxima de uma sessão"), h("dd", {}, `${c.sessao.maxHoras} horas`)),
        h("div", {}, h("dt", {}, "Tentativas de senha"), h("dd", {}, "5 erros bloqueiam a conta por 15 minutos")))),
      card("Administradores", "escudo", h("div", {},
        h("ul", { class: "lista mb" }, admins.map(a => h("li", { class: "item" }, h("span", { class: "av" }, iniciais(a.nome)), h("div", { class: "corpo" }, h("b", {}, a.nome + (a.id === EU.id ? " (você)" : "")), h("span", { class: "meta" }, a.email, h("span", {}, a.last_login_at ? "Último acesso " + dataHoraBR(a.last_login_at) : "Nunca entrou"))),
          etq(ST_PROF, a.status)))),
        h("button", { class: "bt bt-sec bt-sm", onclick: novoAdmin }, ic("mais"), "Convidar administrador"))),
      card("Minha conta", "user", h("div", {}, h("p", { class: "rot" }, EU.email), h("button", { class: "bt bt-sec bt-sm", onclick: trocarSenha }, ic("chave"), "Trocar senha")))));
}
function novoAdmin() {
  const aviso = h("div");
  const f = h("form", {}, aviso, campo("Nome", h("input", { name: "nome", required: true, maxlength: 100 })), campo("E-mail", h("input", { type: "email", name: "email", required: true, maxlength: 200 })),
    h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, "Administradores gerenciam contas e permissões. Convide só quem realmente precisa.")),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Gerar convite")));
  const m = modal("Convidar administrador", "A pessoa cria a própria senha pelo link, válido por 24 horas.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault();
    try { const r = await enviando(f.querySelector("[type=submit]"), () => api("/admin/admins", { metodo: "POST", dados: valores(f) })); m.fechar(); mostrarLink("Convite de administrador", `Válido por ${r.validade}.`, r.link); }
    catch (err) { if (!sessao(err)) msg(aviso, err.codigo === "email_usado" ? "Este e-mail já tem conta." : err.message); }
  });
}
