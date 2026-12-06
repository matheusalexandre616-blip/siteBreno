// CORPUS CONNECT · Gestão do consultório do profissional
// Financeiro com recibos (uso interno: valores nunca aparecem no site público), central de mensagens
// por WhatsApp (links prontos, um toque), agenda no Google (assinatura privada só leitura) e artes para redes sociais.
import { api, h, ic, dataBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, valores, vazio, esqueleto, cabecalho, card, kpi, telBR, primeiro, mesCurto } from "/clinica/portal/nucleo.js";
import { imprimir } from "/clinica/portal/nutri-ver.js";

let PROF = null;
export function configurarConsultorio(prof) { PROF = prof; }
const sair401 = e => { if (e.status === 401) location.replace("/clinica/profissional/login/?sessao=1"); };
const zap = (tel, texto) => { const d = String(tel || "").replace(/\D/g, ""); if (d.length < 10) return null; return `https://wa.me/${d.startsWith("55") && d.length > 11 ? d : "55" + d}?text=${encodeURIComponent(texto)}`; };
const real = v => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const FORMAS = { pix: "Pix", dinheiro: "Dinheiro", credito: "Cartão de crédito", debito: "Cartão de débito", plano: "Plano de saúde", outro: "Outro" };
let MEUS = null;
async function meusPacientes() { if (!MEUS) MEUS = (await api("/prof/pacientes")).pacientes || []; return MEUS; }

// ================================================================= FINANCEIRO
const FF = { per: "mes", tipo: "" };
export async function telaFinanceiro(el) {
  el.replaceChildren(esqueleto(3, 70));
  const h0 = hoje(), [y, mo] = h0.split("-").map(Number);
  const ini = (dy, dm) => new Date(Date.UTC(dy, dm - 1, 1)).toISOString().slice(0, 10), fim = (dy, dm) => new Date(Date.UTC(dy, dm, 0)).toISOString().slice(0, 10);
  const PER = { mes: ["Este mês", ini(y, mo), fim(y, mo)], anterior: ["Mês passado", ini(y, mo - 1), fim(y, mo - 1)], tri: ["Últimos 3 meses", ini(y, mo - 2), fim(y, mo)], ano: ["Este ano", `${y}-01-01`, `${y}-12-31`] };
  const [, de, ate] = PER[FF.per];
  const { lancamentos: todos } = await api(`/prof/financeiro?de=${de}&ate=${ate}`);
  const l = todos.filter(x => !FF.tipo || (FF.tipo === "pendente" ? x.status === "pendente" : x.tipo === FF.tipo));
  const soma = f => todos.filter(f).reduce((t, x) => t + x.valor, 0);
  const rec = soma(x => x.tipo === "receita" && x.status === "pago"), desp = soma(x => x.tipo === "despesa" && x.status === "pago"), pend = soma(x => x.tipo === "receita" && x.status === "pendente");
  const porForma = {}; todos.filter(x => x.tipo === "receita" && x.status === "pago").forEach(x => { porForma[x.forma] = (porForma[x.forma] || 0) + x.valor; });
  const maxF = Math.max(1, ...Object.values(porForma));
  const seg = (obj, chave, depois) => h("div", { class: "seg", role: "group" }, Object.entries(obj).map(([k, r]) => h("button", { type: "button", "aria-pressed": String(FF[chave] === k), onclick: () => { FF[chave] = k; depois(); } }, Array.isArray(r) ? r[0] : r)));
  el.replaceChildren(
    cabecalho("Financeiro", `${dataBR(de)} a ${dataBR(ate)} · só você vê. Valores de uso interno do consultório.`, h("button", { class: "bt bt-pri", onclick: () => lancamento(null, () => telaFinanceiro(el)) }, ic("mais"), "Novo lançamento")),
    h("div", { class: "filtros mb" }, seg(PER, "per", () => telaFinanceiro(el))),
    h("div", { class: "grade g-4 mb" }, kpi("Recebido", real(rec), "ok", "verde", `${todos.filter(x => x.tipo === "receita" && x.status === "pago").length} recebimento(s)`),
      kpi("A receber", real(pend), "relogio", pend ? "amar" : "", `${todos.filter(x => x.tipo === "receita" && x.status === "pendente").length} pendente(s)`),
      kpi("Despesas", real(desp), "alerta", "bege", `${todos.filter(x => x.tipo === "despesa").length} lançamento(s)`), kpi("Saldo", real(rec - desp), "grafico", "", "Recebido menos despesas pagas")),
    h("div", { class: "grade g-21 alinha-topo mb" },
      card("Lançamentos", "docs", h("div", {}, h("div", { class: "filtros" }, seg({ "": "Todos", receita: "Receitas", despesa: "Despesas", pendente: "A receber" }, "tipo", () => telaFinanceiro(el))),
        l.length ? h("ul", { class: "lista fin-lista" }, l.map(x => h("li", { class: "item branco" },
          h("span", { class: "fin-ic " + (x.tipo === "despesa" ? "desp" : "rec") }, ic(x.tipo === "despesa" ? "seta" : "mais")),
          h("button", { type: "button", class: "corpo item-bt", onclick: () => lancamento(x, () => telaFinanceiro(el)) }, h("b", {}, x.descricao), h("span", { class: "meta" }, h("span", {}, dataBR(x.data)), h("span", {}, FORMAS[x.forma] || x.forma), x.paciente ? h("span", {}, x.paciente) : null)),
          h("div", { class: "dir" }, h("b", { class: "fin-v " + (x.tipo === "despesa" ? "desp" : "rec") }, `${x.tipo === "despesa" ? "− " : ""}${real(x.valor)}`),
            x.status === "pendente" ? h("span", { class: "etq etq-amar" }, "A receber") : null,
            x.tipo === "receita" && x.status === "pago" ? h("button", { class: "bt bt-lin bt-xs", onclick: () => recibo(x) }, ic("baixar"), "Recibo") : null))))
          : vazio("docs", "Nenhum lançamento no período", "Registre consultas recebidas, pacotes e despesas do consultório."))),
      card("Recebido por forma de pagamento", "grafico", Object.keys(porForma).length ? h("ul", { class: "hbarras fin-barras" }, Object.entries(porForma).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
        const li = h("li", {}, h("span", {}, FORMAS[k] || k), h("i", {}, h("em")), h("b", {}, real(v))); li.querySelector("em").style.width = (v / maxF * 100) + "%"; return li; }))
        : vazio("grafico", "Sem recebimentos no período"))));
}
async function lancamento(x, depois) {
  const pacs = await meusPacientes().catch(() => []);
  const aviso = h("div");
  const f = h("form", {}, aviso,
    h("div", { class: "g2" }, campo("Tipo", h("select", { name: "tipo" }, h("option", { value: "receita", selected: x?.tipo !== "despesa" }, "Receita"), h("option", { value: "despesa", selected: x?.tipo === "despesa" }, "Despesa"))),
      campo("Data", h("input", { type: "date", name: "data", required: true, valor: x?.data || hoje() }))),
    campo("Descrição", h("input", { name: "descricao", required: true, maxlength: 200, valor: x?.descricao || "", placeholder: "Ex.: Consulta nutricional, retorno, aluguel da sala" })),
    h("div", { class: "g2" }, campo("Valor (R$)", h("input", { name: "valor", required: true, inputmode: "decimal", valor: x ? String(x.valor.toFixed(2)).replace(".", ",") : "", placeholder: "0,00" })),
      campo("Forma de pagamento", h("select", { name: "forma" }, Object.entries(FORMAS).map(([k, r]) => h("option", { value: k, selected: (x?.forma || "pix") === k }, r))))),
    h("div", { class: "g2" }, campo("Situação", h("select", { name: "status" }, h("option", { value: "pago", selected: x?.status !== "pendente" }, "Pago"), h("option", { value: "pendente", selected: x?.status === "pendente" }, "A receber"))),
      campo("Paciente (opcional)", h("select", { name: "paciente_id" }, h("option", { value: "" }, "Nenhum"), pacs.map(p => h("option", { value: p.id, selected: x?.paciente_id === p.id }, p.nome))))),
    h("div", { class: "modal-acoes" }, x ? h("button", { type: "button", class: "bt bt-perigo", onclick: async () => { if (!await confirmar("Remover lançamento?", `"${x.descricao}" sai do financeiro.`, "Remover", true)) return;
      try { await api(`/prof/financeiro/${x.id}/remover`, { metodo: "POST", dados: {} }); m.fechar(); toast("Lançamento removido."); depois(); } catch (e) { sair401(e); toast(e.message, true); } } }, "Remover") : null,
      h("button", { class: "bt bt-pri", type: "submit" }, "Salvar")));
  const m = modal(x ? "Editar lançamento" : "Novo lançamento", "Uso interno: só você vê estes valores.", f);
  f.addEventListener("submit", async e => { e.preventDefault(); const d = valores(f); if (!d.paciente_id) delete d.paciente_id;
    try { await enviando(f.querySelector("[type=submit]"), () => x ? api(`/prof/financeiro/${x.id}`, { metodo: "PUT", dados: d }) : api("/prof/financeiro", { metodo: "POST", dados: d }));
      m.fechar(); toast("Lançamento salvo."); depois(); } catch (err) { sair401(err); msg(aviso, err.message); } });
}
// valor por extenso para o recibo
function extenso(v) {
  const U = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  const C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  const ate999 = n => { if (n === 100) return "cem"; const c = Math.floor(n / 100), r = n % 100, p = []; if (c) p.push(C[c]); if (r) p.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? " e " + U[r % 10] : "")); return p.join(" e "); };
  const reais = Math.floor(v), cent = Math.round((v - reais) * 100), p = [];
  if (reais) { const mil = Math.floor(reais / 1000), r = reais % 1000; const t = [mil ? (mil === 1 ? "mil" : ate999(mil) + " mil") : "", r ? ate999(r) : ""].filter(Boolean); p.push(t.join(r && (r < 100 || r % 100 === 0) ? " e " : " ") + (reais === 1 ? " real" : " reais")); }
  if (cent) p.push(ate999(cent) + (cent === 1 ? " centavo" : " centavos"));
  return p.join(" e ") || "zero real";
}
function recibo(x) {
  const corpo = h("div", { class: "nv recibo" },
    h("p", { class: "recibo-v" }, real(x.valor)),
    h("p", {}, `Recebi${x.paciente ? ` de ${x.paciente}` : ""} a quantia de ${real(x.valor)} (${extenso(x.valor)}), referente a ${x.descricao.toLowerCase()}, paga em ${dataBR(x.data)} por ${(FORMAS[x.forma] || x.forma).toLowerCase()}.`),
    h("p", {}, "Para clareza, firmo o presente recibo."),
    h("p", { class: "nv-nota" }, "Clínica Corpus · Rua Doutor Chassim, 395, Centro, Sete Lagoas/MG"));
  imprimir({ titulo: "Recibo", paciente: x.paciente || "", profissional: PROF?.nome, registro: PROF?.registro, data: x.data, corpo });
}

// ================================================================= CENTRAL DE MENSAGENS (WhatsApp)
const ENVIADOS = "corpus-msg-enviadas";
const enviados = () => { try { return JSON.parse(localStorage.getItem(ENVIADOS) || "{}"); } catch { return {}; } };
const marcar = k => { const e = enviados(); e[k] = hoje(); for (const [kk, d] of Object.entries(e)) if (d < somaDias(hoje(), -40)) delete e[kk]; localStorage.setItem(ENVIADOS, JSON.stringify(e)); };
const MODELOS_MSG = {
  lembrete: (n, c) => `Olá, ${n}! Aqui é ${PROF?.nome || "a equipe"}, da Clínica Corpus. Passando para lembrar do seu atendimento (${c.servicoNome}) ${c.data === hoje(1) ? "amanhã" : "em " + dataBR(c.data)}, às ${c.hora}, na Rua Doutor Chassim, 395. Pode me confirmar? Qualquer imprevisto, é só avisar por aqui.`,
  aniversario: n => `Feliz aniversário, ${n}! Toda a equipe da Clínica Corpus deseja um novo ciclo cheio de saúde, energia e conquistas. Um abraço, ${PROF?.nome || "Clínica Corpus"}.`,
  retorno: n => `Olá, ${n}! Aqui é ${PROF?.nome || "a equipe"}, da Clínica Corpus. Faz um tempinho desde o nosso último encontro. Que tal agendarmos o seu retorno para continuarmos o acompanhamento?`,
  plano: n => `Olá, ${n}! Seu material da Clínica Corpus está disponível na sua área do paciente: ${location.origin}/clinica/paciente/`
};
export async function telaMensagens(el) {
  el.replaceChildren(esqueleto(3, 70));
  const amanha = hoje(1), daqui = somaDias(hoje(), 7);
  const [ag, rel] = await Promise.all([api(`/prof/agenda?de=${hoje()}&ate=${daqui}`), api(`/prof/relatorios?de=${somaDias(hoje(), -30)}&ate=${hoje()}`)]);
  const proximas = ag.consultas.filter(c => ["agendada", "confirmada"].includes(c.status) && c.data >= amanha);
  const E = enviados();
  const linha = (chave, titulo, meta, tel, texto) => {
    const z = zap(tel, texto), feito = E[chave];
    return h("li", { class: "item branco" + (feito ? " msg-feita" : "") }, h("div", { class: "corpo" }, h("b", {}, titulo), h("span", { class: "meta" }, meta, tel ? h("span", {}, telBR(tel)) : h("span", {}, "Sem celular cadastrado"))),
      h("div", { class: "dir" }, feito ? h("span", { class: "etq etq-verde" }, `Enviada ${dataBR(feito)}`) : null,
        h("button", { class: "bt bt-ghost bt-xs", onclick: () => modal("Mensagem", titulo, h("p", { class: "nv-texto" }, texto)) }, ic("olho"), "Ver"),
        z ? h("a", { class: "bt " + (feito ? "bt-lin" : "bt-pri") + " bt-xs", href: z, target: "_blank", rel: "noopener", onclick: () => { marcar(chave); setTimeout(() => telaMensagens(el), 400); } }, ic("zap"), feito ? "Enviar de novo" : "Enviar") : null));
  };
  const nomeDe = c => primeiro(c.paciente || "");
  el.replaceChildren(
    cabecalho("Mensagens", "Mensagens prontas para enviar pelo WhatsApp com um toque. O envio é feito pelo seu WhatsApp, e o sistema marca o que já foi enviado neste aparelho."),
    h("div", { class: "grade g-2 mb" },
      card("Lembretes de consulta", "cal", h("div", {}, h("p", { class: "rot mb" }, "Consultas dos próximos 7 dias. O ideal é lembrar na véspera."),
        proximas.length ? h("ul", { class: "lista" }, proximas.map(c => linha(`lem:${c.id}`, c.paciente || "Paciente", h("span", {}, `${c.data === amanha ? "Amanhã" : dataBR(c.data)} às ${c.hora} · ${c.servicoNome}`), c.telefone, MODELOS_MSG.lembrete(nomeDe(c), c))))
          : vazio("cal", "Nenhuma consulta nos próximos dias"))),
      card("Aniversariantes do mês", "coracao", rel.aniversariantes.length ? h("ul", { class: "lista" }, rel.aniversariantes.map(p => linha(`niver:${p.id}:${hoje().slice(0, 4)}`, p.nome, h("span", {}, `Dia ${p.dia}`), p.telefone, MODELOS_MSG.aniversario(primeiro(p.nome)))))
        : vazio("coracao", "Nenhum aniversariante este mês"))),
    card("Pacientes sem retorno marcado", "relogio", h("div", {}, h("p", { class: "rot mb" }, "Último atendimento há mais de 30 dias e nenhuma consulta futura."),
      rel.semRetorno.length ? h("ul", { class: "lista" }, rel.semRetorno.map(p => linha(`ret:${p.id}:${p.ultimo}`, p.nome, h("span", {}, `Último atendimento em ${dataBR(p.ultimo)}`), p.telefone, MODELOS_MSG.retorno(primeiro(p.nome)))))
        : vazio("ok", "Todos com retorno em dia"))),
    h("p", { class: "rot", style: null }, "O envio automático (sem tocar no botão) exige a API oficial do WhatsApp Business, com conta e custo próprios. Quando a clínica contratar, os mesmos textos podem ser disparados sozinhos."));
}

// ================================================================= AGENDA NO GOOGLE (assinatura iCal privada, só leitura)
export async function cartaoAgendaGoogle() {
  const corpo = h("div");
  const pinta = async () => {
    const { ativo } = await api("/prof/agenda/ical");
    const gerar = async ev => { try { const { token } = await enviando(ev.currentTarget, () => api("/prof/agenda/ical", { metodo: "POST", dados: {} })); mostrar(token); } catch (e) { sair401(e); toast(e.message, true); } };
    const mostrar = tok => {
      const url = `${location.origin}/clinica/api/portal/ical/${tok}.ics`;
      const inp = h("input", { readonly: true, valor: url, onfocus: e => e.target.select() });
      corpo.replaceChildren(h("p", { class: "msg msg-ok" }, ic("ok"), h("span", {}, "Link criado. Ele aparece só agora: copie e guarde.")),
        campo("Seu link privado da agenda", inp),
        h("div", { class: "acoes" }, h("button", { type: "button", class: "bt bt-pri", onclick: async () => { try { await navigator.clipboard.writeText(url); toast("Link copiado."); } catch { inp.select(); toast("Selecione e copie o link."); } } }, ic("copiar"), "Copiar link"),
          h("a", { class: "bt bt-lin", href: "https://calendar.google.com/calendar/u/0/r/settings/addbyurl", target: "_blank", rel: "noopener" }, ic("link"), "Abrir o Google Agenda")),
        passos());
    };
    const passos = () => h("ol", { class: "passos" }, h("li", {}, "No Google Agenda (computador), vá em Outras agendas, \"+\" e \"Do URL\"."), h("li", {}, "Cole o link e toque em Adicionar agenda."),
      h("li", {}, "Pronto: suas consultas aparecem no Google Agenda e no celular. O Google atualiza a cada algumas horas."));
    corpo.replaceChildren(h("p", { class: "rot mb" }, "Veja suas consultas do Corpus Connect no Google Agenda (ou no calendário do iPhone). É só leitura: as marcações continuam sendo feitas aqui. No evento aparece apenas o serviço e o primeiro nome do paciente."),
      ativo ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Você já tem um link ativo. Gerar um novo desativa o anterior.")) : null,
      h("div", { class: "acoes" }, h("button", { type: "button", class: "bt bt-pri", onclick: gerar }, ic("link"), ativo ? "Gerar novo link" : "Criar link da agenda"),
        ativo ? h("button", { type: "button", class: "bt bt-ghost", onclick: async () => { if (!await confirmar("Desativar link?", "O Google Agenda deixa de receber suas consultas.", "Desativar", true)) return; await api("/prof/agenda/ical/revogar", { metodo: "POST", dados: {} }); toast("Link desativado."); pinta(); } }, "Desativar link") : null));
  };
  pinta().catch(e => { sair401(e); corpo.replaceChildren(vazio("alerta", "Não foi possível carregar")); });
  return card("Agenda no Google", "cal", corpo);
}

// ================================================================= ARTES PARA REDES SOCIAIS
const FORMATOS = { post: ["Post 1080 × 1080", 1080, 1080], story: ["Story 1080 × 1920", 1080, 1920] };
const TEMAS = {
  azul: ["Azul Corpus", "#0A1F4D", "#1F5FD6", "#FFFFFF", "#8EC5FF"],
  claro: ["Claro", "#F5F8FE", "#EAF1FD", "#0A1F4D", "#1F5FD6"],
  bege: ["Bege", "#FCF8F1", "#F8F1E6", "#0A1F4D", "#B98C4E"]
};
const MODELOS_ARTE = [
  { nome: "Dica de nutrição", tag: "DICA DA NUTRI", titulo: "Beba água ao longo do dia", texto: "Deixe uma garrafa por perto e beba aos poucos. Sede também é sinal de que o corpo já precisa de água." },
  { nome: "Agenda aberta", tag: "AGENDA ABERTA", titulo: "Horários disponíveis para consulta", texto: "Agende pelo WhatsApp (31) 97169-4311 ou pelo site da Clínica Corpus." },
  { nome: "Receita", tag: "RECEITA SAUDÁVEL", titulo: "Panqueca de banana e aveia", texto: "1 banana amassada, 1 ovo e 2 colheres de sopa de aveia. Misture e doure dos dois lados em frigideira antiaderente." },
  { nome: "Frase", tag: "CLÍNICA CORPUS", titulo: "Constância vale mais que perfeição.", texto: "Pequenas escolhas, todos os dias, constroem grandes mudanças." },
  { nome: "Aviso", tag: "AVISO", titulo: "Funcionamento no feriado", texto: "Escreva aqui o aviso para os seus pacientes." }
];
export async function telaArtes(el) {
  const st = { formato: "post", tema: "azul", ...structuredClone(MODELOS_ARTE[0]), assinatura: `${PROF?.nome || ""}${PROF?.registro ? " · " + PROF.registro : ""}` };
  const cv = h("canvas", { class: "arte-cv", "aria-label": "Prévia da arte" });
  const logo = new Image(); logo.src = "/clinica/img/logo-corpus-branca.svg";
  const logoEsc = new Image(); logoEsc.src = "/clinica/img/logo-corpus.svg";
  const quebra = (ctx, t, larg) => { const out = []; for (const par of String(t).split("\n")) { let l = ""; for (const w of par.split(/\s+/)) { const tt = l ? l + " " + w : w; if (ctx.measureText(tt).width > larg && l) { out.push(l); l = w; } else l = tt; } out.push(l); } return out; };
  function desenhar() {
    const [, W, H] = FORMATOS[st.formato], [, fundo, fundo2, tx, dest] = TEMAS[st.tema];
    cv.width = W; cv.height = H; const c = cv.getContext("2d");
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, fundo); g.addColorStop(1, fundo2); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // formas decorativas próprias
    c.globalAlpha = .12; c.fillStyle = dest; c.beginPath(); c.arc(W * .92, H * .08, W * .38, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(W * .05, H * .97, W * .28, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    const M = 96; let yy = st.formato === "story" ? 260 : 150;
    const lg = st.tema === "azul" ? logo : logoEsc; if (lg.complete && lg.naturalWidth) { const lw = 260, lh = lw * (lg.naturalHeight / lg.naturalWidth); c.drawImage(lg, M, st.formato === "story" ? 120 : 70, lw, lh); yy += lh * .3; }
    c.fillStyle = dest; c.font = "700 30px Inter, system-ui, sans-serif"; c.fillText(st.tag.toUpperCase(), M, yy + 60);
    c.fillRect(M, yy + 84, 90, 6);
    c.fillStyle = tx; c.font = `800 ${st.formato === "story" ? 92 : 76}px Inter, system-ui, sans-serif`;
    let y = yy + 190; for (const l of quebra(c, st.titulo, W - M * 2)) { c.fillText(l, M, y); y += st.formato === "story" ? 106 : 88; }
    c.font = `400 ${st.formato === "story" ? 46 : 38}px Inter, system-ui, sans-serif`; c.globalAlpha = .88; y += 30;
    for (const l of quebra(c, st.texto, W - M * 2)) { c.fillText(l, M, y); y += st.formato === "story" ? 64 : 54; }
    c.globalAlpha = 1; c.font = "600 30px Inter, system-ui, sans-serif"; c.fillStyle = tx;
    c.fillText(st.assinatura, M, H - 110); c.globalAlpha = .7; c.font = "400 26px Inter, system-ui, sans-serif"; c.fillText("Clínica Corpus · Sete Lagoas/MG · @clinicacorpus7l", M, H - 66); c.globalAlpha = 1;
  }
  logo.onload = desenhar; logoEsc.onload = desenhar;
  const inp = (k, rot, max, area = false) => { const x = h(area ? "textarea" : "input", { maxlength: max, rows: area ? 4 : null }); x.value = st[k]; x.addEventListener("input", () => { st[k] = x.value; desenhar(); }); return campo(rot, x); };
  const form = h("div", { class: "arte-form" });
  const montaForm = () => form.replaceChildren(
    campo("Modelo", h("select", { onchange: e => { Object.assign(st, structuredClone(MODELOS_ARTE[Number(e.target.value)])); montaForm(); desenhar(); } }, MODELOS_ARTE.map((m, i) => h("option", { value: String(i), selected: m.nome === st.nome }, m.nome)))),
    h("div", { class: "g2" }, campo("Formato", h("select", { onchange: e => { st.formato = e.target.value; desenhar(); } }, Object.entries(FORMATOS).map(([k, [r]]) => h("option", { value: k, selected: st.formato === k }, r)))),
      campo("Cores", h("select", { onchange: e => { st.tema = e.target.value; desenhar(); } }, Object.entries(TEMAS).map(([k, [r]]) => h("option", { value: k, selected: st.tema === k }, r))))),
    inp("tag", "Chamada", 40), inp("titulo", "Título", 90, true), inp("texto", "Texto", 280, true), inp("assinatura", "Assinatura", 80),
    h("p", { class: "rot" }, "Siga as normas do seu conselho: sem promessas de resultado, sem antes e depois e sem preços."),
    h("button", { type: "button", class: "bt bt-pri", onclick: () => cv.toBlob(b => { const a = h("a", { href: URL.createObjectURL(b), download: `arte-corpus-${st.formato}.png` }); document.body.append(a); a.click(); a.remove(); }, "image/png") }, ic("baixar"), "Baixar imagem PNG"));
  montaForm();
  el.replaceChildren(cabecalho("Artes para redes sociais", "Modelos com a identidade da Clínica Corpus. Edite o texto, escolha o formato e baixe a imagem para postar."),
    h("div", { class: "arte" }, h("section", { class: "card" }, form), h("div", { class: "arte-prev" }, cv)));
  desenhar();
  if (document.fonts?.ready) document.fonts.ready.then(desenhar);
}
