// CORPUS CONNECT · Área do paciente: "Meu plano" (o que os profissionais liberaram) e diário alimentar
import { api, h, ic, dataBR, numBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, valores, vazio, cabecalho, card } from "/clinica/portal/nucleo.js";
import { TIPOS, REFEICOES, verItem, imprimir, itemDiario } from "/clinica/portal/nutri-ver.js";
import { imprimirPedidoPaciente } from "/clinica/portal/pedido-pdf.js";
import { QUESTIONARIOS, chave } from "/clinica/portal/questionarios.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { baseAlimentos, buscaAlimento, semAc } from "/clinica/portal/tabelas.js";
import { metasDoPlano, totaisDoDia, painelDia, painelSemana } from "/clinica/portal/diario-resumo.js";

const ORDEM = ["resumo_exames", "plano", "metas", "questionario", "orientacao", "prescricao", "manipulado", "pedido_exames", "avaliacao", "exames", "gestante", "infantil"];
const REACOES = [["gostei", "Gostei"], ["dificil", "Achei difícil"], ["trocaria", "Trocaria"]];

export function abrirItem(i, EU) {
  const corpo = h("div", {}, h("p", { class: "rot mb" }, `${i.profissional}${i.registro ? " · " + i.registro : ""} · ${dataBR(i.data)}`), verItem(i.tipo, i.conteudo, { paciente: true }),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", onclick: () => i.tipo === "pedido_exames" ? imprimirPedidoPaciente(i) : imprimir({ titulo: i.titulo, paciente: EU?.nome, profissional: i.profissional, registro: i.registro, data: i.data, corpo: verItem(i.tipo, i.conteudo, { paciente: true }) }) }, ic("baixar"), "Imprimir ou salvar PDF")));
  return modal(i.titulo, TIPOS[i.tipo]?.nome || "", corpo, { largo: true });
}
export async function telaPlano(el, EU) {
  const { itens } = await api("/paciente/plano");
  const grupos = ORDEM.map(k => [k, itens.filter(i => i.tipo === k)]).filter(([, l]) => l.length);
  const destaque = itens.find(i => i.tipo === "plano");
  const recarregar = () => telaPlano(el, EU);
  const pendentes = itens.filter(i => i.tipo === "questionario" && !i.conteudo?.respondidoEm);
  const metas = itens.find(i => i.tipo === "metas");
  // por refeição do plano: registrar no diário e reagir (gostei, achei difícil, trocaria)
  const acoesRefeicao = (r, idx) => {
    const atual = destaque.conteudo.reacoes?.[idx] || "";
    return h("div", { class: "ref-acoes" },
      h("button", { type: "button", class: "bt bt-sec bt-xs", onclick: () => novoRegistro(() => toast("Veja o registro em Diário alimentar."), { refeicao: REFEICOES[r.tipo] ? r.tipo : "outro", idxPlano: idx }, { plano: destaque.conteudo }) }, ic("ok"), "Registrei"),
      h("div", { class: "reacoes", role: "group", "aria-label": "Reagir a " + (r.nome || "refeição") }, REACOES.map(([k, rot]) => h("button", { type: "button", class: "chip", "aria-pressed": String(atual === k), onclick: async ev => {
        const nova = atual === k ? "" : k;
        try { await enviando(ev.currentTarget, () => api(`/paciente/plano/${destaque.id}/reagir`, { metodo: "POST", dados: { refeicao: idx, reacao: nova } })); toast(nova ? "Obrigado! O profissional vai ver a sua opinião." : "Reação removida."); recarregar(); } catch (e) { toast(e.message, true); } } }, rot))));
  };
  const abrirItem = i => {
    const corpo = h("div", {}, h("p", { class: "rot mb" }, `${i.profissional}${i.registro ? " · " + i.registro : ""} · ${dataBR(i.data)}`), verItem(i.tipo, i.conteudo, { paciente: true }),
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", onclick: () => i.tipo === "pedido_exames" ? imprimirPedidoPaciente(i) : imprimir({ titulo: i.titulo, paciente: EU?.nome, profissional: i.profissional, registro: i.registro, data: i.data, corpo: verItem(i.tipo, i.conteudo, { paciente: true }) }) }, ic("baixar"), "Imprimir ou salvar PDF")));
    modal(i.titulo, TIPOS[i.tipo]?.nome || "", corpo, { largo: true });
  };
  el.replaceChildren(
    cabecalho("Meu plano", "Plano alimentar, metas, orientações e prescrições que os seus profissionais liberaram para você."),
    pendentes.length ? h("section", { class: "card mb quest-pend" }, h("div", { class: "card-t" }, ic("clipboard"), h("h3", {}, "Questionários para responder")),
      h("ul", { class: "lista" }, pendentes.map(i => h("li", {}, h("button", { type: "button", class: "item branco item-bt", onclick: () => responder(i, recarregar) },
        h("div", { class: "corpo" }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, i.profissional), h("span", {}, QUESTIONARIOS[i.conteudo?.qid]?.desc || ""))), h("span", { class: "bt bt-pri bt-xs" }, "Responder")))))) : null,
    metas ? checkinMetas(metas, recarregar) : null,
    destaque ? h("section", { class: "card mb plano-destaque" },
      h("div", { class: "card-t" }, ic("clipboard"), h("h3", {}, destaque.titulo), h("div", { class: "acao" }, h("button", { class: "bt bt-lin bt-sm", onclick: () => abrirItem(destaque) }, ic("baixar"), "Imprimir"))),
      h("p", { class: "rot mb" }, `${destaque.profissional} · atualizado em ${dataBR(destaque.data)}`), verItem("plano", destaque.conteudo, { paciente: true, acoesRefeicao })) : null,
    grupos.length ? h("div", { class: "grade g-2" }, grupos.map(([k, l]) => card(TIPOS[k].nome, TIPOS[k].icone, h("ul", { class: "lista" }, l.map(i => h("li", {}, h("button", { type: "button", class: "item branco item-bt", onclick: () => abrirItem(i) },
      h("div", { class: "corpo" }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(i.data)), h("span", {}, i.profissional))), ic("setad")))))))) :
      card(null, null, vazio("clipboard", "Nada liberado ainda", "Depois da consulta, o seu plano alimentar, metas e orientações aparecem aqui quando o profissional liberar.")),
    h("p", { class: "rot", style: null }, "Siga sempre as orientações do seu profissional. Em caso de dúvida ou mal-estar, fale com a clínica."));
}

export async function telaDiario(el, opts = {}) {
  const [{ diario, fotoIA }, { itens }] = await Promise.all([api("/paciente/diario"), api("/paciente/plano").catch(() => ({ itens: [] }))]);
  const plano = itens.find(i => i.tipo === "plano")?.conteudo || null;
  const metas = metasDoPlano(plano);
  const ctx = { plano, fotoIA };
  const dias = [...new Set(diario.map(x => x.data))];
  const aguaDia = dia => diario.filter(x => x.data === dia).reduce((t, x) => t + (x.agua || 0), 0);
  const recarregar = () => telaDiario(el, opts);
  const remover = x => async () => { if (!await confirmar("Apagar registro?", "Ele sai do seu diário e da visão do profissional.", "Apagar", true)) return; try { await api(`/paciente/diario/${x.id}/remover`, { metodo: "POST", dados: {} }); toast("Registro apagado."); recarregar(); } catch (e) { toast(e.message, true); } };
  const hojeAgua = aguaDia(hoje());
  const rapido = async (ev, dados, ok) => { try { await enviando(ev.currentTarget, () => api("/paciente/diario", { metodo: "POST", dados: { data: hoje(), hora: horaAgora(), refeicao: "outro", ...dados } })); toast(ok); recarregar(); } catch (e) { toast(e.message, true); } };
  const passosIn = h("input", { inputmode: "numeric", placeholder: "Ex.: 6500", "aria-label": "Passos de hoje", class: "passos-in" });
  el.replaceChildren(
    opts.compacto ? h("div", { class: "app-sub-cab" }, h("p", {}, "Suas refeições com foto, do mais recente ao mais antigo. Os profissionais que atendem você acompanham e podem deixar um retorno."),
      h("button", { class: "bt bt-pri bt-sm", onclick: () => novoRegistro(recarregar, {}, ctx) }, ic("mais"), "Registrar refeição"))
    : cabecalho("Diário alimentar", "Registre as suas refeições com foto, os alimentos, a água e os passos do dia. Os profissionais que atendem você acompanham e podem deixar um retorno.",
      h("button", { class: "bt bt-pri", onclick: () => novoRegistro(recarregar, {}, ctx) }, ic("mais"), "Registrar refeição")),
    painelDia(diario, metas),
    h("section", { class: "card mb agua-card" }, h("div", { class: "agua-l" }, h("span", { class: "ferr-ic c-azul" }, ic("info")), h("div", {}, h("small", {}, "Água hoje"), h("b", {}, `${numBR((hojeAgua / 1000).toFixed(2).replace(/0$/, ""))} L`))),
      h("div", { class: "agua-bts" }, [200, 300, 500].map(ml => h("button", { class: "bt bt-sec bt-sm", onclick: ev => rapido(ev, { agua: ml }, `+${ml} ml registrados.`) }, `+${ml} ml`)))),
    h("section", { class: "card mb agua-card" }, h("div", { class: "agua-l" }, h("span", { class: "ferr-ic c-verde" }, ic("grafico")), h("div", {}, h("small", {}, "Passos hoje"), h("b", {}, totaisDoDia(diario, hoje()).passos != null ? numBR(totaisDoDia(diario, hoje()).passos) : "–"))),
      h("form", { class: "agua-bts", onsubmit: ev => { ev.preventDefault(); const v = Number(String(passosIn.value).replace(/\D/g, "")); if (!passosIn.value.trim()) return; rapido({ currentTarget: ev.currentTarget.querySelector("button") }, { passos: v }, "Passos registrados."); } },
        passosIn, h("button", { class: "bt bt-sec bt-sm", type: "submit" }, "Salvar"))),
    painelSemana(diario, metas),
    dias.length ? dias.map(dia => h("div", { class: "diario-dia" }, h("h4", { class: "rot" }, `${dia === hoje() ? "Hoje" : dataBR(dia)}${aguaDia(dia) ? ` · água ${numBR(aguaDia(dia))} ml` : ""}`),
      h("ul", { class: "lista" }, diario.filter(x => x.data === dia && !(opts.compacto && !x.texto && !x.foto && !x.planoRef && !x.itens?.length)).map(x => itemDiario(x, { remover: remover(x), analisar: fotoIA && x.foto ? () => analisarFoto(x.id, x.itens || [], recarregar) : null })))))
      : card(null, null, vazio("clipboard", "Seu diário está vazio", "Toque em \"Registrar refeição\" e conte o que comeu. Uma foto do prato ajuda bastante.")));
}
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" });

// check-in diário das metas combinadas
export function checkinMetas(m, recarregar) {
  const c = m.conteudo || {}, lista = (c.itens || []).map((x, i) => [x, i]).filter(([x]) => x.texto);
  if (!lista.length) return null;
  const dias = Array.from({ length: 7 }, (_, k) => somaDias(hoje(), k - 6));
  const feitoEm = (dia, i) => Boolean(c.checkins?.[dia]?.[i]);
  return h("section", { class: "card mb metas-hoje" }, h("div", { class: "card-t" }, ic("ok"), h("h3", {}, "Minhas metas de hoje")),
    h("p", { class: "rot mb" }, "Marque o que você conseguiu cumprir hoje. O profissional acompanha a sua constância."),
    h("ul", { class: "lista" }, lista.map(([x, i]) => h("li", { class: "item branco meta-ck" },
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: feitoEm(hoje(), i), onchange: async ev => {
        const cb = ev.currentTarget; cb.disabled = true;
        try { await api(`/paciente/plano/${m.id}/checkin`, { metodo: "POST", dados: { data: hoje(), indice: i, feito: cb.checked } }); toast(cb.checked ? "Boa! Meta marcada." : "Desmarcado."); recarregar(); }
        catch (e) { cb.checked = !cb.checked; cb.disabled = false; toast(e.message, true); } } }), h("span", {}, x.texto)),
      h("div", { class: "semana", "aria-label": "Últimos 7 dias" }, dias.map(d => h("i", { class: feitoEm(d, i) ? "on" : "", title: dataBR(d) })))))));
}
// responder questionário liberado pelo profissional
export function responder(item, depois) {
  const Q = QUESTIONARIOS[item.conteudo?.qid]; if (!Q) return toast("Questionário indisponível.", true);
  const aviso = h("div");
  const f = h("form", { class: "quest" }, aviso, h("p", { class: "rot" }, Q.desc),
    Q.grupos.map((g, gi) => h("fieldset", { class: "quest-g" }, h("legend", {}, h("b", {}, g.titulo)),
      g.itens.map((it, ii) => campo(it, h("select", { name: chave(gi, ii) }, h("option", { value: "" }, "Escolha"), (g.opcoes || Q.opcoes).map(([v, r]) => h("option", { value: String(v) }, r))))))),
    (Q.texto || []).map(([k, p]) => campo(p, h("textarea", { name: k, rows: 2, maxlength: 1000 }))),
    h("p", { class: "rot" }, "As respostas vão apenas para o profissional que liberou o questionário. Elas ajudam no atendimento e não são um diagnóstico."),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Enviar respostas")));
  const m = modal(Q.nome, item.profissional, f, { largo: true });
  f.addEventListener("submit", async e => {
    e.preventDefault(); msg(aviso, "");
    const d = valores(f), respostas = {}; let faltam = 0;
    for (const [k, v] of Object.entries(d)) { if (/^g\d+_\d+$/.test(k)) { if (v === "") faltam++; else respostas[k] = Number(v); } else if (String(v).trim()) respostas[k] = String(v).trim(); }
    if (!Object.keys(respostas).length) return msg(aviso, "Responda ao menos uma pergunta.");
    if (faltam && !await confirmar("Enviar mesmo assim?", `${faltam} pergunta${faltam === 1 ? "" : "s"} sem resposta.`, "Enviar")) return;
    try { await enviando(f.querySelector("[type=submit]"), () => api(`/paciente/plano/${item.id}/responder`, { metodo: "POST", dados: { respostas } })); m.fechar(); toast("Respostas enviadas. Obrigado!"); depois(); }
    catch (err) { if (err.status === 401) return location.replace("/clinica/paciente/login/?sessao=1"); msg(aviso, err.message); }
  });
}

// base de alimentos (TACO + banco da Corpus), carregada só quando o paciente abre a busca
let BASE = null;
const carregarBase = async () => BASE ||= await baseAlimentos([]);
const valoresDe = (b, g) => { const v = C.nutrientesItem(b, g); return Object.fromEntries(["kcal", "cho", "ptn", "lip", "fib"].map(k => [k, C.arred(v[k], 1) ?? 0])); };
const doAlimento = (a, g, med, origem) => ({ aid: a.id, nome: a.n, g, med: med || "", origem, ...valoresDe(a, g) });

// lista editável de alimentos de uma refeição (gramas ajustáveis, valores recalculados)
function listaAlimentos(itens, aoMudar) {
  const el = h("div", { class: "dal" });
  const pintar = () => {
    const tot = itens.reduce((t, i) => t + (Number(i.kcal) || 0), 0);
    el.replaceChildren(itens.length ? h("ul", { class: "lista dal-l" }, itens.map((it, k) => {
      const g = h("input", { inputmode: "decimal", valor: numBR(it.g), "aria-label": "Gramas de " + it.nome, class: "dal-g" });
      g.addEventListener("change", () => { const v = C.n(g.value); if (!(v > 0)) { g.value = numBR(it.g); return; } const f = v / it.g; it.g = v; for (const x of ["kcal", "cho", "ptn", "lip", "fib"]) if (it[x] != null) it[x] = C.arred(it[x] * f, 1); it.med = ""; pintar(); aoMudar?.(); });
      return h("li", { class: "item branco dal-it" }, h("div", { class: "corpo" }, h("b", {}, it.nome), h("span", { class: "meta" }, it.med ? h("span", {}, it.med) : null, it.kcal != null ? h("span", {}, `${numBR(Math.round(it.kcal))} kcal`) : h("span", {}, "sem valores na tabela"))),
        h("label", { class: "dal-gl" }, g, h("small", {}, "g")), h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Tirar " + it.nome, onclick: () => { itens.splice(k, 1); pintar(); aoMudar?.(); } }, ic("x")));
    }), h("li", { class: "dal-tot" }, `Total: ${numBR(Math.round(tot))} kcal`)) : h("p", { class: "rot" }, "Nenhum alimento adicionado."));
  };
  pintar();
  return { el, pintar };
}

// sugestões da foto: cada nome estimado vira o alimento mais parecido da tabela; o paciente confere tudo
function parecidos(base, nome) {
  const pal = semAc(nome).split(/[^a-z0-9]+/).filter(p => p.length >= 3);
  if (!pal.length) return [];
  return base.map(a => { const n = semAc(a.n); return [a, pal.filter(p => n.includes(p)).length]; }).filter(([, s]) => s)
    .sort((x, y) => y[1] - x[1] || (semAc(x[0].n).indexOf(pal[0]) - semAc(y[0].n).indexOf(pal[0])) || x[0].n.length - y[0].n.length).slice(0, 6).map(([a]) => a);
}
async function analisarFoto(id, atuais, depois) {
  const espera = modal("Analisando a foto", "Isso leva alguns segundos.", h("p", { class: "rot" }, "Identificando os alimentos do prato…"));
  let r;
  try { [r] = await Promise.all([api(`/paciente/diario/${id}/analisar`, { metodo: "POST", dados: {} }), carregarBase()]); }
  catch (e) { espera.fechar(); return toast(e.message, true); }
  espera.fechar();
  if (!r.itens.length) return modal("Nenhum alimento identificado", "", h("p", {}, r.observacao || "Não foi possível reconhecer alimentos nesta foto. Descreva a refeição ou adicione os alimentos pela busca."));
  const linhas = r.itens.map(s => { const ops = parecidos(BASE, s.nome); return { s, ops, sel: ops[0] ? 0 : -1, g: s.gramas, usar: true }; });
  const f = h("form", {}, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Confira: os nomes e as quantidades são estimativas pela foto. Ajuste o que precisar antes de salvar.")),
    h("ul", { class: "lista foto-sug" }, linhas.map(l => {
      const sel = h("select", { "aria-label": "Alimento da tabela para " + l.s.nome }, l.ops.map((a, k) => h("option", { value: String(k) }, `${a.n} (${a.fonte})`)), h("option", { value: "-1", selected: !l.ops.length }, "Manter sem valores da tabela"));
      sel.addEventListener("change", () => { l.sel = Number(sel.value); });
      const g = h("input", { inputmode: "decimal", valor: numBR(l.g), class: "dal-g", "aria-label": "Gramas" }); g.addEventListener("input", () => { l.g = C.n(g.value); });
      const ck = h("input", { type: "checkbox", checked: true }); ck.addEventListener("change", () => { l.usar = ck.checked; });
      return h("li", { class: "item branco" }, h("label", { class: "check" }, ck, h("span", {}, h("b", {}, l.s.nome), h("small", {}, ` · ${l.s.medida ? l.s.medida + " · " : ""}confiança ${l.s.confianca}`))),
        h("div", { class: "foto-sug-l" }, sel, h("label", { class: "dal-gl" }, g, h("small", {}, "g"))));
    })),
    r.observacao ? h("p", { class: "rot" }, r.observacao) : null,
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Adicionar ao registro")));
  const m = modal("Alimentos da foto", "Estimativa automática. Você decide o que entra no diário.", f, { largo: true });
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const novos = linhas.filter(l => l.usar && l.g > 0).map(l => l.sel >= 0 ? doAlimento(l.ops[l.sel], l.g, l.s.medida, "foto") : { nome: l.s.nome, g: l.g, med: l.s.medida || "", origem: "foto" });
    try { await enviando(f.querySelector("[type=submit]"), () => api(`/paciente/diario/${id}/itens`, { metodo: "POST", dados: { itens: [...atuais, ...novos].slice(0, 30) } })); m.fechar(); toast("Alimentos adicionados ao diário."); depois(); }
    catch (err) { toast(err.message, true); }
  });
}

export function novoRegistro(depois, preset = {}, ctx = {}) {
  const aviso = h("div");
  const arq = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
  const prev = h("div", { class: "diario-prev" });
  let blob = null;
  arq.addEventListener("change", async () => {
    const f = arq.files[0]; if (!f) return;
    try { blob = await reduzir(f, 1080); prev.replaceChildren(h("img", { src: URL.createObjectURL(blob), alt: "Prévia da foto" }), h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => { blob = null; arq.value = ""; prev.replaceChildren(); } }, "Tirar foto")); }
    catch (e) { msg(aviso, e.message); }
  });
  const itens = [];
  const alim = listaAlimentos(itens);
  const iaCk = h("input", { type: "checkbox" });
  const refsPlano = (ctx.plano?.modo === "calculado" ? ctx.plano.refeicoes || [] : []).map((r, k) => [r, k]).filter(([r]) => r.itens?.length);
  const buscaWrap = h("div", {}, h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: async ev => {
    const bt = ev.currentTarget; bt.disabled = true;
    try { const base = await carregarBase(); buscaWrap.replaceChildren(buscaAlimento(base, a => { const g = a.m ? a.m[1] : 100; itens.push(doAlimento(a, g, a.m ? `1 ${a.m[0]}` : "", "tabela")); alim.pintar(); },
      { placeholder: "Buscar alimento (ex.: arroz cozido)", nada: "Nenhum alimento encontrado. Descreva no texto acima." })); buscaWrap.querySelector("input")?.focus(); }
    catch (e) { bt.disabled = false; toast(e.message, true); } } }, ic("lupa"), "Buscar na tabela de alimentos"));
  const hr = new Date().getHours();
  const sugerida = preset.refeicao || (hr < 9 ? "cafe" : hr < 11 ? "lanche_manha" : hr < 15 ? "almoco" : hr < 18 ? "lanche_tarde" : hr < 21 ? "jantar" : "ceia");
  const f = h("form", {}, aviso,
    h("div", { class: "g3" }, campo("Refeição", h("select", { name: "refeicao" }, Object.entries(REFEICOES).map(([k, r]) => h("option", { value: k, selected: k === sugerida }, r)))),
      campo("Dia", h("input", { type: "date", name: "data", required: true, valor: hoje(), max: hoje(), min: somaDias(hoje(), -30) })), campo("Horário", h("input", { type: "time", name: "hora", valor: horaAgora() }))),
    campo("O que você comeu?", h("textarea", { name: "texto", rows: 3, maxlength: 1500, placeholder: "Ex.: arroz, feijão, frango grelhado e salada." })),
    h("div", { class: "foto-campo" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => arq.click() }, ic("camera"), "Adicionar foto do prato"), arq, prev),
    ctx.fotoIA ? h("label", { class: "check foto-ia-ck" }, iaCk, h("span", {}, "Depois de salvar, identificar os alimentos da foto com IA. A foto vai para o provedor de IA da clínica (Anthropic) só para isso, e você confere tudo antes de entrar no diário.")) : null,
    h("fieldset", { class: "ed-fs dal-fs" }, h("legend", {}, h("h4", {}, "Alimentos (opcional)")), h("p", { class: "rot" }, "Com os alimentos, o diário calcula energia e macronutrientes do seu dia."),
      refsPlano.length ? h("div", { class: "dal-plano" }, h("select", { "aria-label": "Refeição do plano" }, h("option", { value: "" }, "Comi o que estava no plano em…"), refsPlano.map(([r, k]) => h("option", { value: String(k) }, r.nome || REFEICOES[r.tipo] || "Refeição"))))
        : null,
      buscaWrap, alim.el),
    campo("Seguiu o plano nesta refeição? (opcional)", h("select", { name: "adesao" }, [["", "Escolha"], ["total", "Sim, 100%"], ["parcial", "Em parte"], ["fora", "Fora do plano"]].map(([v, r]) => h("option", { value: v, selected: v === (preset.planoRef ? "total" : "") }, r)))),
    h("div", { class: "g2" }, campo("Água nesta refeição (ml, opcional)", h("input", { name: "agua", inputmode: "numeric", placeholder: "Ex.: 300" })),
      campo("Como se sentiu? (opcional)", h("select", { name: "sensacao" }, ["", "Com muita fome", "Satisfeito", "Cheio demais", "Comi com pressa", "Comi com calma"].map(v => h("option", { value: v }, v || "Escolha"))))),
    h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Salvar no diário")));
  const selPlano = f.querySelector(".dal-plano select");
  const usarRef = r => { if (!r?.itens?.length) return;
    for (const i of r.itens) if (i.b && i.g) itens.push({ ...(i.aid ? { aid: i.aid } : {}), nome: i.nome, g: i.g, med: i.med || "", origem: "plano", ...valoresDe(i.b, i.g) });
    const sr = f.elements.refeicao; if (REFEICOES[r.tipo] && sr) sr.value = r.tipo; alim.pintar(); };
  selPlano?.addEventListener("change", () => { usarRef(ctx.plano.refeicoes[Number(selPlano.value)]); selPlano.value = ""; });
  if (preset.idxPlano != null && ctx.plano?.modo === "calculado") usarRef(ctx.plano.refeicoes?.[preset.idxPlano]);
  const m = modal(preset.titulo ? `Registrar: ${preset.titulo}` : "Registrar refeição", "Só você e os profissionais que atendem você veem o diário.", f, { largo: true });
  let salvo = null;
  f.addEventListener("submit", async e => {
    e.preventDefault(); msg(aviso, "");
    const d = valores(f);
    try {
      await enviando(f.querySelector("[type=submit]"), async () => {
        const { id } = await api("/paciente/diario", { metodo: "POST", dados: { refeicao: d.refeicao, data: d.data, hora: d.hora, texto: d.texto, agua: d.agua ? Number(String(d.agua).replace(/\D/g, "")) : null, sensacao: d.sensacao, adesao: d.adesao || null, temFoto: Boolean(blob), itens, planoRef: d.data === hoje() ? preset.planoRef || null : null } });
        if (blob) await api(`/paciente/diario/${id}/foto`, { metodo: "PUT", corpo: blob, headers: { "content-type": blob.type } });
        salvo = id;
      });
      m.fechar(); toast("Registro salvo.");
      if (blob && iaCk.checked && ctx.fotoIA) await analisarFoto(salvo, itens, depois); else depois();
    } catch (err) { if (err.status === 401) return location.replace("/clinica/paciente/login/?sessao=1"); msg(aviso, err.message); }
  });
}
export async function reduzir(arq, lado) {
  if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) throw new Error("Escolha uma imagem JPG, PNG ou WEBP.");
  const bmp = await createImageBitmap(arq).catch(() => null);
  if (!bmp) throw new Error("Não foi possível ler a imagem.");
  const esc = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * esc); cv.height = Math.round(bmp.height * esc);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  for (const q of [0.82, 0.7, 0.55]) { const b = await new Promise(r => cv.toBlob(r, "image/jpeg", q)); if (b && b.size <= 580 * 1024) return b; }
  throw new Error("Não foi possível preparar a foto. Tente outra imagem.");
}
