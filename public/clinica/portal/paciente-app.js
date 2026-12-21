// CORPUS CONNECT · App do paciente (mobile-first): abas Hoje, Diário & Compras e Evolução, e a pré-consulta em etapas.
// Tudo vem do que os profissionais liberaram (plano, metas, avaliações, exames, materiais) e do que o próprio
// paciente registra (diário, água, check das refeições, lista de compras). Nada é inventado: sem dado liberado,
// a tela mostra o estado vazio e explica o que vai aparecer.
import { entradaTele } from "/clinica/portal/teleconsulta.js";
import { api, h, ic, dataBR, dataExtenso, numBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, vazio, grafico, etqStatus, primeiro } from "/clinica/portal/nucleo.js";
import { REFEICOES, totaisPlano, foraFaixa } from "/clinica/portal/nutri-ver.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { ALIMENTOS } from "/clinica/portal/alimentos.js";
import { telaDiario, novoRegistro, checkinMetas, responder, abrirItem } from "/clinica/portal/paciente-nutri.js";
import { metasDoPlano } from "/clinica/portal/diario-resumo.js";

const ATIVAS = ["agendada", "aguardando_confirmacao", "confirmada", "reagendamento_solicitado"];
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" });
const minutos = hm => { const [a, b] = String(hm || "").split(":").map(Number); return Number.isFinite(a) && Number.isFinite(b) ? a * 60 + b : null; };
const ml = v => `${Math.round(v).toLocaleString("pt-BR")} ml`;
const semAcento = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const f0 = v => String(Math.round(Number(v) || 0));
const ATRASO_MIN = 60; // depois do horário combinado + 1 hora sem registro, a refeição aparece como atrasada

// ================================================================== dados do dia
// refeições do plano que aparecem para o paciente (mesma regra do "Meu plano")
const refeicoesVisiveis = c => (c?.refeicoes || []).map((r, i) => ({ r, i })).filter(({ r }) => r.itens?.length || r.texto || r.subs || Object.values(r.porcoes || {}).some(Number));
export function statusRefeicoes(plano, diario, agoraHM = horaAgora(), dia = hoje()) {
  if (!plano) return [];
  const c = plano.conteudo || {}, doDia = diario.filter(x => x.data === dia);
  const lista = refeicoesVisiveis(c);
  const contaTipo = lista.reduce((o, { r }) => (o[r.tipo] = (o[r.tipo] || 0) + 1, o), {});
  const agora = minutos(agoraHM);
  return lista.map(({ r, i }) => {
    const ref = `${plano.id}:${i}`;
    const check = doDia.find(x => x.planoRef === ref);
    // registro feito pelo diário (com foto ou texto) na mesma refeição também conta, se o plano só tem uma refeição desse tipo
    const viaDiario = !check && contaTipo[r.tipo] === 1 ? doDia.find(x => !x.planoRef && x.refeicao === r.tipo && (x.texto || x.foto)) : null;
    const feito = check || viaDiario;
    const hm = minutos(r.hora);
    const status = feito ? "concluida" : hm != null && agora != null && agora > hm + ATRASO_MIN ? "atrasada" : "pendente";
    return { r, i, ref, status, registro: feito || null, viaCheck: Boolean(check) };
  });
}
export const ST_REF = { concluida: ["Concluída", "etq etq-verde"], pendente: ["Pendente", "etq"], atrasada: ["Atrasada", "etq etq-amar"] };
const aguaDoDia = (diario, dia = hoje()) => diario.filter(x => x.data === dia).reduce((t, x) => t + (x.agua || 0), 0);
const metaAgua = metas => { const l = Number(String(metas?.conteudo?.agua ?? "").replace(",", ".")); return l > 0 && l < 10 ? Math.round(l * 1000) : null; };

// ================================================================== HOJE
export async function telaHoje(el, ctx) {
  const [{ itens }, { diario }, { consultas }] = await Promise.all([api("/paciente/plano"), api("/paciente/diario"), api("/paciente/consultas").catch(() => ({ consultas: [] }))]);
  const plano = itens.find(i => i.tipo === "plano"), metas = itens.find(i => i.tipo === "metas");
  const pendentes = itens.filter(i => i.tipo === "questionario" && !i.conteudo?.respondidoEm);
  const refs = statusRefeicoes(plano, diario);
  const feitas = refs.filter(x => x.status === "concluida").length;
  const meta = metaAgua(metas) || (Number(plano?.conteudo?.metasDia?.agua) > 0 ? Math.round(Number(plano.conteudo.metasDia.agua)) : null);
  const presc = itens.filter(i => i.tipo === "prescricao").sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
  let agua = aguaDoDia(diario);
  const recarregar = () => telaHoje(el, ctx);
  const prox = consultas.filter(c => c.data >= hoje() && ATIVAS.includes(c.status)).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))[0];
  const hr = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" })) % 24;
  const saud = hr < 12 ? "Bom dia" : hr < 18 ? "Boa tarde" : "Boa noite";

  // ---- progresso diário (refeições + água)
  const pct = refs.length ? Math.round(feitas / refs.length * 100) : 0;
  const anel = anelProgresso(pct);
  const aguaTx = h("b", { class: "app-agua-n" });
  const aguaBarra = h("i");
  const pintaAgua = () => {
    aguaTx.replaceChildren(meta ? `${agua.toLocaleString("pt-BR")} / ${meta.toLocaleString("pt-BR")} ml` : ml(agua));
    aguaBarra.style.width = meta ? Math.min(100, agua / meta * 100) + "%" : "0%";
  };
  pintaAgua();
  const somarAgua = q => async ev => {
    const bt = ev.currentTarget; agua += q; pintaAgua();
    try { await enviando(bt, () => api("/paciente/diario", { metodo: "POST", dados: { data: hoje(), hora: horaAgora(), refeicao: "outro", agua: q } })); toast(`+${q} ml registrados.`); }
    catch (e) { agua -= q; pintaAgua(); toast(e.message, true); }
  };
  const progresso = h("section", { class: "card app-progresso" },
    h("div", { class: "app-prog-ref" }, anel,
      h("div", {}, h("small", {}, "Refeições de hoje"), h("b", {}, refs.length ? `${feitas} de ${refs.length}` : "Sem plano liberado"),
        h("span", { class: "meta" }, refs.length ? (feitas === refs.length ? "Todas registradas hoje." : "Toque em uma refeição para registrar.") : "O plano aparece aqui quando o profissional liberar."))),
    h("div", { class: "app-agua" },
      h("div", { class: "app-agua-t" }, h("span", { class: "app-gota", "aria-hidden": "true" }, gota()), h("div", {}, h("small", {}, meta ? "Água · meta do seu profissional" : "Água hoje"), aguaTx)),
      meta ? h("div", { class: "app-barra", role: "progressbar", "aria-label": "Água do dia", "aria-valuemin": "0", "aria-valuemax": String(meta), "aria-valuenow": String(agua) }, aguaBarra) : null,
      h("div", { class: "app-agua-bts" }, [250, 500].map(q => h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: somarAgua(q) }, `+${q} ml`))),
      meta ? null : h("p", { class: "rot" }, "Sem meta de água definida. Ela aparece aqui quando o profissional combinar com você.")));

  // ---- próxima consulta e pré-consulta
  const proxEl = prox ? h("section", { class: "card app-prox" + (prox.tele && !prox.tele.encerrada ? " com-video" : "") },
    h("div", { class: "app-prox-d" }, h("small", {}, new Date(prox.data + "T12:00:00").toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")), h("b", {}, prox.data.slice(8))),
    h("div", { class: "app-prox-tx" }, h("b", {}, `${prox.servico} · ${prox.hora}`), h("span", { class: "meta" }, `${prox.profissional} · ${prox.data === hoje() ? "hoje" : dataExtenso(prox.data)}`)),
    entradaTele(prox, "bt-sm"),
    prox.preConsulta ? h("span", { class: "etq etq-verde sem-ponto" }, "Pré-consulta enviada")
      : h("button", { type: "button", class: "bt bt-pri bt-sm", onclick: () => preConsultaFluxo(prox, recarregar) }, ic("clipboard"), "Pré-consulta")) : null;

  // ---- refeições
  const listaRefs = refs.length ? h("ul", { class: "app-refs" }, refs.map(x => itemRefeicao(x, plano, recarregar, ctx))) :
    h("section", { class: "card" }, vazio("clipboard", "Seu plano ainda não foi liberado", "Depois da consulta, as refeições do dia aparecem aqui com horário, quantidades e substituições.",
      h("button", { class: "bt bt-sec bt-sm", onclick: () => novoRegistro(recarregar) }, ic("mais"), "Registrar uma refeição no diário")));

  el.replaceChildren(
    h("div", { class: "app-topo" }, h("p", { class: "tag" }, dataExtenso(hoje())), h("h2", {}, `${saud}, ${primeiro(ctx?.EU?.nome || "")}`)),
    progresso,
    resumoAcompanhamento(itens, plano, diario),
    proxEl,
    pendentes.length ? h("button", { type: "button", class: "app-aviso", onclick: () => responder(pendentes[0], recarregar) }, ic("chat"),
      h("span", {}, h("b", {}, pendentes.length === 1 ? "1 questionário para responder" : `${pendentes.length} questionários para responder`), h("small", {}, pendentes[0].titulo)), ic("setad")) : null,
    h("div", { class: "app-sec-t" }, h("h3", {}, "Plano de hoje"), plano ? h("a", { href: "#plano", class: "bt bt-ghost bt-xs" }, "Plano completo", ic("setad")) : null),
    listaRefs,
    metas ? checkinMetas(metas, recarregar) : null,
    presc ? checkinSuplementos(presc, recarregar) : null,
    h("p", { class: "rot app-rodape" }, "Siga as orientações do seu profissional. Em caso de dúvida ou mal-estar, fale com a clínica."));
}

// painel do acompanhamento: última avaliação liberada, meta de energia do plano e adesão da semana
function resumoAcompanhamento(itens, plano, diario) {
  const av = itens.filter(i => i.tipo === "avaliacao").sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
  const m = av?.conteudo?.medidas || {}, gord = C.n(m.bio_gordura) ?? C.n(av?.conteudo?.resultados?.gordura);
  const kcal = plano && plano.conteudo?.kcalPaciente !== false ? metasDoPlano(plano.conteudo).kcal : null;
  let ades = null;
  if (plano) {
    const n = refeicoesVisiveis(plano.conteudo).length;
    const feitas = Array.from({ length: 7 }, (_, k) => somaDias(hoje(), k - 6)).reduce((t, dia) => t + statusRefeicoes(plano, diario, "23:59", dia).filter(x => x.status === "concluida").length, 0);
    if (n) ades = [feitas, n * 7];
  }
  const kp = (rot, v, sub) => h("div", { class: "app-res-k" }, h("small", {}, rot), h("b", {}, v), sub ? h("span", {}, sub) : null);
  const ks = [
    av && C.n(m.peso) ? kp("Última avaliação", `${numBR(C.arred(C.n(m.peso), 1))} kg`, [gord != null ? `${numBR(C.arred(gord, 1))}% de gordura` : "", dataBR(av.data)].filter(Boolean).join(" · ")) : null,
    kcal ? kp("Meta de energia", `${numBR(Math.round(kcal))} kcal`, "por dia, no seu plano") : null,
    ades ? kp("Plano na semana", `${Math.round(ades[0] / ades[1] * 100)}%`, `${ades[0]} de ${ades[1]} refeições marcadas`) : null].filter(Boolean);
  return ks.length ? h("section", { class: "card app-res" }, ks) : null;
}
// suplementos da prescrição liberada: check do dia, com os últimos 7 dias
function checkinSuplementos(p, recarregar) {
  const c = p.conteudo || {}, lista = (c.itens || []).map((x, i) => [x, i]).filter(([x]) => x.nome);
  if (!lista.length) return null;
  const dias = Array.from({ length: 7 }, (_, k) => somaDias(hoje(), k - 6));
  const feitoEm = (dia, i) => Boolean(c.checkins?.[dia]?.[i]);
  return h("section", { class: "card mb metas-hoje" }, h("div", { class: "card-t" }, ic("ok"), h("h3", {}, "Suplementos de hoje")),
    h("p", { class: "rot mb" }, "Marque o que você já tomou hoje, como combinado com o seu profissional."),
    h("ul", { class: "lista" }, lista.map(([x, i]) => h("li", { class: "item branco meta-ck" },
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: feitoEm(hoje(), i), onchange: async ev => {
        const cb = ev.currentTarget; cb.disabled = true;
        try { await api(`/paciente/plano/${p.id}/checkin`, { metodo: "POST", dados: { data: hoje(), indice: i, feito: cb.checked } }); toast(cb.checked ? "Anotado." : "Desmarcado."); recarregar(); }
        catch (e) { cb.checked = !cb.checked; cb.disabled = false; toast(e.message, true); } } }), h("span", {}, h("b", {}, x.nome), [x.dose, x.posologia].filter(Boolean).length ? [h("br"), h("small", { class: "rot" }, [x.dose, x.posologia].filter(Boolean).join(" · "))] : null)),
      h("div", { class: "semana", "aria-label": "Últimos 7 dias" }, dias.map(d => h("i", { class: feitoEm(d, i) ? "on" : "", title: dataBR(d) })))))));
}

function itemRefeicao(x, plano, recarregar, ctx) {
  const { r, status } = x;
  const c = plano.conteudo || {};
  const { porRefeicao } = totaisPlano(c);
  const mostraKcal = c.modo !== "qualitativo" && c.kcalPaciente !== false && porRefeicao[x.i]?.kcal;
  const t = porRefeicao[x.i] || {};
  const nome = r.nome || REFEICOES[r.tipo] || "Refeição";
  const [rot, cls] = ST_REF[status];
  const marcar = h("button", { type: "button", class: "app-ck" + (status === "concluida" ? " on" : ""), "aria-pressed": String(status === "concluida"),
    "aria-label": status === "concluida" ? `Desmarcar ${nome}` : `Marcar ${nome} como feita`, onclick: ev => { ev.stopPropagation(); alternar(x, plano, recarregar); } }, ic("ok"));
  return h("li", { class: "app-ref st-" + status },
    marcar,
    h("button", { type: "button", class: "app-ref-bt", onclick: () => detalheRefeicao(x, plano, recarregar, ctx) },
      h("span", { class: "app-ref-h" }, r.hora || "–"),
      h("span", { class: "app-ref-tx" }, h("span", { class: "app-ref-l1" }, h("b", {}, nome), h("span", { class: cls }, rot)),
        h("small", {}, mostraKcal ? `${f0(t.kcal)} kcal · P ${f0(t.ptn)} g · C ${f0(t.cho)} g · G ${f0(t.lip)} g` : resumoItens(r))),
      ic("setad")));
}
// quantidade: medida caseira em cima, gramas embaixo
const qtd = (med, g) => h("em", { class: "app-qtd" }, med ? h("span", {}, med) : null, g ? h("small", {}, `${numBR(g)} g`) : null);
const resumoItens = r => (r.itens || []).map(i => i.nome).slice(0, 3).join(", ") + ((r.itens || []).length > 3 ? "…" : "") || (r.texto || "").slice(0, 60);

// toggle: marca a refeição como feita (registro simples no diário) ou desfaz o check
async function alternar(x, plano, recarregar) {
  try {
    if (x.status === "concluida") {
      if (!x.viaCheck) return toast("Esta refeição foi registrada pelo diário. Para apagar, abra Diário & Compras.");
      await api(`/paciente/diario/${x.registro.id}/remover`, { metodo: "POST", dados: {} });
      toast("Check desfeito.");
    } else {
      await api("/paciente/diario", { metodo: "POST", dados: { data: hoje(), hora: horaAgora(), refeicao: REFEICOES[x.r.tipo] ? x.r.tipo : "outro", planoRef: x.ref } });
      toast("Boa! Refeição marcada como feita.");
    }
    recarregar();
  } catch (e) { toast(e.message, true); }
}

function detalheRefeicao(x, plano, recarregar, ctx) {
  const { r } = x, c = plano.conteudo || {};
  const nome = r.nome || REFEICOES[r.tipo] || "Refeição";
  const { porRefeicao } = totaisPlano(c);
  const t = porRefeicao[x.i] || {};
  const mostraKcal = c.modo !== "qualitativo" && c.kcalPaciente !== false && t.kcal;
  // substituições liberadas: texto da refeição e, no método por equivalentes, a lista de trocas do grupo
  const gruposEq = c.modo === "equivalentes" ? Object.entries(r.porcoes || {}).filter(([, n]) => Number(n)).map(([g, n]) => [g, Number(n)]) : [];
  const temSubs = Boolean(r.subs) || gruposEq.some(([g]) => trocasDoGrupo(c, g).length);
  const [rot, cls] = ST_REF[x.status];
  const corpo = h("div", { class: "app-det" },
    h("div", { class: "app-det-st" }, h("span", { class: cls }, rot), r.hora ? h("span", { class: "meta" }, ic("relogio"), r.hora) : null,
      mostraKcal ? h("span", { class: "meta" }, `${f0(t.kcal)} kcal · P ${f0(t.ptn)} g · C ${f0(t.cho)} g · G ${f0(t.lip)} g`) : null),
    r.itens?.length ? h("ul", { class: "app-det-itens" }, r.itens.map(it => h("li", {}, h("span", {}, it.nome), qtd(it.med, it.g)))) : null,
    c.modo === "equivalentes" && r.porcoes ? h("ul", { class: "app-det-itens" }, Object.entries(r.porcoes).filter(([, n]) => Number(n)).map(([g, n]) =>
      h("li", {}, h("span", {}, C.EQUIV[g]?.[0] || g), h("em", {}, `${numBR(n)} porç${Number(n) === 1 ? "ão" : "ões"}`)))) : null,
    r.texto ? h("p", { class: "app-det-tx" }, r.texto) : null,
    x.registro && !x.viaCheck ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, `Registrada no diário${x.registro.hora ? " às " + x.registro.hora : ""}.`)) : null,
    h("div", { class: "app-det-acoes" },
      h("button", { type: "button", class: "bt bt-pri", onclick: () => { m.fechar(); novoRegistro(recarregar, { refeicao: REFEICOES[r.tipo] ? r.tipo : "outro", planoRef: x.ref, titulo: nome }); } }, ic("subir"), "Registrar com foto"),
      h("button", { type: "button", class: "bt " + (x.status === "concluida" ? "bt-lin" : "bt-ok"), onclick: () => { m.fechar(); alternar(x, plano, recarregar); } },
        ic("ok"), x.status === "concluida" ? (x.viaCheck ? "Desfazer check" : "Já registrada") : "Fiz esta refeição"),
      temSubs ? h("button", { type: "button", class: "bt bt-sec", onclick: () => substituir(r, c, gruposEq) }, ic("hist"), "Substituir alimento") : null),
    reacoes(plano, x.i, () => { m.fechar(); recarregar(); }));
  const m = modal(nome, "Quantidades do seu plano em medidas caseiras e gramas.", corpo, { largo: true });
}

// reações à refeição (o profissional vê): gostei, achei difícil, trocaria
const REACOES = [["gostei", "Gostei"], ["dificil", "Achei difícil"], ["trocaria", "Trocaria"]];
function reacoes(plano, idx, recarregar) {
  const atual = plano.conteudo.reacoes?.[idx] || "";
  return h("div", { class: "app-reac" }, h("small", {}, "Conte ao profissional o que achou"),
    h("div", { class: "reacoes", role: "group" }, REACOES.map(([k, rot]) => h("button", { type: "button", class: "chip", "aria-pressed": String(atual === k), onclick: async ev => {
      const nova = atual === k ? "" : k;
      try { await enviando(ev.currentTarget, () => api(`/paciente/plano/${plano.id}/reagir`, { metodo: "POST", dados: { refeicao: idx, reacao: nova } })); toast(nova ? "Obrigado! O profissional vai ver a sua opinião." : "Reação removida."); recarregar(); }
      catch (e) { toast(e.message, true); } } }, rot))));
}

// trocas de um grupo de equivalentes: a tabela gravada no plano pelo profissional (eqTab) ou a tabela padrão
function trocasDoGrupo(c, g) {
  if (c.eqTab?.grupos && c.eqTab.lista) return c.eqTab.grupos[g] ? c.eqTab.lista.filter(x => x.g === g).map(x => ({ nome: x.n, med: x.med || "", g: Number(x.gr) || null })) : [];
  if (!C.EQUIV[g] || !C.gramasEquivalentes) return [];
  return ALIMENTOS.filter(a => a.g === g && a.kcal > 5).slice(0, 14).map(a => { const gr = Math.max(5, Math.round(C.gramasEquivalentes(a, g) / 5) * 5); return { nome: a.n, med: a.m ? `${numBR(C.arred(gr / a.m[1], 1))} ${a.m[0]}` : "", g: gr }; });
}
const nomeGrupo = (c, g) => c.eqTab?.grupos?.[g]?.nome || C.EQUIV[g]?.[0] || g;
// substituições: só o que o profissional liberou (texto da refeição e lista de equivalentes do plano)
function substituir(r, c, gruposEq) {
  const blocos = gruposEq.map(([g, n]) => [g, n, trocasDoGrupo(c, g)]).filter(([, , l]) => l.length);
  const sel = h("div", { class: "app-subs" });
  const pinta = idx => {
    const [g, n, l] = blocos[idx];
    sel.replaceChildren(h("p", { class: "rot" }, `${nomeGrupo(c, g)}: ${numBR(n)} porç${n === 1 ? "ão" : "ões"} nesta refeição. Cada opção abaixo vale 1 porção:`),
      h("ul", { class: "app-subs-l" }, l.map(o => h("li", {}, h("span", {}, o.nome), qtd(o.med, o.g)))));
  };
  const chips = blocos.length > 1 ? h("div", { class: "chips", role: "group", "aria-label": "Grupo" }, blocos.map(([g], i) => h("button", { type: "button", class: "chip", "aria-pressed": String(i === 0), onclick: ev => {
    chips.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", "false")); ev.currentTarget.setAttribute("aria-pressed", "true"); pinta(i); } }, nomeGrupo(c, g)))) : null;
  modal("Substituir alimento", "Trocas liberadas pelo seu profissional para esta refeição.", h("div", {},
    r.subs ? h("div", { class: "nv-subs mb" }, h("small", {}, "Substituições indicadas pelo profissional"), h("p", {}, r.subs)) : null,
    chips, blocos.length ? sel : null,
    h("p", { class: "rot" }, "Troque só dentro destas opções ou como combinado com o profissional. Na dúvida, pergunte pelo Chat.")), { largo: true });
  if (blocos.length) pinta(0);
}

function anelProgresso(pct) {
  const NS = "http://www.w3.org/2000/svg", R = 26, L = 2 * Math.PI * R;
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("class", "app-anel"); svg.setAttribute("aria-hidden", "true");
  const c1 = document.createElementNS(NS, "circle"), c2 = document.createElementNS(NS, "circle");
  for (const c of [c1, c2]) { c.setAttribute("cx", 32); c.setAttribute("cy", 32); c.setAttribute("r", R); c.setAttribute("fill", "none"); c.setAttribute("stroke-width", 7); }
  c1.setAttribute("class", "a-fundo"); c2.setAttribute("class", "a-valor"); c2.setAttribute("stroke-linecap", "round");
  c2.setAttribute("stroke-dasharray", `${L * pct / 100} ${L}`); c2.setAttribute("transform", "rotate(-90 32 32)");
  svg.append(c1, c2);
  return h("div", { class: "app-anel-w" }, svg, h("b", {}, `${pct}%`));
}
function gota() {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "i"); p.setAttribute("d", "M12 3c3.5 4.3 6 7.6 6 10.7A6 6 0 0 1 6 13.7C6 10.6 8.5 7.3 12 3z"); s.append(p); return s;
}

// ================================================================== DIÁRIO & COMPRAS
export async function telaDiarioCompras(el, args = []) {
  const aba = args[0] === "compras" ? "compras" : "diario";
  const corpo = h("div");
  const seg = h("div", { class: "app-seg", role: "tablist", "aria-label": "Diário e compras" },
    [["diario", "Diário fotográfico"], ["compras", "Lista de compras"]].map(([k, rot]) => h("a", { role: "tab", href: k === "diario" ? "#diario" : "#diario/compras", "aria-selected": String(aba === k) }, rot)));
  el.replaceChildren(seg, corpo);
  if (aba === "compras") await telaCompras(corpo); else await telaDiario(corpo, { compacto: true });
}

const CATS = [["hortifruti", "Hortifruti"], ["acougue", "Açougue e peixes"], ["laticinios", "Laticínios e ovos"], ["mercearia", "Mercearia e suplementos"]];
export function categoriaCompra(it) {
  const n = semAcento(it.nome);
  if (/\bovo|\bovos|clara de ovo/.test(n)) return "laticinios";
  if (/whey|suplement|creatina|albumina|colageno|capsula|multivitam/.test(n)) return "mercearia";
  if (/batata|mandioca|aipim|inhame|\bcara\b|abobora|cenoura|beterraba|mandioquinha|milho verde/.test(n)) return "hortifruti";
  const g = it.gr || ALIMENTOS.find(a => a.id === it.aid)?.g;
  if (g === "frutas" || g === "hortalicas") return "hortifruti";
  if (g === "carnes") return "acougue";
  if (g === "laticinios") return "laticinios";
  if (g) return "mercearia";
  if (/frango|carne|peixe|tilapia|salmao|atum|sardinha|patinho|alcatra|file|bife|lombo|porco|camarao|peru|merluza|acem|musculo/.test(n)) return "acougue";
  if (/leite|iogurte|queijo|requeijao|ricota|manteiga|coalhada|kefir|cottage/.test(n)) return "laticinios";
  if (/banana|maca|mamao|laranja|morango|uva|abacate|alface|tomate|legume|verdura|salada|brocolis|couve|espinafre|pepino|cebola|alho|abobrinha|chuchu|vagem|limao|melancia|melao|abacaxi|kiwi|manga|pera|goiaba|fruta|rucula|agriao/.test(n)) return "hortifruti";
  return "mercearia";
}
const chaveCompra = nome => semAcento(nome).replace(/[^a-z0-9 .,/()%-]/g, "").trim().slice(0, 80);
export function itensCompra(plano) {
  const c = plano?.conteudo || {}, dias = Number(c.compras?.dias) || 7, soma = new Map();
  for (const r of c.refeicoes || []) for (const it of r.itens || []) {
    if (!it.nome) continue;
    const k = chaveCompra(it.nome); if (!k) continue;
    const a = soma.get(k) || { chave: k, nome: it.nome, g: 0, cat: categoriaCompra(it) };
    a.g += (C.n(it.g) || 0) * dias; soma.set(k, a);
  }
  return { dias, itens: [...soma.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) };
}
const qtdCompra = g => !g ? "" : g >= 1000 ? `${numBR(C.arred(g / 1000, 1))} kg` : `${Math.round(g / 10) * 10 || Math.round(g)} g`;

async function telaCompras(el) {
  const [{ itens }, { compras }] = await Promise.all([api("/paciente/plano"), api("/paciente/compras")]);
  const plano = itens.find(i => i.tipo === "plano");
  const st = { plano: compras.plano, marcados: { ...compras.marcados }, extras: [...(compras.extras || [])] };
  if (plano && st.plano !== plano.id) { st.plano = plano.id; st.marcados = {}; } // plano novo: lista nova (os itens extras ficam)
  const { dias, itens: lista } = itensCompra(plano);
  let timer = null;
  const salvar = () => { clearTimeout(timer); timer = setTimeout(async () => { try { await api("/paciente/compras", { metodo: "PUT", dados: st }); } catch (e) { toast(e.message, true); } }, 400); };
  const area = h("div");
  const pinta = () => {
    const total = lista.length + st.extras.length, feitos = lista.filter(i => st.marcados[i.chave]).length + st.extras.filter(x => x.feito).length;
    area.replaceChildren(
      h("div", { class: "card app-compras-res" }, h("div", {}, h("small", {}, plano ? `Gerada do seu plano para ${dias} dias` : "Sem plano liberado"), h("b", {}, total ? `${feitos} de ${total} itens no carrinho` : "Lista vazia")),
        (() => { const i = h("i"); i.style.width = `${total ? feitos / total * 100 : 0}%`; return h("div", { class: "app-barra" }, i); })(),
        feitos ? h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => { st.marcados = {}; st.extras.forEach(x => { x.feito = false; }); salvar(); pinta(); } }, "Desmarcar tudo") : null),
      CATS.map(([cat, rot]) => {
        const doPlano = lista.filter(i => i.cat === cat), extras = st.extras.filter(x => x.cat === cat);
        if (!doPlano.length && !extras.length) return null;
        return h("section", { class: "card app-compras-cat" }, h("h4", {}, rot, h("small", {}, String(doPlano.length + extras.length))),
          h("ul", { class: "app-check" },
            doPlano.map(i => h("li", {}, h("label", { class: st.marcados[i.chave] ? "on" : "" }, h("input", { type: "checkbox", checked: Boolean(st.marcados[i.chave]), onchange: e => { if (e.target.checked) st.marcados[i.chave] = true; else delete st.marcados[i.chave]; salvar(); pinta(); } }),
              h("span", {}, i.nome), h("em", {}, qtdCompra(i.g))))),
            extras.map(x => h("li", {}, h("label", { class: x.feito ? "on" : "" }, h("input", { type: "checkbox", checked: x.feito, onchange: e => { x.feito = e.target.checked; salvar(); pinta(); } }),
              h("span", {}, x.nome), h("em", {}, "extra")), h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": `Remover ${x.nome}`, onclick: () => { st.extras = st.extras.filter(y => y !== x); salvar(); pinta(); } }, ic("x"))))));
      }),
      !lista.length && !st.extras.length ? h("section", { class: "card" }, vazio("clipboard", plano ? "O plano não tem alimentos com quantidade" : "Sua lista aparece aqui",
        plano ? "Planos por equivalentes ou orientações não geram lista automática. Adicione os itens abaixo." : "Quando o profissional liberar o plano alimentar, a lista é montada sozinha, por categoria.")) : null,
      lista.length ? h("p", { class: "rot" }, "Quantidades aproximadas do alimento pronto. Ajuste conforme o preparo e o tamanho das embalagens.") : null);
  };
  const nome = h("input", { maxlength: 80, placeholder: "Ex.: guardanapo, temperos", "aria-label": "Item extra" });
  const cat = h("select", { "aria-label": "Categoria" }, CATS.map(([k, r]) => h("option", { value: k }, r)));
  cat.value = "mercearia";
  const add = h("form", { class: "card app-compras-add", onsubmit: e => {
    e.preventDefault(); const n = nome.value.trim(); if (!n) return nome.focus();
    if (st.extras.length >= 80) return toast("Limite de itens extras atingido.", true);
    st.extras.push({ id: Math.random().toString(36).slice(2, 10), nome: n.slice(0, 80), cat: cat.value, feito: false }); nome.value = ""; salvar(); pinta(); nome.focus();
  } }, h("h4", {}, "Adicionar item extra"), h("div", { class: "app-compras-add-l" }, nome, cat, h("button", { class: "bt bt-pri bt-sm", type: "submit" }, ic("mais"), "Adicionar")));
  el.replaceChildren(area, add);
  pinta();
  if (plano && compras.plano !== plano.id) salvar();
}

// ================================================================== EVOLUÇÃO
export async function telaEvolucao(el, ctx) {
  const [{ itens }, hist, { documentos }] = await Promise.all([api("/paciente/plano"), api("/paciente/historico"), api("/paciente/documentos").catch(() => ({ documentos: [] }))]);
  const avs = itens.filter(i => i.tipo === "avaliacao").sort((a, b) => a.data.localeCompare(b.data));
  // série única: medidas dos atendimentos liberados + avaliações antropométricas liberadas
  const pontos = [
    ...hist.medidas.map(m => ({ data: m.data, peso: m.peso, gordura: m.gordura, cintura: m.cintura })),
    ...avs.map(a => ({ data: a.data, peso: num(a.conteudo?.medidas?.peso), gordura: num(a.conteudo?.resultados?.gordura), cintura: num(a.conteudo?.medidas?.cintura),
      quadril: num(a.conteudo?.medidas?.quadril), abdomen: num(a.conteudo?.medidas?.abdomen), braco: num(a.conteudo?.medidas?.braco), coxa: num(a.conteudo?.medidas?.coxa) }))
  ].filter(p => p.data).sort((a, b) => a.data.localeCompare(b.data));
  const serie = k => pontos.filter(p => p[k] != null);
  const tile = (rot, k, un, casas = 1) => {
    const s = serie(k); if (!s.length) return null;
    const ult = s[s.length - 1], pri = s[0], dif = s.length > 1 ? C.arred(ult[k] - pri[k], casas) : null;
    return h("div", { class: "app-tile" }, h("small", {}, rot), h("b", {}, `${numBR(C.arred(ult[k], casas))} ${un}`),
      h("span", {}, dif == null ? `em ${dataBR(ult.data)}` : `${dif > 0 ? "+" : ""}${numBR(dif)} ${un} desde ${dataBR(pri.data)}`));
  };
  const tiles = [tile("Peso", "peso", "kg"), tile("% gordura", "gordura", "%"), tile("Cintura", "cintura", "cm"), tile("Quadril", "quadril", "cm")].filter(Boolean);
  const grafPeso = grafico(pontos, "peso", "kg"), grafGord = grafico(pontos, "gordura", "%");
  // medidas: primeira x última avaliação liberada
  const MED = [["cintura", "Cintura"], ["abdomen", "Abdômen"], ["quadril", "Quadril"], ["braco", "Braço"], ["coxa", "Coxa"]];
  const pri = avs[0]?.conteudo?.medidas || {}, ult = avs[avs.length - 1]?.conteudo?.medidas || {};
  const linhasMed = avs.length ? MED.filter(([k]) => ult[k] != null && ult[k] !== "").map(([k, rot]) => h("tr", {}, h("td", {}, rot),
    h("td", { class: "num" }, avs.length > 1 && pri[k] != null && pri[k] !== "" ? `${numBR(pri[k])} cm` : "–"), h("td", { class: "num" }, `${numBR(ult[k])} cm`))) : [];

  const fotosEl = h("div");
  const exames = h("div");
  const tipoCont = t => itens.filter(i => i.tipo === t);
  const acesso = (icone, rot, l, vazioTx) => h("button", { type: "button", class: "app-atalho", onclick: () => listaItens(rot, l, vazioTx, ctx) }, h("span", { class: "ic" }, ic(icone)), h("b", {}, rot), h("small", {}, l.length ? `${l.length} disponível(is)` : "Nada liberado ainda"));
  const receitasPlano = itens.filter(i => i.tipo === "plano" && (i.conteudo?.receitas || []).some(r => r.titulo));
  el.replaceChildren(
    h("p", { class: "rot app-intro" }, "Acompanhe as medidas e os materiais que os seus profissionais liberaram. Cada corpo responde no seu tempo: converse com o profissional sobre a sua evolução."),
    tiles.length ? h("div", { class: "app-tiles" }, tiles) : h("section", { class: "card mb" }, vazio("grafico", "Sua evolução aparece aqui", "Depois das avaliações, peso, % de gordura e medidas aparecem aqui quando o profissional liberar.")),
    grafPeso || grafGord ? h("section", { class: "card mb app-graf" }, grafPeso ? [h("h4", {}, "Peso (kg)"), grafPeso] : null, grafGord ? [h("h4", {}, "% de gordura"), grafGord] : null) : null,
    linhasMed.length ? h("section", { class: "card mb" }, h("div", { class: "card-t" }, ic("balanca"), h("h3", {}, "Medidas")),
      h("div", { class: "tab-wrap" }, h("table", { class: "tabela" }, h("thead", {}, h("tr", {}, h("th", {}, "Medida"), h("th", {}, avs.length > 1 ? dataBR(avs[0].data) : "Primeira"), h("th", {}, dataBR(avs[avs.length - 1].data)))), h("tbody", {}, linhasMed)))) : null,
    fotosEl,
    exames,
    h("div", { class: "app-sec-t" }, h("h3", {}, "Materiais do seu profissional")),
    h("div", { class: "app-atalhos" },
      acesso("doc", "Pedidos de exames", tipoCont("pedido_exames"), "Quando o profissional pedir exames, o pedido aparece aqui para imprimir."),
      acesso("editar", "Receitas e suplementos", [...tipoCont("prescricao"), ...receitasPlano], "Prescrições de suplementos e receitas do plano aparecem aqui."),
      acesso("chat", "Materiais educativos", tipoCont("orientacao"), "Orientações e materiais educativos aparecem aqui."),
      h("a", { class: "app-atalho", href: "#documentos" }, h("span", { class: "ic" }, ic("docs")), h("b", {}, "Documentos"), h("small", {}, documentos.length ? `${documentos.length} arquivo(s)` : "Laudos e arquivos"))));
  fotosComparativas(fotosEl, avs);
  resumoExames(exames, itens, ctx);
}
const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return v === "" || v == null || !Number.isFinite(n) ? null : n; };

function listaItens(rot, l, vazioTx, ctx) {
  const m = modal(rot, "Liberados pelos seus profissionais.", l.length ? h("ul", { class: "lista" }, l.map(i => h("li", {}, h("button", { type: "button", class: "item branco item-bt", onclick: () => { m.fechar(); abrirItem(i, ctx?.EU); } },
    h("div", { class: "corpo" }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(i.data)), h("span", {}, i.profissional))), ic("setad"))))) : vazio("docs", "Nada liberado ainda", vazioTx));
}

// fotos da avaliação: só aparecem se o profissional compartilhou o arquivo com você
async function fotosComparativas(el, avs) {
  const com = avs.filter(a => a.conteudo?.fotos?.frente);
  if (com.length < 1) return;
  const abrir = async id => { const { url } = await api(`/documentos/${encodeURIComponent(id)}/link`, { metodo: "POST", dados: {} }); const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) throw new Error(); return URL.createObjectURL(await r.blob()); };
  const escolha = com.length > 1 ? [com[0], com[com.length - 1]] : [com[0]];
  const figs = [];
  for (const a of escolha) { try { figs.push(h("figure", {}, h("img", { src: await abrir(a.conteudo.fotos.frente), alt: `Foto de ${dataBR(a.data)}` }), h("figcaption", {}, dataBR(a.data)))); } catch { /* foto não compartilhada */ } }
  if (!figs.length) return;
  el.replaceChildren(h("section", { class: "card mb" }, h("div", { class: "card-t" }, ic("user"), h("h3", {}, "Fotos comparativas")),
    h("div", { class: "app-fotos" }, figs), h("p", { class: "rot" }, "Só você e o seu profissional veem estas fotos.")));
}

// resumo de exames em linguagem simples: o card vem do módulo de exames (liberado pelo profissional)
async function resumoExames(el, itens, ctx) {
  try {
    const mod = await import("/clinica/portal/exames-paciente.js");
    const card = await mod.cardResumoExames(itens);
    const evo = mod.evolucaoExames ? mod.evolucaoExames(itens.filter(i => i.tipo === "exames")) : null;
    if (card || evo) el.replaceChildren(card ? h("div", { class: "mb" }, card) : "", evo || "");
    return;
  } catch { /* módulo ainda não publicado: mostra o básico */ }
  const ex = itens.find(i => i.tipo === "exames");
  if (!ex) return;
  const grupos = { ok: [], fora: [] };
  for (const r of (ex.conteudo?.itens || []).filter(i => i.exame)) { const s = foraFaixa(r); if (s === "ok") grupos.ok.push(r.exame); else if (s === "alto" || s === "baixo") grupos.fora.push(`${r.exame} (${s === "alto" ? "acima" : "abaixo"} da referência)`); }
  el.replaceChildren(h("section", { class: "card mb app-exames" }, h("div", { class: "card-t" }, ic("auditoria"), h("h3", {}, "Seus exames"), h("div", { class: "acao" }, h("button", { class: "bt bt-lin bt-xs", onclick: () => abrirItem(ex, ctx?.EU) }, "Ver resultado"))),
    h("p", { class: "rot mb" }, `${ex.titulo} · ${dataBR(ex.data)} · ${ex.profissional}`),
    grupos.ok.length ? h("div", { class: "app-ex ok" }, h("b", {}, "Dentro da referência"), h("p", {}, grupos.ok.join(", "))) : null,
    grupos.fora.length ? h("div", { class: "app-ex at" }, h("b", {}, "Converse com o profissional"), h("p", {}, grupos.fora.join(", "))) : null,
    h("p", { class: "rot" }, "Resultado fora da referência não é diagnóstico. A interpretação é do seu profissional.")));
}

// ================================================================== PRÉ-CONSULTA EM ETAPAS
const SACIEDADE = [[1, "Fome quase o tempo todo"], [2, "Fome frequente"], [3, "Equilibrada"], [4, "Satisfeito quase sempre"], [5, "Cheio demais com frequência"]];
const DIFICULDADE = [[1, "Muito fácil"], [2, "Fácil"], [3, "Média"], [4, "Difícil"], [5, "Muito difícil"]];
const EXAMES_PRE = [["sim", "Sim, vou levar"], ["nao", "Não tenho"], ["nao_sei", "Ainda não sei"]];
export async function preConsultaFluxo(c, depois) {
  let atual = null;
  try { atual = (await api(`/paciente/consultas/${c.id}/pre-consulta`)).preConsulta; } catch (e) { return toast(e.message, true); }
  const v = { ...(atual || {}), ...(atual?.complemento || {}) };
  const ent = (nome, attrs = {}) => h("input", { name: nome, valor: v[nome] || "", ...attrs });
  const area = (nome, ph, max = 500) => h("textarea", { name: nome, rows: 3, maxlength: max, placeholder: ph }, v[nome] || "");
  const escala = (nome, ops) => { let sel = Number(v[nome]) || null; const g = h("div", { class: "app-escala", role: "radiogroup" }, ops.map(([n, rot]) => h("button", { type: "button", role: "radio", "aria-checked": String(sel === n), onclick: ev => {
    sel = sel === n ? null : n; g.querySelectorAll("button").forEach(b => b.setAttribute("aria-checked", "false")); if (sel) ev.currentTarget.setAttribute("aria-checked", "true"); g.dataset.valor = sel || ""; } }, h("b", {}, String(n)), h("span", {}, rot))));
    g.dataset.valor = sel || ""; g.dataset.nome = nome; return g; };
  const ex = h("select", { name: "exames" }, h("option", { value: "" }, "—"), EXAMES_PRE.map(([k, r]) => h("option", { value: k, selected: v.exames === k }, r)));
  const ETAPAS = [
    ["Sua rotina", "Horários ajudam a ajustar o plano ao seu dia.", [h("div", { class: "g2" }, campo("Acorda às", ent("acorda", { type: "time" })), campo("Dorme às", ent("dorme", { type: "time" }))),
      campo("Como é o seu dia? Horários das refeições, trabalho, treino", area("rotina", "Ex.: almoço às 12h no trabalho, treino às 19h"))]],
    ["Preferências", "O que você gosta e o que prefere evitar.", [campo("Alimentos de que mais gosta", area("preferencias", "Ex.: frutas, peixe, comida caseira", 400)),
      campo("Aversões ou alimentos que não come", area("aversoes", "Ex.: fígado, coentro", 400))]],
    ["Sua semana", "Sem certo ou errado: isso orienta o retorno.", [h("p", { class: "rot" }, "Como esteve a sua fome e saciedade?"), escala("saciedade", SACIEDADE),
      h("p", { class: "rot" }, "Qual foi a dificuldade para seguir o plano?"), escala("dificuldade", DIFICULDADE), campo("O que foi mais difícil? (opcional)", area("dificuldadeTexto", "Ex.: lanches da tarde no trabalho"))]],
    ["Para a consulta", "Opcional, leva menos de 1 minuto.", [campo("Seu principal objetivo", ent("objetivo", { maxlength: 300, placeholder: "Ex.: entender meu metabolismo" })),
      campo("Medicamentos ou suplementos em uso", area("medicamentos", "Nome e dose, se souber", 600)), campo("Vai levar exames recentes?", ex), campo("Observações", area("observacoes", "", 800))]]
  ];
  const aceite = h("input", { type: "checkbox", checked: Boolean(atual) });
  const erro = h("div", { "aria-live": "polite" });
  let passo = 0;
  const paineis = ETAPAS.map(([t, sub, campos], i) => h("section", { class: "app-etapa", hidden: i !== 0 }, h("h4", {}, t), h("p", { class: "rot mb" }, sub), campos));
  const pontos = h("ol", { class: "app-passos", "aria-label": "Etapas" }, ETAPAS.map(([t], i) => h("li", { class: i === 0 ? "on" : "" }, h("span", { class: "sr" }, t))));
  const voltar = h("button", { type: "button", class: "bt bt-lin" }, "Voltar"), seguir = h("button", { type: "submit", class: "bt bt-pri" }, "Continuar");
  const consent = h("label", { class: "check", hidden: true }, aceite, h("span", {}, "Autorizo o envio destas informações de saúde só para o profissional que vai me atender, para preparar a consulta."));
  const f = h("form", { class: "app-pre", novalidate: true }, pontos, paineis, consent, erro, h("div", { class: "modal-acoes" }, voltar, seguir));
  const ir = n => { passo = n; paineis.forEach((p, i) => { p.hidden = i !== n; }); pontos.querySelectorAll("li").forEach((li, i) => li.className = i < n ? "feito" : i === n ? "on" : "");
    consent.hidden = n !== ETAPAS.length - 1; seguir.textContent = n === ETAPAS.length - 1 ? "Enviar pré-consulta" : "Continuar"; voltar.textContent = n === 0 ? "Agora não" : "Voltar"; msg(erro, ""); paineis[n].querySelector("input,textarea,select,button")?.focus(); };
  voltar.addEventListener("click", () => passo === 0 ? m.fechar() : ir(passo - 1));
  f.addEventListener("submit", async e => {
    e.preventDefault();
    if (passo < ETAPAS.length - 1) return ir(passo + 1);
    if (!aceite.checked) return msg(erro, "Marque a autorização para enviar.");
    const d = {}; for (const el of f.querySelectorAll("[name]")) d[el.name] = el.value;
    for (const g of f.querySelectorAll(".app-escala")) d[g.dataset.nome] = g.dataset.valor ? Number(g.dataset.valor) : null;
    await enviando(seguir, async () => {
      try { await api(`/paciente/consultas/${c.id}/pre-consulta`, { metodo: "PUT", dados: d }); m.fechar(); toast("Pré-consulta enviada. Obrigado!"); depois?.(); }
      catch (er) { msg(erro, er.message); }
    });
  });
  const m = modal("Pré-consulta", `${c.servico} com ${c.profissional}, ${dataBR(c.data)} às ${c.hora}. Vai só para o profissional da consulta.`, f, { largo: true });
}

export { etqStatus };
