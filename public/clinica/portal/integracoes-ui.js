// CORPUS INTELLIGENCE · telas das integrações (Fases 3 e 4)
//  - Administração: Central de mensagens (WhatsApp Business), automações e modelos da Meta, estado do
//    Google Agenda e do e-mail, falhas da fila com reprocessamento seguro.
//  - Profissional: conectar a própria Google Agenda.
//  - Paciente: autorizar (ou não) mensagens pelo WhatsApp.
// Nenhuma credencial passa por aqui: o servidor só informa o NOME do segredo que falta.
import { api, h, ic, dataHoraBR, telBR, toast, msg, enviando, campo, valores, vazio, cabecalho, card, modal } from "/clinica/portal/nucleo.js";

const etq = (txt, cls) => h("span", { class: "etq " + cls }, txt);
const SIT_WA = { enviando: "etq-amar", enviada: "etq-azul", entregue: "etq-verde", lida: "etq-verde", falhou: "etq-alerta", recebida: "etq-cinza" };
function copiavel(rotulo, valor) {
  return h("div", { class: "ig-copia" }, h("small", {}, rotulo), h("code", {}, valor),
    h("button", { class: "bt bt-sec bt-sm", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(valor); toast("Copiado."); } catch { toast("Selecione e copie manualmente.", true); } } }, ic("copiar"), "Copiar"));
}
const faltam = lista => lista.length ? h("p", { class: "ig-falta" }, ic("alerta"), h("span", {}, "Falta cadastrar nos segredos do Worker (Cloudflare): ", lista.map((s, i) => [i ? ", " : "", h("code", {}, s)]))) : null;

// ================================================================== ADMINISTRAÇÃO
const EST = { aba: "conversas", filtro: "todas", conv: "" };
export async function telaMensagens(el, { aoErro } = {}) {
  let est;
  try { est = await api("/integracoes/estado"); } catch (e) { if (!aoErro?.(e)) el.replaceChildren(cabecalho("Mensagens e integrações"), h("p", { class: "rot" }, e.message)); return; }
  const w = est.whatsapp, g = est.google;
  const resumo = h("div", { class: "grade g-3 mb" },
    card("WhatsApp Business", "chat", h("div", { class: "ig-est" },
      w.configurado ? etq("Conectado à API oficial da Meta", "etq-verde") : etq("Falta configurar", "etq-amar"),
      faltam(w.faltando),
      h("p", { class: "rot" }, `Modelos cadastrados: ${w.modelosCadastrados} de ${w.totalModelos}. Versão da API: ${w.versao}.`),
      copiavel("URL do webhook (cole no painel da Meta)", w.webhook))),
    card("Google Agenda", "cal", h("div", { class: "ig-est" },
      g.configurado ? etq("Pronta para os profissionais conectarem", "etq-verde") : etq("Falta configurar", "etq-amar"),
      faltam(g.faltando),
      copiavel("URI de redirecionamento autorizado (Google Cloud)", g.retorno),
      h("ul", { class: "ig-contas" }, g.contas.map(c => h("li", {}, h("b", {}, c.nome),
        c.status === "ativo" ? etq("Conectada", "etq-verde") : c.status === "revogado" ? etq("Acesso revogado", "etq-alerta") : c.status === "erro" ? etq("Com erro", "etq-alerta") : etq("Não conectada", "etq-cinza"),
        c.status === "ativo" ? h("small", {}, c.ultimaLeitura ? "Lida em " + dataHoraBR(c.ultimaLeitura) : "Aguardando primeira leitura") : null,
        c.erro ? h("small", { class: "ig-erro" }, c.erro) : null))))),
    card("E-mail com convite", "doc", h("div", { class: "ig-est" },
      est.email.configurado ? etq("Ativo", "etq-verde") : etq("Desligado", "etq-cinza"),
      h("p", { class: "rot" }, est.email.configurado ? "O paciente com e-mail recebe o convite com o arquivo da agenda (.ics)." : "Sem e-mail, o paciente adiciona a consulta à agenda pelo portal ou pelo link que a equipe envia."),
      !est.email.configurado ? faltam(["RESEND_API_KEY", "EMAIL_REMETENTE"]) : null)));
  const corpo = h("div");
  const abas = [["conversas", "Conversas"], ["mensagens", "Mensagens"], ["automacoes", "Automações e modelos"], ["falhas", `Falhas${est.falhas ? ` (${est.falhas})` : ""}`]];
  const seg = h("div", { class: "seg mb", role: "tablist" });
  const desenhar = async () => {
    seg.replaceChildren(...abas.map(([v, r]) => h("button", { role: "tab", "aria-pressed": String(EST.aba === v), onclick: () => { EST.aba = v; desenhar(); } }, r)));
    corpo.replaceChildren(h("p", { class: "rot" }, "Carregando…"));
    try { corpo.replaceChildren(await (EST.aba === "conversas" ? abaConversas(desenhar) : EST.aba === "mensagens" ? abaMensagens(desenhar) : EST.aba === "automacoes" ? abaAutomacoes(w) : abaFalhas(desenhar))); }
    catch (e) { if (aoErro?.(e)) return; corpo.replaceChildren(h("p", { class: "rot" }, e.message)); }
  };
  el.replaceChildren(cabecalho("Mensagens e integrações", "WhatsApp Business, Google Agenda e e-mail. Nada é enviado sem a integração configurada e sem a autorização do paciente."), resumo, seg, corpo);
  desenhar();
}

// ------------------------------------------------------------------ conversas e Corpus Assistente (Fase 5)
const ESTADO_CONV = { aberta: ["Com o assistente", "etq-azul"], aguardando: ["Aguardando paciente", "etq-cinza"], humano: ["Com a equipe", "etq-amar"], resolvida: ["Resolvida", "etq-verde"] };
// foto do prato analisada por IA no diário do paciente (vem desligada)
async function cardFotoIA(redesenhar) {
  const a = await api("/integracoes/foto-ia"), aviso = h("div");
  const liga = h("input", { type: "checkbox", checked: a.ativo }), base = h("input", { type: "checkbox", checked: a.baseLegal });
  const salvar = async () => {
    try { await api("/integracoes/foto-ia", { metodo: "PUT", dados: { ativo: liga.checked, baseLegal: base.checked } }); toast(liga.checked ? "Análise de foto ligada." : "Configuração salva."); redesenhar(); }
    catch (e) { liga.checked = false; msg(aviso, e.message); }
  };
  liga.addEventListener("change", salvar); base.addEventListener("change", () => { if (!base.checked) liga.checked = false; salvar(); });
  return card("Foto do prato com IA (diário do paciente)", "zap", h("div", { class: "ig-est" }, aviso,
    a.ativo && !a.faltando.length ? etq("Ligada: o paciente pode pedir a análise da foto", "etq-verde") : etq("Desligada", "etq-cinza"),
    faltam(a.faltando),
    h("label", { class: "check" }, base, h("span", {}, "A clínica avaliou a base legal (LGPD) e o contrato com o provedor de IA (Anthropic) para enviar fotos de refeições dos pacientes.")),
    h("label", { class: "check" }, liga, h("span", {}, "Ligar a análise de foto no diário")),
    h("p", { class: "rot" }, `Modelo: ${a.modelo}. A IA só lista alimentos e gramas estimados; o paciente confere e corrige antes de salvar. Não calcula dieta, não dá conselho e não diagnostica. Limite de 15 análises por paciente por dia.`)));
}
// IA de apoio ao profissional: rascunho de plano, resumo de consulta e materiais (nada é salvo sem revisão)
async function cardNutriIA(redesenhar) {
  const a = await api("/integracoes/nutri-ia"), aviso = h("div");
  const liga = h("input", { type: "checkbox", checked: a.ativo }), base = h("input", { type: "checkbox", checked: a.baseLegal });
  const salvar = async () => {
    try { await api("/integracoes/nutri-ia", { metodo: "PUT", dados: { ativo: liga.checked, baseLegal: base.checked } }); toast(liga.checked ? "IA do profissional ligada." : "Configuração salva."); redesenhar(); }
    catch (e) { liga.checked = false; msg(aviso, e.message); }
  };
  liga.addEventListener("change", salvar); base.addEventListener("change", () => { if (!base.checked) liga.checked = false; salvar(); });
  return card("IA do profissional (plano, consulta e materiais)", "ia", h("div", { class: "ig-est" }, aviso,
    a.ativo && !a.faltando.length ? etq("Ligada para os profissionais", "etq-verde") : etq("Desligada", "etq-cinza"),
    faltam(a.faltando),
    h("label", { class: "check" }, base, h("span", {}, "A clínica avaliou a base legal (LGPD) e o contrato com o provedor de IA (Anthropic) para enviar dados de saúde dos pacientes, sem nome nem contato.")),
    h("label", { class: "check" }, liga, h("span", {}, "Ligar a IA de apoio ao profissional")),
    h("p", { class: "rot" }, `Modelo: ${a.modelo}. A IA só sugere: o profissional revisa e salva. Não usa registros de psicanálise. Limite de 60 pedidos por profissional por dia.`)));
}
async function abaConversas(redesenhar) {
  const d = await api("/integracoes/conversas" + (EST.conv ? "?estado=" + EST.conv : ""));
  const a = d.assistente, aviso = h("div");
  const liga = h("input", { type: "checkbox", checked: a.ativo }), base = h("input", { type: "checkbox", checked: a.baseLegal });
  const salvar = async () => {
    try { await api("/integracoes/assistente", { metodo: "PUT", dados: { ativo: liga.checked, baseLegal: base.checked } }); toast(liga.checked ? "Corpus Assistente ligado." : "Configuração salva."); redesenhar(); }
    catch (e) { liga.checked = false; msg(aviso, e.message); }
  };
  liga.addEventListener("change", salvar); base.addEventListener("change", () => { if (!base.checked) liga.checked = false; salvar(); });
  const assistente = card("Corpus Assistente", "zap", h("div", { class: "ig-est" }, aviso,
    a.ativo ? etq("Ligado: responde e agenda pelo WhatsApp", "etq-verde") : etq("Desligado: as mensagens ficam para a equipe", "etq-cinza"),
    faltam(a.faltando), !a.whatsapp ? h("p", { class: "ig-falta" }, ic("info"), "Precisa do WhatsApp Business configurado.") : null,
    h("label", { class: "check" }, base, h("span", {}, "A clínica avaliou a base legal (LGPD) e o contrato com o provedor de IA (Anthropic) para tratar as mensagens dos pacientes.")),
    h("label", { class: "check" }, liga, h("span", {}, "Ligar o Corpus Assistente")),
    h("p", { class: "rot" }, `Modelo: ${a.modelo}. O assistente só usa dados do sistema (endereço, profissionais, serviços, horários livres) e nunca diagnostica, prescreve ou interpreta exames. Agendamentos só são gravados quando o paciente responde SIM. Dúvidas de saúde vão para a equipe.`)));
  const filtros = h("div", { class: "seg seg-sm mb", role: "tablist" }, [["", `Todas`], ["aberta", `Com o assistente (${d.contagem.aberta})`], ["aguardando", `Aguardando paciente (${d.contagem.aguardando})`], ["humano", `Com a equipe (${d.contagem.humano})`], ["resolvida", `Resolvidas (${d.contagem.resolvida})`]]
    .map(([v, r]) => h("button", { role: "tab", "aria-pressed": String(EST.conv === v), onclick: () => { EST.conv = v; redesenhar(); } }, r)));
  const lista = d.conversas.length ? h("ul", { class: "lista ig-convs" }, d.conversas.map(c => h("li", {}, h("button", { class: "item ig-conv" + (c.naoLidas ? " branco" : ""), onclick: () => abrirConversa(c.id, redesenhar) },
    h("span", { class: "av" }, (c.nome || "?").slice(0, 1).toUpperCase()),
    h("div", { class: "corpo" }, h("b", {}, c.nome, c.cadastrado ? null : h("small", {}, " · sem cadastro")),
      h("span", { class: "meta" }, c.ultima ? `${c.ultima.direcao === "in" ? "" : "Você: "}${c.ultima.texto}` : "", c.ultima ? h("span", {}, dataHoraBR(c.ultima.em)) : null)),
    h("div", { class: "ig-conv-dir" }, etq(...ESTADO_CONV[c.estado]), c.naoLidas ? h("span", { class: "ig-badge", "aria-label": `${c.naoLidas} não lidas` }, String(c.naoLidas)) : null)))))
    : vazio("chat", "Nenhuma conversa por aqui", "As mensagens que os pacientes mandam para o WhatsApp da clínica aparecem nesta lista.");
  const [fotoIA, nutriIA] = await Promise.all([cardFotoIA(redesenhar).catch(() => null), cardNutriIA(redesenhar).catch(() => null)]);
  return h("div", { class: "ig-pilha" }, assistente, nutriIA, fotoIA,
    h("section", { class: "card" }, h("div", { class: "card-t" }, ic("chat"), h("h3", {}, "Conversas do WhatsApp"),
      h("div", { class: "acao" }, h("small", { class: "rot" }, `${d.contagem.naoLidas} não lida(s)${d.tempoMedioMin != null ? ` · resposta média em ${String(d.tempoMedioMin).replace(".", ",")} min` : ""}`))), filtros, lista));
}

async function abrirConversa(id, redesenhar) {
  const corpo = h("div", { class: "ig-chat-wrap" });
  let m;
  const montar = async () => {
    let d; try { d = await api(`/integracoes/conversas/${id}`); } catch (e) { corpo.replaceChildren(h("p", { class: "rot" }, e.message)); return; }
    const c = d.conversa, aviso = h("div");
    const acao = (rot, ico, caminho, ok) => h("button", { class: "bt bt-sec bt-sm", onclick: async e => { try { await enviando(e.currentTarget, () => api(`/integracoes/conversas/${id}/${caminho}`, { metodo: "POST", dados: {} })); toast(ok); montar(); redesenhar(); } catch (err) { msg(aviso, err.message); } } }, ic(ico), rot);
    const chat = h("div", { class: "ig-chat", role: "log" }, d.mensagens.map(x => h("div", { class: "ig-bal " + (x.direcao === "in" ? "in" : "out") + (x.tipo === "assistente" ? " robo" : "") },
      x.direcao === "out" ? h("small", {}, x.tipo === "assistente" ? "Corpus Assistente" : x.tipo === "equipe" ? "Equipe" : x.tipo === "resposta" ? "Resposta automática" : "Mensagem automática") : null,
      h("p", {}, x.texto || "[sem texto]"), h("small", {}, dataHoraBR(x.em), x.situacao === "falhou" ? " · falhou" : ""))));
    const caixa = h("textarea", { name: "texto", rows: 2, maxlength: 1500, placeholder: d.janelaAberta ? "Escreva a resposta" : "Janela de 24 h fechada: só modelos aprovados podem ser enviados", disabled: !d.janelaAberta });
    const f = h("form", { class: "ig-resp" }, caixa, h("button", { class: "bt bt-pri", type: "submit", disabled: !d.janelaAberta }, "Enviar"));
    f.addEventListener("submit", async e => { e.preventDefault(); if (!caixa.value.trim()) return;
      try { await enviando(f.querySelector("[type=submit]"), () => api(`/integracoes/conversas/${id}/responder`, { metodo: "POST", dados: { texto: caixa.value } })); caixa.value = ""; toast("Mensagem enviada."); setTimeout(montar, 900); redesenhar(); } catch (err) { msg(aviso, err.message); } });
    corpo.replaceChildren(aviso,
      h("div", { class: "ig-chat-cab" }, h("div", {}, h("b", {}, c.nome), h("small", {}, telBR(c.telefone.replace(/^55/, "")))), etq(...ESTADO_CONV[c.estado]),
        c.proposta ? etq("Proposta de horário aguardando SIM", "etq-amar") : null),
      chat,
      h("div", { class: "acoes-linha" },
        c.robo ? acao("Assumir atendimento", "user", "assumir", "Você assumiu a conversa. O assistente fica em pausa.") : acao("Devolver ao assistente", "zap", "devolver", "Conversa devolvida ao assistente."),
        c.estado !== "resolvida" ? acao("Marcar como resolvida", "ok", "resolver", "Conversa resolvida.") : null),
      f, h("small", { class: "rot" }, "Ao responder por aqui, você assume a conversa e o assistente para de responder nela."));
    chat.scrollTop = chat.scrollHeight;
  };
  m = modal("Conversa no WhatsApp", null, corpo, { largo: true, aoFechar: redesenhar });
  await montar();
}

async function abaMensagens(redesenhar) {
  const d = await api("/integracoes/mensagens?filtro=" + EST.filtro);
  const filtros = h("div", { class: "seg seg-sm mb", role: "tablist" }, [["todas", "Todas"], ["enviadas", `Enviadas (${d.contagem.enviadas})`], ["recebidas", `Recebidas (${d.contagem.recebidas})`], ["falhas", `Falhas (${d.contagem.falhas})`]]
    .map(([v, r]) => h("button", { role: "tab", "aria-pressed": String(EST.filtro === v), onclick: () => { EST.filtro = v; redesenhar(); } }, r)));
  if (!d.mensagens.length) return h("section", { class: "card" }, filtros, vazio("chat", "Nenhuma mensagem por aqui", "Quando o WhatsApp estiver configurado, cada envio, resposta e falha aparece nesta lista."));
  return h("section", { class: "card" }, filtros, h("div", { class: "tab-wrap" }, h("table", { class: "tabela ig-tab" },
    h("thead", {}, h("tr", {}, ["Quando", "Paciente", "Mensagem", "Situação"].map(x => h("th", {}, x)))),
    h("tbody", {}, d.mensagens.map(m => h("tr", {},
      h("td", { class: "num" }, dataHoraBR(m.quando)),
      h("td", {}, h("div", {}, m.quem || "Sem cadastro"), h("small", {}, telBR(m.telefone.replace(/^55/, "")))),
      h("td", {}, h("div", {}, m.direcao === "in" ? "← " : "→ ", m.tipo, m.modelo ? h("small", {}, ` · modelo ${m.modelo}`) : null),
        m.texto ? h("small", { class: "ig-texto" }, m.texto) : null, m.consulta ? h("small", {}, `Consulta de ${m.consulta.data.split("-").reverse().join("/")} às ${m.consulta.hora}`) : null,
        m.erro ? h("small", { class: "ig-erro" }, m.erro) : null),
      h("td", {}, etq(m.rotulo, SIT_WA[m.situacao] || "etq-cinza"))))))));
}

async function abaAutomacoes(w) {
  const d = await api("/integracoes/whatsapp");
  const aviso = h("div");
  const linhas = d.automacoes.map(a => h("fieldset", { class: "ig-auto", dados: { id: a.id } },
    h("legend", {}, h("label", { class: "check" }, h("input", { type: "checkbox", name: a.id + ".ativo", checked: a.ativo }), h("span", {}, h("b", {}, a.nome), h("small", {}, " · " + a.quando)))),
    h("div", { class: "g3" },
      campo("Nome do modelo aprovado na Meta", h("input", { name: a.id + ".template", valor: a.template, placeholder: "ex.: corpus_" + a.id, maxlength: 512, autocomplete: "off", spellcheck: "false" })),
      campo("Idioma", h("input", { name: a.id + ".idioma", valor: a.idioma, maxlength: 6 })),
      h("label", { class: "check ig-bot" }, h("input", { type: "checkbox", name: a.id + ".botoes", checked: a.botoes }), h("span", {}, "Modelo com botões Confirmar e Remarcar"))),
    h("details", {}, h("summary", {}, "Texto sugerido para cadastrar na Meta"),
      h("p", { class: "ig-sug" }, a.sugestao),
      h("small", {}, "Variáveis, nesta ordem: ", a.variaveis.map((v, i) => `{{${i + 1}}} ${({ nome: "primeiro nome", servico: "serviço", profissional: "profissional", data: "data", hora: "hora", endereco: "endereço" })[v]}`).join(" · ")),
      a.botoes ? h("small", {}, "Botões de resposta rápida: \"Confirmar\" (1º) e \"Remarcar\" (2º).") : null)));
  const f = h("form", {}, aviso,
    h("p", { class: "rot" }, "Cada mensagem automática usa um modelo aprovado pela Meta (categoria Utilidade). Cadastre o texto sugerido no WhatsApp Manager, espere a aprovação e informe aqui o nome exato. Sem nome, a automação fica parada e aparece como \"não enviada\" na consulta."),
    linhas, h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("ok"), "Salvar automações")));
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const automacoes = {};
    for (const fs of f.querySelectorAll(".ig-auto")) {
      const id = fs.dataset.id, q = n => fs.querySelector(`[name="${id}.${n}"]`);
      automacoes[id] = { ativo: q("ativo").checked, template: q("template").value.trim(), idioma: q("idioma").value.trim(), botoes: q("botoes").checked };
    }
    try { await enviando(f.querySelector("[type=submit]"), () => api("/integracoes/whatsapp", { metodo: "PUT", dados: { automacoes } })); toast("Automações salvas."); }
    catch (err) { msg(aviso, err.message); }
  });
  // teste da conexão
  const avisoT = h("div");
  const ft = h("form", { class: "ig-teste" }, avisoT,
    h("div", { class: "g3" }, campo("Número com DDD", h("input", { name: "telefone", inputmode: "tel", required: true, placeholder: "31 99999-9999" })),
      campo("Modelo (vazio = hello_world da Meta)", h("input", { name: "modelo", placeholder: "hello_world", autocomplete: "off" })),
      h("div", { class: "campo" }, h("span", {}, " "), h("button", { class: "bt bt-sec", type: "submit", disabled: !w.configurado }, ic("zap"), "Enviar teste"))),
    !w.configurado ? h("small", {}, "Disponível depois de cadastrar os segredos do WhatsApp.") : null);
  ft.addEventListener("submit", async e => {
    e.preventDefault(); const v = valores(ft);
    try { const r = await enviando(ft.querySelector("[type=submit]"), () => api("/integracoes/whatsapp/teste", { metodo: "POST", dados: { telefone: v.telefone.replace(/\D/g, ""), modelo: v.modelo } })); msg(avisoT, r.mensagem, "ok"); }
    catch (err) { msg(avisoT, err.message); }
  });
  return h("div", { class: "ig-pilha" }, card("Automações do WhatsApp", "zap", f), card("Testar a conexão", "chat", ft));
}

async function abaFalhas(redesenhar) {
  const { tarefasFalhas } = await api("/integracoes/mensagens?filtro=falhas");
  if (!tarefasFalhas.length) return h("section", { class: "card" }, vazio("ok", "Nenhuma falha na fila", "Mensagens, convites e sincronizações que falharem de vez aparecem aqui para reprocessar."));
  const NOME = { confirmacao: "Confirmação", reagendamento: "Aviso de remarcação", lembrete_24h: "Lembrete 24 h", lembrete_dia: "Lembrete do dia", cancelamento: "Aviso de cancelamento", pos_consulta: "Pós-consulta", convite_email: "Convite por e-mail", google_sync: "Google Agenda", wa_texto: "Resposta no WhatsApp" };
  return h("section", { class: "card" }, h("p", { class: "rot" }, "Reprocessar só repete a tarefa se a consulta continuar igual. Se a consulta mudou, a tarefa é descartada sem enviar."),
    h("div", { class: "tab-wrap" }, h("table", { class: "tabela" },
      h("thead", {}, h("tr", {}, ["Quando", "Tarefa", "Erro", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, tarefasFalhas.map(t => h("tr", {}, h("td", { class: "num" }, dataHoraBR(t.updated_at)), h("td", {}, NOME[t.kind] || t.kind, h("small", {}, ` · ${t.attempts} tentativa(s)`)),
        h("td", {}, h("small", { class: "ig-erro" }, t.last_error || "")),
        h("td", {}, h("button", { class: "bt bt-sec bt-sm", onclick: async e => {
          try { await enviando(e.currentTarget, () => api(`/agenda/tarefas/${t.id}/reprocessar`, { metodo: "POST", dados: {} })); toast("Tarefa de volta na fila."); redesenhar(); } catch (err) { toast(err.message, true); }
        } }, ic("subir"), "Reprocessar"))))))));
}

// ================================================================== PROFISSIONAL: Google Agenda
export async function cardGoogleProf() {
  const box = h("div");
  const montar = async () => {
    let d; try { d = await api("/integracoes/google"); } catch (e) { box.replaceChildren(h("p", { class: "rot" }, e.message)); return; }
    const aviso = h("div");
    const ret = (location.hash.match(/^#perfil\/google-(ok|erro)(?:-([a-z]+))?$/) || []);
    if (ret[1] === "ok") msg(aviso, "Google Agenda conectada. Suas consultas vão aparecer lá em instantes.", "ok");
    else if (ret[1] === "erro") msg(aviso, { recusado: "A conexão foi cancelada no Google.", expirado: "O pedido de conexão expirou. Tente de novo.", permissao: "É preciso permitir o acesso aos eventos da agenda." }[ret[2]] || "Não foi possível conectar. Tente de novo.");
    if (ret[1]) history.replaceState(null, "", location.pathname + "#perfil");
    const conectar = h("button", { class: "bt bt-pri bt-sm", disabled: !d.configurado, onclick: async e => {
      try { const r = await enviando(e.currentTarget, () => api("/integracoes/google/conectar", { metodo: "POST", dados: {} })); location.href = r.url; } catch (err) { msg(aviso, err.message); }
    } }, ic("link"), d.conta ? "Conectar de novo" : "Conectar Google Agenda");
    const c = d.conta;
    box.replaceChildren(aviso,
      c?.status === "ativo"
        ? h("div", {}, h("p", {}, etq("Conectada", "etq-verde"), " ", c.email || ""),
            h("p", { class: "rot" }, `As consultas da clínica entram na sua agenda só com o serviço e o primeiro nome do paciente. Seus compromissos pessoais bloqueiam o horário no sistema (${d.ocupados} no momento), sem mostrar o título. ${c.ultimaLeitura ? "Última leitura: " + dataHoraBR(c.ultimaLeitura) + "." : ""}`),
            c.erro ? h("p", { class: "ig-erro" }, c.erro) : null,
            h("div", { class: "acoes-linha" },
              h("button", { class: "bt bt-sec bt-sm", onclick: async e => { try { const r = await enviando(e.currentTarget, () => api("/integracoes/google/sincronizar", { metodo: "POST", dados: {} })); toast(`Agenda lida: ${r.ocupados} compromisso(s) ocupando horário.`); montar(); } catch (err) { msg(aviso, err.message); } } }, ic("hist"), "Sincronizar agora"),
              h("button", { class: "bt bt-sec bt-sm", onclick: async e => { try { await enviando(e.currentTarget, () => api("/integracoes/google/desconectar", { metodo: "POST", dados: {} })); toast("Google Agenda desconectada."); montar(); } catch (err) { msg(aviso, err.message); } } }, ic("x"), "Desconectar")))
        : h("div", {}, c?.status === "revogado" ? h("p", {}, etq("Acesso revogado no Google", "etq-alerta")) : null,
            h("p", { class: "rot" }, d.configurado ? "Conecte sua conta Google para ver as consultas da clínica na sua agenda e evitar marcações em cima dos seus compromissos. A agenda oficial continua sendo a do sistema." : "A clínica ainda não configurou a integração com o Google. Enquanto isso, use o link de assinatura (iCal) da sua agenda."),
            h("div", { class: "acoes-linha" }, conectar)));
  };
  await montar();
  return card("Google Agenda", "cal", box);
}

// ================================================================== PACIENTE: autorização do WhatsApp
export async function cardPrefsPaciente() {
  const box = h("div");
  let d; try { d = await api("/integracoes/preferencias"); } catch { return null; }
  const wa = h("input", { type: "checkbox", checked: d.whatsapp }), pos = h("input", { type: "checkbox", checked: d.posConsulta, disabled: !d.whatsapp });
  const salvar = async () => {
    pos.disabled = !wa.checked; if (!wa.checked) pos.checked = false;
    try { d = await api("/integracoes/preferencias", { metodo: "PUT", dados: { whatsapp: wa.checked, posConsulta: pos.checked } }); toast("Preferência salva."); }
    catch (e) { toast(e.message, true); wa.checked = d.whatsapp; pos.checked = d.posConsulta; }
  };
  wa.addEventListener("change", salvar); pos.addEventListener("change", salvar);
  box.append(
    h("label", { class: "check" }, wa, h("span", {}, "Receber pelo WhatsApp a confirmação e os lembretes das minhas consultas", d.telefone ? h("small", {}, ` (${telBR(d.telefone)})`) : null)),
    h("label", { class: "check" }, pos, h("span", {}, "Receber também uma mensagem depois da consulta")),
    h("p", { class: "rot" }, "As mensagens saem do WhatsApp oficial da Clínica Corpus e nunca trazem informações de saúde. Para parar a qualquer momento, desmarque aqui ou responda SAIR."),
    !d.telefone ? h("p", { class: "ig-falta" }, ic("info"), "Cadastre seu telefone em Meu perfil para receber as mensagens.") : null);
  return card("Avisos pelo WhatsApp", "chat", box);
}
