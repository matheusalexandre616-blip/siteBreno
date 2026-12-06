// CORPUS CONNECT · Ferramentas clínicas do profissional de nutrição
// Avaliação antropométrica, gasto energético, plano alimentar com banco de alimentos, recordatório,
// prescrição, pedido e resultados de exames, metas, orientações, biblioteca, calculadoras,
// diário alimentar do paciente e relatórios do consultório.
import { api, h, ic, dataBR, numBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, valores, vazio, esqueleto, grafico, cabecalho, card, kpi, telBR, primeiro, mesCurto } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { ALIMENTOS, GRUPOS } from "/clinica/portal/alimentos.js";
import { TIPOS, REFEICOES, ROT_MEDIDAS, verItem, imprimir, totaisPlano, foraFaixa, refTexto, itemDiario } from "/clinica/portal/nutri-ver.js";

export const estado = { sujo: false, salvar: null };
const LIBERAVEIS = ["avaliacao", "plano", "prescricao", "pedido_exames", "exames", "metas", "orientacao"];
const MODELO_DE = { plano: "modelo_plano", prescricao: "modelo_prescricao", orientacao: "modelo_orientacao" };
const TIPO_DE_MODELO = { modelo_plano: "plano", modelo_prescricao: "prescricao", modelo_orientacao: "orientacao" };
const NOME_BIB = { modelo_plano: "Modelo de plano alimentar", modelo_prescricao: "Modelo de prescrição", modelo_orientacao: "Material educativo", alimento: "Alimento próprio" };
let PROF = null, P = fn => fn;
export function configurar(prof, protegido) { PROF = prof; P = protegido; }

const nv = v => C.n(v);
const f0 = v => v == null ? "–" : String(Math.round(v));
const f1 = v => v == null ? "–" : numBR(C.arred(v, 1));
const sair401 = e => { if (e.status === 401) location.replace("/clinica/profissional/login/?sessao=1"); };
export const zap = (tel, texto) => { const d = String(tel || "").replace(/\D/g, ""); if (d.length < 10) return null; return `https://wa.me/${d.startsWith("55") && d.length > 11 ? d : "55" + d}?text=${encodeURIComponent(texto)}`; };
const sexoTxt = s => s === "M" ? "Masculino" : s === "F" ? "Feminino" : "";

// ---------------------------------------------------------------- materiais educativos (textos próprios da Corpus)
export const MATERIAIS = [
  { id: "m-hidratacao", titulo: "Hidratação no dia a dia", texto: "• Deixe uma garrafa de água sempre à vista: na mesa de trabalho, no carro, na bolsa.\n• Beba água ao acordar e distribua o restante ao longo do dia, sem esperar a sede.\n• Associe a água a momentos fixos: antes de cada refeição, ao chegar em casa, depois do treino.\n• Chás sem açúcar e água com rodelas de fruta ou folhas de hortelã também contam.\n• A cor da urina ajuda a perceber: amarelo-claro costuma indicar boa hidratação.\n• Em dias quentes ou de treino, aumente a quantidade conforme orientado na consulta." },
  { id: "m-mastigacao", titulo: "Mastigação e ritmo das refeições", texto: "• Sente-se para comer e, se possível, longe de telas.\n• Coloque porções menores na boca e mastigue bem antes de engolir.\n• Apoie os talheres no prato entre uma garfada e outra.\n• Uma refeição principal deve durar, em média, de 20 a 30 minutos.\n• Observe os sinais de saciedade: pare quando estiver satisfeito, não cheio.\n• Evite ficar muitas horas sem comer: isso costuma aumentar a fome e a pressa na refeição seguinte." },
  { id: "m-rotulos", titulo: "Como ler o rótulo dos alimentos", texto: "• A lista de ingredientes vem em ordem de quantidade: o primeiro é o que mais tem no produto.\n• Desconfie de listas longas com nomes que você não reconhece.\n• Confira a porção de referência da tabela nutricional e compare com o quanto você realmente consome.\n• Fique atento à lupa na frente da embalagem: ela indica alto teor de açúcar adicionado, gordura saturada ou sódio.\n• Açúcar aparece com vários nomes: xarope de glicose, maltodextrina, açúcar invertido, dextrose.\n• Compare marcas do mesmo produto antes de escolher." },
  { id: "m-compras", titulo: "Organização de compras e marmitas", texto: "• Planeje o cardápio da semana antes de ir ao mercado e faça uma lista.\n• Evite fazer compras com fome.\n• Reserve um momento da semana para lavar e cortar verduras e legumes.\n• Prepare proteínas e acompanhamentos em maior quantidade e congele em porções.\n• Use potes de tamanhos parecidos para facilitar a montagem das marmitas.\n• Tenha opções práticas em casa: frutas, ovos, iogurte natural, legumes congelados." },
  { id: "m-fora", titulo: "Comer fora de casa com equilíbrio", texto: "• Olhe o cardápio com calma e escolha antes de chegar com muita fome.\n• No self-service, comece o prato pelas saladas e legumes.\n• Prefira preparações grelhadas, assadas ou cozidas.\n• Molhos e frituras podem ser pedidos à parte ou em menor quantidade.\n• Água ou bebidas sem açúcar acompanham bem a refeição.\n• Um evento é só um momento: na refeição seguinte, retome a rotina normalmente." },
  { id: "m-sono", titulo: "Sono e alimentação", texto: "• Procure manter horários regulares para dormir e acordar.\n• Faça a última refeição maior com pelo menos 2 horas de antecedência do sono.\n• Reduza café, chá preto, mate e energéticos no fim da tarde e à noite.\n• Diminua as telas e a luz forte antes de deitar.\n• Noites mal dormidas costumam aumentar a fome no dia seguinte: planeje lanches práticos nesses dias.\n• Converse com a equipe se a dificuldade de sono for frequente." }
];

// ---------------------------------------------------------------- exames
export const PEDIDO_GRUPOS = {
  "Hemograma e ferro": ["Hemograma completo", "Ferritina", "Ferro sérico", "Índice de saturação da transferrina"],
  "Glicemia e insulina": ["Glicemia de jejum", "Hemoglobina glicada (HbA1c)", "Insulina de jejum"],
  "Perfil lipídico": ["Colesterol total e frações", "Triglicerídeos"],
  "Fígado e rins": ["TGO (AST)", "TGP (ALT)", "Gama-GT", "Ureia", "Creatinina", "Ácido úrico"],
  "Tireoide": ["TSH", "T4 livre"],
  "Vitaminas e minerais": ["Vitamina D (25-OH)", "Vitamina B12", "Ácido fólico", "Zinco", "Magnésio", "Cálcio"],
  "Outros": ["PCR ultrassensível", "Urina tipo 1 (EAS)", "Parasitológico de fezes"]
};
// referências usuais para adultos (confira sempre a do laudo)
export const EXAMES_COMUNS = [
  ["Glicemia de jejum", "mg/dL", 70, 99], ["Hemoglobina glicada (HbA1c)", "%", "", 5.6], ["Insulina de jejum", "µUI/mL", 2.6, 24.9],
  ["Colesterol total", "mg/dL", "", 190], ["HDL", "mg/dL", 40, ""], ["LDL", "mg/dL", "", 130], ["Triglicerídeos", "mg/dL", "", 150],
  ["TGO (AST)", "U/L", "", 40], ["TGP (ALT)", "U/L", "", 41], ["Creatinina", "mg/dL", 0.6, 1.3], ["Ureia", "mg/dL", 15, 45], ["Ácido úrico", "mg/dL", 2.4, 7.0],
  ["TSH", "µUI/mL", 0.4, 4.5], ["T4 livre", "ng/dL", 0.9, 1.8], ["Vitamina D (25-OH)", "ng/mL", 20, ""], ["Vitamina B12", "pg/mL", 200, 900],
  ["Ferritina", "ng/mL", "", ""], ["Hemoglobina", "g/dL", "", ""], ["PCR ultrassensível", "mg/L", "", ""]
];

// ---------------------------------------------------------------- dados auxiliares
let BIB = null;
async function biblioteca(forcar = false) { if (!BIB || forcar) BIB = (await api("/prof/biblioteca")).itens; return BIB; }
async function todosAlimentos() {
  const proprios = (await biblioteca().catch(() => [])).filter(i => i.tipo === "alimento").map(i => ({ id: "p-" + i.id, n: i.titulo, g: i.conteudo.grupo || "outros", kcal: nv(i.conteudo.kcal) || 0, cho: nv(i.conteudo.cho) || 0, ptn: nv(i.conteudo.ptn) || 0, lip: nv(i.conteudo.lip) || 0, fib: nv(i.conteudo.fib) || 0, m: i.conteudo.medida ? [i.conteudo.medida, nv(i.conteudo.medidaG) || 100] : null, proprio: true }));
  return [...proprios, ...ALIMENTOS];
}
const semAc = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function ultima(itens, tipo) { return itens.filter(i => i.tipo === tipo).sort((a, b) => b.data.localeCompare(a.data) || String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)))[0] || null; }
function dadosCorpo(itens, perfil) {
  const av = ultima(itens, "avaliacao")?.conteudo;
  return { peso: nv(av?.medidas?.peso), altura: nv(av?.medidas?.altura), massaMagra: av?.resultados?.massaMagra ?? null, sexo: perfil?.sexo === "M" || perfil?.sexo === "F" ? perfil.sexo : av?.sexo || "",
    idade: C.idadeEm(perfil?.nascimento) ?? (nv(av?.idade) ?? null) };
}

// ================================================================= ABA "NUTRIÇÃO" NA FICHA DO PACIENTE
export async function abaNutricao(area, pac) {
  area.replaceChildren(esqueleto(3, 70));
  const d = await api("/prof/nutri/paciente/" + encodeURIComponent(pac.id));
  const pode = d.perfil.vinculado;
  const novo = tipo => () => { location.hash = `#pacientes/${pac.id}/ferramenta/${tipo}/novo`; };
  const grade = h("div", { class: "ferr-grade" }, Object.entries(TIPOS).map(([k, T]) => {
    const n = d.itens.filter(i => i.tipo === k).length;
    return h("button", { type: "button", class: "ferr-bt c-" + T.cor, disabled: !pode, onclick: novo(k) }, h("span", { class: "fi" }, ic(T.icone)), h("b", {}, T.curto), h("small", {}, n ? `${n} registro${n === 1 ? "" : "s"}` : "Criar"));
  }));
  const lista = h("div");
  const pinta = () => {
    const grupos = Object.keys(TIPOS).map(k => [k, d.itens.filter(i => i.tipo === k)]).filter(([, l]) => l.length);
    lista.replaceChildren(...(grupos.length ? grupos.map(([k, l]) => h("div", { class: "ferr-grupo" }, h("h4", { class: "rot" }, TIPOS[k].nome),
      k === "avaliacao" && l.length > 1 ? evolucaoAvaliacoes(l) : null,
      k === "exames" && l.length > 1 ? evolucaoExames(l) : null,
      h("ul", { class: "lista" }, l.map(i => linhaItem(i, pac, d, pinta)))))
      : [vazio("clipboard", "Nenhuma ferramenta usada ainda", pode ? "Comece por uma avaliação antropométrica ou um plano alimentar." : "Registre um atendimento com este paciente para usar as ferramentas.")]));
  };
  pinta();
  area.replaceChildren(h("p", { class: "rot mb" }, "Tudo aqui é visível só para você. O paciente vê apenas o que você liberar, na área \"Meu plano\"."), grade, lista);
}
function linhaItem(i, pac, d, repinta) {
  const T = TIPOS[i.tipo];
  const resumo = resumoItem(i);
  return h("li", { class: "item branco" },
    h("span", { class: "ferr-ic c-" + T.cor }, ic(T.icone)),
    h("a", { class: "corpo", href: `#pacientes/${pac.id}/ferramenta/${i.tipo}/${i.id}` }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(i.data)), resumo ? h("span", {}, resumo) : null)),
    h("div", { class: "dir" },
      LIBERAVEIS.includes(i.tipo) ? h("span", { class: "etq " + (i.liberado ? "etq-verde" : "etq-cinza") }, i.liberado ? "Liberado" : "Só você") : null,
      h("button", { class: "bt bt-lin bt-xs", "aria-label": "Imprimir " + i.titulo, onclick: () => imprimirItem(i, pac.nome) }, ic("baixar"), "PDF"),
      h("button", { class: "bt bt-ghost bt-xs", "aria-label": "Mais ações", onclick: () => acoesItem(i, pac, d, repinta) }, "Mais")));
}
function resumoItem(i) {
  const c = i.conteudo || {};
  if (i.tipo === "avaliacao") return [c.medidas?.peso && `${numBR(c.medidas.peso)} kg`, c.resultados?.imc && `IMC ${f1(c.resultados.imc)}`, c.resultados?.gordura != null && `${f1(c.resultados.gordura)}% gordura`].filter(Boolean).join(" · ");
  if (i.tipo === "gasto") return c.resultados?.vet ? `VET ${f0(c.resultados.vet)} kcal` : "";
  if (i.tipo === "plano" || i.tipo === "recordatorio") { const t = totaisPlano(c).dia; return [`${(c.refeicoes || []).length} refeições`, c.modo !== "qualitativo" && t.kcal ? `${f0(t.kcal)} kcal` : ""].filter(Boolean).join(" · "); }
  if (i.tipo === "prescricao") return `${(c.itens || []).filter(x => x.nome).length} item(ns)`;
  if (i.tipo === "pedido_exames") return `${(c.exames || []).length} exame(s)`;
  if (i.tipo === "exames") { const fora = (c.itens || []).filter(x => ["alto", "baixo"].includes(foraFaixa(x))).length; return `${(c.itens || []).length} resultado(s)${fora ? ` · ${fora} fora da faixa` : ""}`; }
  if (i.tipo === "metas") return `${(c.itens || []).filter(x => x.texto).length} meta(s)`;
  return "";
}
function acoesItem(i, pac, d, repinta) {
  const corpo = h("div", { class: "grade" });
  const m = modal(i.titulo, `${TIPOS[i.tipo].nome} · ${dataBR(i.data)}`, corpo);
  const feito = async (fn, txt) => { try { await fn(); toast(txt); m.fechar(); window.dispatchEvent(new HashChangeEvent("hashchange")); } catch (e) { sair401(e); toast(e.message, true); } };
  corpo.append(
    h("a", { class: "bt bt-pri", href: `#pacientes/${pac.id}/ferramenta/${i.tipo}/${i.id}`, onclick: () => m.fechar() }, ic("editar"), "Abrir e editar"),
    LIBERAVEIS.includes(i.tipo) ? h("button", { class: "bt bt-sec", onclick: () => feito(() => api(`/prof/nutri/item/${i.id}/liberar`, { metodo: "POST", dados: { liberar: !i.liberado } }), i.liberado ? "Ocultado do paciente." : "Liberado ao paciente.") },
      ic(i.liberado ? "olhox" : "olho"), i.liberado ? "Ocultar do paciente" : "Liberar ao paciente") : null,
    h("button", { class: "bt bt-lin", onclick: () => feito(() => api(`/prof/nutri/item/${i.id}/duplicar`, { metodo: "POST", dados: { paciente_id: pac.id, titulo: i.titulo + " (cópia)" } }), "Cópia criada.") }, ic("copiar"), "Duplicar para este paciente"),
    MODELO_DE[i.tipo] ? h("button", { class: "bt bt-lin", onclick: () => feito(async () => { await api(`/prof/nutri/item/${i.id}/duplicar`, { metodo: "POST", dados: { titulo: i.titulo } }); BIB = null; }, "Salvo na sua biblioteca.") }, ic("docs"), "Salvar como modelo na biblioteca") : null,
    h("button", { class: "bt bt-perigo", onclick: async () => { if (!await confirmar("Remover registro?", `"${i.titulo}" sai da ficha${i.liberado ? " e da área do paciente" : ""}.`, "Remover", true)) return; feito(() => api(`/prof/nutri/item/${i.id}/remover`, { metodo: "POST", dados: {} }), "Registro removido."); } }, ic("x"), "Remover"));
}
export function imprimirItem(i, pacienteNome) {
  imprimir({ titulo: i.titulo || TIPOS[i.tipo]?.nome, paciente: pacienteNome, profissional: PROF?.nome, registro: PROF?.registro, data: i.data, corpo: verItem(i.tipo, i.conteudo) });
}
function evolucaoAvaliacoes(l) {
  const pts = [...l].sort((a, b) => a.data.localeCompare(b.data)).map(i => ({ data: i.data, peso: nv(i.conteudo.medidas?.peso), imc: C.arred(i.conteudo.resultados?.imc, 1), gordura: C.arred(i.conteudo.resultados?.gordura, 1), massaMagra: C.arred(i.conteudo.resultados?.massaMagra, 1), cintura: nv(i.conteudo.medidas?.cintura) }));
  const campos = [["peso", "Peso", "kg"], ["gordura", "% gordura", "%"], ["massaMagra", "Massa magra", "kg"], ["cintura", "Cintura", "cm"], ["imc", "IMC", ""]];
  const graf = h("div"), seg = h("div", { class: "seg mb", role: "group" }, campos.map(([c, r, un], i) => h("button", { type: "button", "aria-pressed": String(i === 0), onclick: ev => {
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false")); ev.currentTarget.setAttribute("aria-pressed", "true"); graf.replaceChildren(grafico(pts, c, un) || vazio("grafico", "Poucos dados")); } }, r)));
  graf.replaceChildren(grafico(pts, "peso", "kg") || vazio("grafico", "Poucos dados"));
  const pri = pts[0], ult = pts[pts.length - 1];
  const dif = (k, un) => pri[k] != null && ult[k] != null ? h("div", { class: "nv-kpi" }, h("small", {}, campos.find(c => c[0] === k)[1]), h("b", {}, `${ult[k] - pri[k] > 0 ? "+" : ""}${numBR(C.arred(ult[k] - pri[k], 1))} ${un}`), h("span", {}, `desde ${dataBR(pri.data)}`)) : null;
  return h("div", { class: "card mb ferr-evol" }, h("div", { class: "nv-kpis" }, dif("peso", "kg"), dif("gordura", "p.p."), dif("massaMagra", "kg"), dif("cintura", "cm")), seg, graf);
}
function evolucaoExames(l) {
  const ord = [...l].sort((a, b) => (a.conteudo.coleta || a.data).localeCompare(b.conteudo.coleta || b.data)).slice(-5);
  const nomes = [...new Set(ord.flatMap(i => (i.conteudo.itens || []).map(x => x.exame).filter(Boolean)))];
  if (!nomes.length) return null;
  return h("div", { class: "card mb" }, h("b", {}, "Evolução dos exames"), h("div", { class: "tab-wrap" }, h("table", { class: "tabela nv-tab" },
    h("thead", {}, h("tr", {}, h("th", {}, "Exame"), ord.map(i => h("th", { class: "num" }, dataBR(i.conteudo.coleta || i.data))))),
    h("tbody", {}, nomes.map(nm => h("tr", {}, h("td", {}, nm), ord.map(i => { const r = (i.conteudo.itens || []).find(x => x.exame === nm); const st = r ? foraFaixa(r) : null;
      return h("td", { class: "num" + (st === "alto" || st === "baixo" ? " fora" : "") }, r ? `${numBR(r.valor)}${st === "alto" ? " ↑" : st === "baixo" ? " ↓" : ""}` : "–"); })))))));
}

// ================================================================= DIÁRIO ALIMENTAR (visão do profissional)
export async function abaDiario(area, pac) {
  area.replaceChildren(esqueleto(3, 70));
  const d = await api("/prof/nutri/paciente/" + encodeURIComponent(pac.id));
  const dias = [...new Set(d.diario.map(x => x.data))];
  const agua = dia => d.diario.filter(x => x.data === dia).reduce((t, x) => t + (x.agua || 0), 0);
  area.replaceChildren(h("p", { class: "rot mb" }, "Registros que o paciente faz na área dele (últimos 60 dias): refeições, fotos e água. Você pode deixar um retorno em cada registro."),
    dias.length ? dias.map(dia => h("div", { class: "diario-dia" }, h("h4", { class: "rot" }, `${dataBR(dia)}${agua(dia) ? ` · água ${numBR(C.arred(agua(dia) / 1000, 1))} L` : ""}`),
      h("ul", { class: "lista" }, d.diario.filter(x => x.data === dia).map(x => itemDiario(x, { prof: true, aoComentar: () => comentar(x, () => abaDiario(area, pac)) })))))
      : vazio("hist", "Nenhum registro no diário", "Quando o paciente registrar refeições na área dele, elas aparecem aqui."));
}
function comentar(x, recarregar) {
  const t = h("textarea", { rows: 4, maxlength: 1000, placeholder: "Ex.: Ótima escolha de proteína! Tente incluir uma porção de legumes no jantar." });
  t.value = x.comentario || "";
  const f = h("form", {}, campo("Seu retorno ao paciente", t, "O paciente recebe um aviso e vê o comentário no diário."), h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Enviar retorno")));
  const m = modal("Retorno no diário", `${REFEICOES[x.refeicao] || "Refeição"} · ${dataBR(x.data)}`, f);
  f.addEventListener("submit", async e => { e.preventDefault(); try { await enviando(f.querySelector("[type=submit]"), () => api(`/prof/diario/${x.id}/comentario`, { metodo: "POST", dados: { comentario: t.value } })); m.fechar(); toast("Retorno enviado."); recarregar(); } catch (err) { sair401(err); toast(err.message, true); } });
}

// ================================================================= EDITOR (página inteira)
// pid = paciente (ou null para biblioteca/calculadora); tipo; id = item ou "novo"
export async function editorFerramenta(el, pid, tipo, id, { biblioteca: bib = false } = {}) {
  estado.sujo = false; estado.salvar = null;
  let item = null, itens = [], perfil = null;
  if (pid) { const d = await api("/prof/nutri/paciente/" + encodeURIComponent(pid)); itens = d.itens; perfil = d.perfil; item = id && id !== "novo" ? itens.find(i => i.id === id) : null; if (id !== "novo" && !item) throw Object.assign(new Error("Registro não encontrado."), { status: 404 }); }
  else if (id && id !== "novo") { item = (await api("/prof/nutri/item/" + encodeURIComponent(id))).item; tipo = item.tipo; }
  const tipoVis = TIPO_DE_MODELO[tipo] || tipo;
  const T = TIPOS[tipoVis]; if (!T) throw Object.assign(new Error("Ferramenta desconhecida."), { status: 404 });
  const corpo = dadosCorpo(itens, perfil);
  const anterior = ultima(itens.filter(i => i.id !== item?.id), tipoVis);
  const ctx = { corpo, itens, perfil, anterior, item, tipo: tipoVis, avulso: !pid && !bib };
  const B = { avaliacao: edAvaliacao, gasto: edGasto, plano: edPlano, recordatorio: edPlano, prescricao: edPrescricao, pedido_exames: edPedido, exames: edExames, metas: edMetas, orientacao: edOrientacao }[tipoVis];
  const ed = await B(item?.conteudo || null, ctx);

  const voltarHref = pid ? `#pacientes/${pid}/nutricao` : bib ? "#biblioteca" : "#calculadoras";
  const aviso = h("div");
  const titulo = h("input", { maxlength: 120, valor: item?.titulo || (bib ? NOME_BIB[tipo] : T.nome), "aria-label": "Título" });
  const data = h("input", { type: "date", valor: item?.data || hoje(), max: tipoVis === "metas" ? null : somaDias(hoje(), 1), "aria-label": "Data" });
  const libera = h("input", { type: "checkbox", checked: Boolean(item?.liberado) });
  const podeLiberar = pid && LIBERAVEIS.includes(tipoVis);
  const status = h("span", { class: "salvo", role: "status" });
  const coletar = () => ({ tipo, titulo: titulo.value, data: data.value, conteudo: ed.coletar(), liberar: podeLiberar ? libera.checked : undefined });
  async function salvar(ev) {
    msg(aviso, "");
    try {
      const dados = coletar();
      const fn = async () => {
        if (item) await api(`/prof/nutri/item/${item.id}`, { metodo: "PUT", dados });
        else if (pid) { const r = await api(`/prof/nutri/paciente/${encodeURIComponent(pid)}`, { metodo: "POST", dados }); item = { id: r.id, tipo, liberado: dados.liberar }; history.replaceState(null, "", `#pacientes/${pid}/ferramenta/${tipo}/${r.id}`); }
        else { const r = await api("/prof/biblioteca", { metodo: "POST", dados }); item = { id: r.id, tipo }; BIB = null; history.replaceState(null, "", `#biblioteca/editar/${r.id}`); }
      };
      await (ev?.currentTarget ? enviando(ev.currentTarget, fn) : fn());
      estado.sujo = false; status.replaceChildren(ic("ok"), `Salvo às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`);
      toast(dados.liberar && podeLiberar ? "Salvo e liberado ao paciente." : "Salvo.");
      return true;
    } catch (e) { sair401(e); msg(aviso, e.message); toast(e.message, true); return false; }
  }
  estado.salvar = () => estado.sujo ? salvar() : Promise.resolve(true);
  const btSalvar = h("button", { type: "button", class: "bt bt-pri", onclick: salvar }, ic("ok"), "Salvar");
  const btImp = h("button", { type: "button", class: "bt bt-lin", onclick: () => imprimir({ titulo: titulo.value || T.nome, paciente: perfil?.nome, profissional: PROF?.nome, registro: PROF?.registro, data: data.value, corpo: verItem(tipoVis, ed.coletar()), assinatura: !ctx.avulso }) }, ic("baixar"), "Imprimir / PDF");
  const btModelo = pid && MODELO_DE[tipoVis] ? h("button", { type: "button", class: "bt bt-ghost", onclick: async ev => {
    try { await enviando(ev.currentTarget, () => api("/prof/biblioteca", { metodo: "POST", dados: { tipo: MODELO_DE[tipoVis], titulo: titulo.value, data: hoje(), conteudo: ed.coletar() } })); BIB = null; toast("Salvo como modelo na sua biblioteca."); } catch (e) { sair401(e); toast(e.message, true); }
  } }, ic("docs"), "Salvar como modelo") : null;
  const btCarregar = (pid || bib) && ed.aplicar && (MODELO_DE[tipoVis] || tipoVis === "orientacao") ? h("button", { type: "button", class: "bt bt-ghost", onclick: () => carregarModelo(tipoVis, ed) }, ic("subir"), tipoVis === "orientacao" ? "Usar material" : "Usar modelo") : null;
  const cab = h("div", { class: "ed-cab" },
    h("a", { class: "bt bt-ghost bt-sm", href: voltarHref, onclick: async e => { e.preventDefault(); if (estado.sujo && !await confirmar("Sair sem salvar?", "As alterações desta ferramenta ainda não foram salvas.", "Sair sem salvar", true)) return; estado.sujo = false; location.hash = voltarHref; } }, ic("seta"), pid ? perfil?.nome || "Paciente" : bib ? "Biblioteca" : "Calculadoras"),
    h("div", { class: "ed-tit" }, h("span", { class: "ferr-ic c-" + T.cor }, ic(T.icone)), h("div", {}, h("small", {}, bib ? NOME_BIB[tipo] : T.nome), ctx.avulso ? h("h2", {}, T.nome) : titulo)),
    ctx.avulso ? null : h("div", { class: "ed-meta" }, bib ? null : h("label", { class: "ed-data" }, h("span", {}, tipoVis === "exames" ? "Data do registro" : "Data"), data),
      podeLiberar ? h("label", { class: "check ed-libera" }, libera, h("span", {}, "Liberar ao paciente")) : null));
  const acoes = h("div", { class: "ed-acoes" }, ctx.avulso ? null : [btSalvar, status], btImp, btCarregar, btModelo);
  const raiz = h("div", { class: "editor-ferr" }, cab, aviso, ctx.avulso ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Calculadora rápida: nada é salvo. Para guardar na ficha, abra o paciente e use a aba Nutrição.")) : null, ed.el, acoes);
  el.replaceChildren(raiz);
  raiz.addEventListener("input", () => { if (!ctx.avulso) { estado.sujo = true; status.replaceChildren(ic("editar"), "Alterações não salvas"); } });
  raiz.addEventListener("change", () => { if (!ctx.avulso) estado.sujo = true; });
}

async function carregarModelo(tipo, ed) {
  const bib = await biblioteca(true).catch(() => []);
  const proprios = bib.filter(i => i.tipo === MODELO_DE[tipo]);
  const opcoes = tipo === "orientacao" ? [...MATERIAIS.map(m => ({ titulo: m.titulo, conteudo: { texto: m.texto }, padrao: true })), ...proprios] : proprios;
  const corpo = opcoes.length ? h("ul", { class: "lista" }, opcoes.map(o => h("li", {}, h("button", { type: "button", class: "item branco item-bt", onclick: () => { ed.aplicar(o.conteudo, o.titulo); m.fechar(); estado.sujo = true; toast("Aplicado. Ajuste o que precisar e salve."); } },
    ic(o.padrao ? "docs" : "clipboard"), h("div", { class: "corpo" }, h("b", {}, o.titulo), h("span", { class: "meta" }, o.padrao ? "Material da Corpus" : "Seu modelo")), ic("setad")))))
    : vazio("docs", "Nenhum modelo salvo", "Use \"Salvar como modelo\" em um registro ou crie na Biblioteca.");
  const m = modal(tipo === "orientacao" ? "Usar material educativo" : "Usar modelo", tipo === "orientacao" ? "O texto entra no campo e pode ser editado." : "O conteúdo do modelo substitui o que está na tela.", corpo, { largo: true });
}

// ---------- utilidades de formulário
const numIn = (nome, valor, ph = "") => h("input", { name: nome, type: "text", inputmode: "decimal", autocomplete: "off", placeholder: ph, valor: valor == null ? "" : String(valor).replace(".", ",") });
const ler = (form, nome) => nv(form.elements[nome]?.value);
const sexoSel = v => h("select", { name: "sexo" }, h("option", { value: "" }, "Escolha"), h("option", { value: "F", selected: v === "F" }, "Feminino"), h("option", { value: "M", selected: v === "M" }, "Masculino"));
function painelRes(titulo) { const corpo = h("div", { class: "res-corpo" }); return { el: h("aside", { class: "card res" }, h("div", { class: "card-t" }, ic("grafico"), h("h3", {}, titulo)), corpo), corpo }; }
const linhaRes = (rot, val, sub, cls = "") => h("div", { class: "res-l " + cls }, h("span", {}, rot), h("b", {}, val), sub ? h("small", {}, sub) : null);
const fs = (titulo, ...f) => h("fieldset", { class: "ed-fs" }, h("legend", {}, h("h4", {}, titulo)), ...f);

// ================================================================= AVALIAÇÃO ANTROPOMÉTRICA
function edAvaliacao(c, ctx) {
  c = c || {}; const m = c.medidas || {}, dob = c.dobras || {};
  const form = h("form", { class: "ed-form", autocomplete: "off", onsubmit: e => e.preventDefault() });
  const protocolo = h("select", { name: "protocolo" }, h("option", { value: "" }, "Sem dobras (usar bioimpedância)"), Object.entries(C.PROTOCOLOS).map(([k, p]) => h("option", { value: k, selected: c.protocolo === k }, p.nome)));
  form.append(
    fs("Dados para os cálculos", h("div", { class: "g3" }, campo("Sexo", sexoSel(c.sexo || ctx.corpo.sexo)), campo("Idade (anos)", numIn("idade", c.idade ?? ctx.corpo.idade)), campo("Peso (kg)", numIn("peso", m.peso)))),
    fs("Medidas", h("div", { class: "g3" }, campo("Altura (cm)", numIn("altura", m.altura ?? ctx.corpo.altura)), ...["pescoco", "braco", "cintura", "abdomen", "quadril", "coxa", "panturrilha"].map(k => campo(`${ROT_MEDIDAS[k][0]} (cm)`, numIn(k, m[k]))))),
    fs("Dobras cutâneas (mm)", campo("Protocolo", protocolo), h("div", { class: "g3 dobras" }, Object.entries(C.DOBRAS).map(([k, r]) => campo(r, numIn("d_" + k, dob[k]))))),
    fs("Bioimpedância (opcional)", h("div", { class: "g3" }, ["bio_gordura", "bio_massa_magra", "bio_agua", "bio_visceral", "bio_tmb"].map(k => campo(`${ROT_MEDIDAS[k][0]}${ROT_MEDIDAS[k][1] === "nível" ? "" : ` (${ROT_MEDIDAS[k][1]})`}`, numIn(k, m[k]))))),
    fs("Observações", h("textarea", { name: "obs", rows: 3, maxlength: 3000, placeholder: "Condições da avaliação, aparelho usado, observações." }, c.obs || "")));
  const res = painelRes("Resultados");
  function calcular() {
    const sexo = form.elements.sexo.value, idade = ler(form, "idade"), peso = ler(form, "peso"), alt = ler(form, "altura");
    const medidas = { peso, altura: alt }; for (const k of Object.keys(ROT_MEDIDAS)) if (!["peso", "altura"].includes(k)) medidas[k] = ler(form, k);
    const dobras = Object.fromEntries(Object.keys(C.DOBRAS).map(k => [k, ler(form, "d_" + k)]));
    const r = {}; r.imc = C.imc(peso, alt); r.classeImc = C.classeImc(r.imc, idade);
    r.riscoCintura = C.riscoCintura(medidas.cintura, sexo);
    r.rcq = C.rcq(medidas.cintura, medidas.quadril); r.riscoRcq = C.riscoRcq(r.rcq, sexo);
    r.rce = C.rce(medidas.cintura, alt); r.riscoRce = C.riscoRce(r.rce);
    const pg = form.elements.protocolo.value ? C.percentualGordura(form.elements.protocolo.value, sexo, idade, dobras) : null;
    if (pg) { r.gordura = pg.gordura; r.densidade = pg.densidade; r.somaDobras = pg.soma; r.fonteGordura = C.PROTOCOLOS[form.elements.protocolo.value].nome; }
    else if (medidas.bio_gordura != null) { r.gordura = medidas.bio_gordura; r.fonteGordura = "Bioimpedância"; }
    const comp = C.composicao(peso, r.gordura); if (comp) Object.assign(r, comp);
    if (!comp && medidas.bio_massa_magra) r.massaMagra = medidas.bio_massa_magra;
    r.classeGordura = C.classeGordura(r.gordura, sexo);
    r.pesoMin = C.pesoPorImc(18.5, alt); r.pesoMax = C.pesoPorImc(24.9, alt);
    for (const k of Object.keys(r)) if (typeof r[k] === "number") r[k] = C.arred(r[k], 3);
    return { sexo, idade, medidas, dobras, protocolo: form.elements.protocolo.value, obs: form.elements.obs.value, resultados: r };
  }
  function pintar() {
    const d = calcular(), r = d.resultados, A = ctx.anterior?.conteudo;
    // destaca as dobras exigidas pelo protocolo
    const pedidas = C.PROTOCOLOS[d.protocolo]?.dobras[d.sexo] || [];
    form.querySelectorAll(".dobras .campo").forEach((cp, i) => cp.classList.toggle("pedida", pedidas.includes(Object.keys(C.DOBRAS)[i])));
    const dif = (atual, ant, un) => atual != null && ant != null ? `${atual - ant > 0 ? "+" : ""}${numBR(C.arred(atual - ant, 1))} ${un} vs ${dataBR(ctx.anterior.data)}` : "";
    res.corpo.replaceChildren(
      r.imc ? linhaRes("IMC", `${f1(r.imc)} kg/m²`, r.classeImc, /Eutrofia/.test(r.classeImc) ? "ok" : "at") : h("p", { class: "rot" }, "Informe peso e altura para ver o IMC."),
      r.pesoMin ? linhaRes("Peso para IMC 18,5 a 24,9", `${f1(r.pesoMin)} a ${f1(r.pesoMax)} kg`, "Referência para adultos") : null,
      d.medidas.peso && A ? linhaRes("Variação de peso", dif(d.medidas.peso, nv(A.medidas?.peso), "kg") || "–") : null,
      r.gordura != null ? linhaRes("% de gordura", `${f1(r.gordura)}%`, [r.fonteGordura, r.classeGordura].filter(Boolean).join(" · "), r.classeGordura === "Adequado" ? "ok" : "at") : d.protocolo ? h("p", { class: "rot" }, "Preencha sexo, idade e as dobras destacadas.") : null,
      r.gordura != null && A?.resultados?.gordura != null ? linhaRes("Variação da gordura", dif(r.gordura, A.resultados.gordura, "p.p.")) : null,
      r.massaMagra ? linhaRes("Massa magra", `${f1(r.massaMagra)} kg`, r.massaGorda ? `Massa gorda ${f1(r.massaGorda)} kg` : "") : null,
      r.riscoCintura ? linhaRes("Cintura", `${numBR(d.medidas.cintura)} cm`, r.riscoCintura, /Sem/.test(r.riscoCintura) ? "ok" : "at") : null,
      r.rcq ? linhaRes("Relação cintura/quadril", numBR(C.arred(r.rcq, 2)), r.riscoRcq, r.riscoRcq === "Adequado" ? "ok" : "at") : null,
      r.rce ? linhaRes("Relação cintura/altura", numBR(C.arred(r.rce, 2)), r.riscoRce, r.riscoRce === "Adequado" ? "ok" : "at") : null,
      r.somaDobras ? linhaRes("Soma das dobras", `${f1(r.somaDobras)} mm`, r.densidade ? `Densidade ${numBR(C.arred(r.densidade, 4))} g/ml (Siri)` : "") : null);
  }
  form.addEventListener("input", pintar); form.addEventListener("change", pintar); pintar();
  return { el: h("div", { class: "ed-duo" }, form, res.el), coletar: calcular };
}

// ================================================================= GASTO ENERGÉTICO
function edGasto(c, ctx) {
  c = c || {};
  const form = h("form", { class: "ed-form", autocomplete: "off", onsubmit: e => e.preventDefault() });
  const eq = h("select", { name: "equacao" }, Object.entries(C.EQUACOES).map(([k, e]) => h("option", { value: k, selected: (c.equacao || "mifflin") === k }, e.nome)));
  const fa = h("select", { name: "fa" }, Object.entries(C.ATIVIDADE).map(([k, r]) => h("option", { value: k, selected: String(c.fa || "1.375") === k }, r)));
  const modo = h("select", { name: "modo" }, h("option", { value: "pct", selected: c.modo !== "gkg" }, "Proteína em % do VET"), h("option", { value: "gkg", selected: c.modo === "gkg" }, "Proteína em g/kg de peso"));
  form.append(
    fs("Dados do paciente", h("div", { class: "g3" }, campo("Sexo", sexoSel(c.sexo || ctx.corpo.sexo)), campo("Idade (anos)", numIn("idade", c.idade ?? ctx.corpo.idade)), campo("Peso (kg)", numIn("peso", c.peso ?? ctx.corpo.peso)),
      campo("Altura (cm)", numIn("altura", c.altura ?? ctx.corpo.altura)), campo("Massa magra (kg)", numIn("massaMagra", c.massaMagra ?? (ctx.corpo.massaMagra != null ? C.arred(ctx.corpo.massaMagra, 1) : null)), "Para Katch-McArdle e Cunningham."))),
    fs("Cálculo", h("div", { class: "g3" }, campo("Equação da TMB", eq), campo("Nível de atividade", fa), campo("Ajuste do VET (kcal)", numIn("ajuste", c.ajuste, "Ex.: -400 ou 300"), "Negativo para déficit, positivo para superávit."))),
    fs("Macronutrientes", h("div", { class: "g3" }, campo("Forma de definir a proteína", modo), campo("Proteína (% do VET)", numIn("ptnPct", c.ptnPct ?? 20)), campo("Proteína (g/kg)", numIn("ptnGkg", c.ptnGkg ?? 1.6)),
      campo("Gorduras (% do VET)", numIn("lipPct", c.lipPct ?? 30)), campo("Água (ml por kg)", numIn("mlKg", c.mlKg ?? 35)))),
    fs("Observações", h("textarea", { name: "obs", rows: 3, maxlength: 3000 }, c.obs || "")));
  const res = painelRes("Resultados");
  function calcular() {
    const v = { sexo: form.elements.sexo.value, idade: ler(form, "idade"), peso: ler(form, "peso"), altura: ler(form, "altura"), massaMagra: ler(form, "massaMagra") };
    const equacao = eq.value, faV = Number(fa.value), ajuste = ler(form, "ajuste") || 0;
    const tm = C.tmb(equacao, v), get = tm ? tm * faV : null, vet = get ? get + ajuste : null;
    const mac = C.macros(vet, { modo: modo.value, ptnPct: ler(form, "ptnPct") ?? 20, lipPct: ler(form, "lipPct") ?? 30, ptnGkg: ler(form, "ptnGkg") ?? 1.6, peso: v.peso });
    const todas = Object.fromEntries(Object.keys(C.EQUACOES).map(k => [k, C.arred(C.tmb(k, v), 0)]));
    return { ...v, equacao, fa: faV, ajuste, modo: modo.value, ptnPct: ler(form, "ptnPct"), ptnGkg: ler(form, "ptnGkg"), lipPct: ler(form, "lipPct"), mlKg: ler(form, "mlKg") || 35, obs: form.elements.obs.value,
      resultados: { tmb: C.arred(tm, 0), get: C.arred(get, 0), vet: C.arred(vet, 0), macros: mac ? Object.fromEntries(Object.entries(mac).map(([k, x]) => [k, C.arred(x, 1)])) : null, agua: C.arred(C.agua(v.peso, ler(form, "mlKg") || 35), 0), todas } };
  }
  function pintar() {
    const d = calcular(), r = d.resultados;
    const falta = C.EQUACOES[d.equacao].precisa.filter(k => !d[k] && d[k] !== 0);
    res.corpo.replaceChildren(
      r.tmb ? [linhaRes("Taxa metabólica basal", `${f0(r.tmb)} kcal`, C.EQUACOES[d.equacao].nome), linhaRes("Gasto energético total", `${f0(r.get)} kcal`, `TMB × ${numBR(d.fa)}`),
        linhaRes("VET planejado", `${f0(r.vet)} kcal`, d.ajuste ? `Ajuste de ${d.ajuste > 0 ? "+" : ""}${d.ajuste} kcal` : "Sem ajuste", "ok")]
        : h("p", { class: "rot" }, `Para esta equação, informe: ${falta.map(k => ({ peso: "peso", altura: "altura", idade: "idade", sexo: "sexo", massaMagra: "massa magra" })[k]).join(", ")}.`),
      r.macros ? h("div", { class: "macro-barra", "aria-label": "Distribuição de macronutrientes" }, h("i", { class: "m-cho", style: null }), h("i", { class: "m-ptn" }), h("i", { class: "m-lip" })) : null,
      r.macros ? [linhaRes("Carboidratos", `${f0(r.macros.choG)} g`, `${f0(r.macros.choPct)}% · ${d.peso ? numBR(C.arred(r.macros.choG / d.peso, 1)) + " g/kg" : ""}`),
        linhaRes("Proteínas", `${f0(r.macros.ptnG)} g`, `${f0(r.macros.ptnPct)}% · ${d.peso ? numBR(C.arred(r.macros.ptnG / d.peso, 1)) + " g/kg" : ""}`),
        linhaRes("Gorduras", `${f0(r.macros.lipG)} g`, `${f0(r.macros.lipPct)}%`)] : null,
      r.agua ? linhaRes("Água sugerida", `${numBR(C.arred(r.agua / 1000, 1))} L/dia`, `${d.mlKg} ml/kg`) : null,
      h("div", { class: "res-todas" }, h("small", {}, "Comparativo das equações (TMB)"), h("ul", {}, Object.entries(r.todas).map(([k, x]) => h("li", { class: k === d.equacao ? "on" : "" }, h("span", {}, C.EQUACOES[k].nome), h("b", {}, x ? `${x} kcal` : "–"))))));
    const b = res.corpo.querySelector(".macro-barra");
    if (b) { b.children[0].style.width = r.macros.choPct + "%"; b.children[1].style.width = r.macros.ptnPct + "%"; b.children[2].style.width = r.macros.lipPct + "%"; }
    if (r.macros?.choPct < 0.5) res.corpo.prepend(h("p", { class: "msg msg-erro" }, "Proteína e gordura já somam o total de energia. Revise a distribuição."));
  }
  form.addEventListener("input", pintar); form.addEventListener("change", pintar); pintar();
  return { el: h("div", { class: "ed-duo" }, form, res.el), coletar: calcular };
}

// ================================================================= PLANO ALIMENTAR / RECORDATÓRIO
const REF_PADRAO = [["cafe", "07:00"], ["lanche_manha", "10:00"], ["almoco", "12:30"], ["lanche_tarde", "16:00"], ["jantar", "19:30"], ["ceia", "22:00"]];
async function edPlano(c, ctx) {
  const rec = ctx.tipo === "recordatorio";
  const base = await todosAlimentos();
  const gasto = ultima(ctx.itens, "gasto")?.conteudo?.resultados;
  const st = c ? structuredClone(c) : { modo: "calculado", meta: {}, refeicoes: REF_PADRAO.map(([t, hr]) => ({ tipo: t, nome: REFEICOES[t], hora: hr, itens: [], texto: "", subs: "" })), orientacoes: "", obs: "" };
  st.meta ||= {}; st.refeicoes ||= [];
  const wrap = h("div", { class: "plano" });
  const totais = h("div", { class: "plano-tot", role: "status" });
  const lista = h("div", { class: "plano-refs" });
  const modoSeg = h("div", { class: "seg", role: "group", "aria-label": "Forma do plano" }, [["calculado", rec ? "Com cálculo" : "Calculado (por alimentos)"], ["qualitativo", rec ? "Só descrição" : "Qualitativo (texto livre)"]].map(([v, r]) =>
    h("button", { type: "button", "aria-pressed": String((st.modo || "calculado") === v), onclick: ev => { st.modo = v; modoSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false")); ev.currentTarget.setAttribute("aria-pressed", "true"); estado.sujo = true; pintarTudo(); } }, r)));
  const metaIn = k => { const i = numIn("meta_" + k, st.meta[k] != null ? C.arred(st.meta[k], 0) : ""); i.addEventListener("input", () => { st.meta[k] = nv(i.value); pintarTotais(); }); return i; };
  const metas = rec ? null : fs("Meta do plano", h("div", { class: "g5" }, C.NUTRIENTES.map(([k, rot, un]) => campo(`${rot} (${un})`, metaIn(k)))),
    gasto?.vet ? h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => { st.meta = { kcal: gasto.vet, cho: gasto.macros?.choG, ptn: gasto.macros?.ptnG, lip: gasto.macros?.lipG, fib: st.meta.fib || 25 }; estado.sujo = true; pintarTudo(); } }, ic("grafico"), `Usar último gasto energético (${f0(gasto.vet)} kcal)`) : h("p", { class: "rot" }, "Dica: calcule o gasto energético do paciente para preencher a meta com um toque."));
  const orient = h("textarea", { rows: 4, maxlength: 4000, placeholder: rec ? "Observações sobre o recordatório (dia típico, fim de semana, etc.)." : "Ex.: beber água ao longo do dia, temperar com ervas, preferir preparações assadas." });
  orient.value = st.orientacoes || ""; orient.addEventListener("input", () => { st.orientacoes = orient.value; });
  const obs = h("textarea", { rows: 2, maxlength: 2000, placeholder: "Anotação interna (não aparece para o paciente)." });
  obs.value = st.obs || ""; obs.addEventListener("input", () => { st.obs = obs.value; });

  function pintarTotais() {
    if (st.modo === "qualitativo") { totais.replaceChildren(h("span", { class: "rot" }, "Plano qualitativo: sem cálculo de nutrientes.")); return; }
    const { dia } = totaisPlano(st);
    const pct = (k) => st.meta[k] ? Math.round(dia[k] / st.meta[k] * 100) : null;
    const dist = dia.kcal ? { cho: dia.cho * 4 / dia.kcal * 100, ptn: dia.ptn * 4 / dia.kcal * 100, lip: dia.lip * 9 / dia.kcal * 100 } : null;
    totais.replaceChildren(h("div", { class: "tot-grade" }, C.NUTRIENTES.map(([k, rot, un]) => { const p = pct(k);
      return h("div", { class: "tot " + (p == null ? "" : p > 110 ? "acima" : p < 90 ? "abaixo" : "ok") }, h("small", {}, rot), h("b", {}, `${f0(dia[k])} ${un}`), p != null ? h("span", { class: "tot-barra" }, h("i", { style: null })) : null, p != null ? h("em", {}, `${p}% da meta`) : null); })),
      dist ? h("small", { class: "tot-dist" }, `Distribuição: carboidratos ${f0(dist.cho)}% · proteínas ${f0(dist.ptn)}% · gorduras ${f0(dist.lip)}%${ctx.corpo.peso ? ` · proteína ${numBR(C.arred(dia.ptn / ctx.corpo.peso, 1))} g/kg` : ""}`) : null);
    totais.querySelectorAll(".tot-barra i").forEach((i, n) => { const k = C.NUTRIENTES.filter(([kk]) => st.meta[kk])[n]?.[0]; if (k) i.style.width = Math.min(100, pct(k)) + "%"; });
    lista.querySelectorAll("[data-kref]").forEach(s => { const r = st.refeicoes[Number(s.dataset.kref)]; if (r) s.textContent = `${f0(C.somar((r.itens || []).map(i => C.nutrientesItem(i.b, i.g))).kcal)} kcal`; });
    lista.querySelectorAll("[data-kit]").forEach(s => { const [ri, ii] = s.dataset.kit.split("-").map(Number); const it = st.refeicoes[ri]?.itens[ii]; if (it) s.textContent = f0(C.nutrientesItem(it.b, it.g).kcal); });
  }
  function pintarRef(ri) {
    const r = st.refeicoes[ri], qual = st.modo === "qualitativo";
    const nome = h("input", { class: "ref-nome", maxlength: 60, valor: r.nome || REFEICOES[r.tipo] || "", "aria-label": "Nome da refeição" }); nome.addEventListener("input", () => { r.nome = nome.value; });
    const hora = h("input", { type: "time", valor: r.hora || "", "aria-label": "Horário" }); hora.addEventListener("input", () => { r.hora = hora.value; });
    const mover = d => () => { const j = ri + d; if (j < 0 || j >= st.refeicoes.length) return; [st.refeicoes[ri], st.refeicoes[j]] = [st.refeicoes[j], st.refeicoes[ri]]; estado.sujo = true; pintarTudo(); };
    const texto = h("textarea", { rows: qual ? 4 : 2, maxlength: 3000, placeholder: qual ? "Descreva a refeição. Ex.: 1 fatia de pão integral com ovo mexido e 1 fruta." : "Observação da refeição (opcional)." }); texto.value = r.texto || ""; texto.addEventListener("input", () => { r.texto = texto.value; });
    const subs = h("textarea", { rows: 2, maxlength: 3000, placeholder: "Ex.: trocar o pão por 2 colheres de sopa de tapioca ou 1 unidade de batata-doce média." }); subs.value = r.subs || ""; subs.addEventListener("input", () => { r.subs = subs.value; });
    const itens = qual ? null : h("div", { class: "ref-itens" }, (r.itens || []).length ? h("table", { class: "tabela ref-tab" }, h("thead", {}, h("tr", {}, ["Alimento", "Medida caseira", "Gramas", "kcal", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, r.itens.map((it, ii) => {
        const g = numIn("g", it.g); g.classList.add("ref-g"); g.addEventListener("input", () => { it.g = nv(g.value); pintarTotais(); });
        const med = h("input", { class: "ref-med", maxlength: 60, valor: it.med || "", placeholder: "Ex.: 2 colheres de sopa" }); med.addEventListener("input", () => { it.med = med.value; });
        return h("tr", {}, h("td", { class: "ref-al" }, it.nome), h("td", {}, med), h("td", {}, g), h("td", { class: "num", dados: { kit: `${ri}-${ii}` } }, "0"),
          h("td", {}, h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover " + it.nome, onclick: () => { r.itens.splice(ii, 1); estado.sujo = true; pintarTudo(); } }, ic("x"))));
      }))) : null, buscaAlimento(base, al => { (r.itens ||= []).push({ aid: al.id, nome: al.n, g: al.m ? al.m[1] : 100, med: al.m ? `1 ${al.m[0]}` : "", b: { kcal: al.kcal, cho: al.cho, ptn: al.ptn, lip: al.lip, fib: al.fib } }); estado.sujo = true; pintarTudo(); }));
    return h("section", { class: "card ref" },
      h("div", { class: "ref-cab" }, nome, hora, qual ? null : h("span", { class: "etq etq-bege sem-ponto", dados: { kref: ri } }, "0 kcal"),
        h("div", { class: "ref-ord" }, h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Subir refeição", disabled: ri === 0, onclick: mover(-1) }, "↑"),
          h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Descer refeição", disabled: ri === st.refeicoes.length - 1, onclick: mover(1) }, "↓"),
          h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover refeição", onclick: async () => { if ((r.itens || []).length && !await confirmar("Remover refeição?", `"${r.nome}" e os alimentos dela saem do plano.`, "Remover", true)) return; st.refeicoes.splice(ri, 1); estado.sujo = true; pintarTudo(); } }, ic("x")))),
      itens, campo(qual ? "Descrição" : "Observação", texto), rec ? null : campo("Substituições", subs));
  }
  function pintarTudo() {
    lista.replaceChildren(...st.refeicoes.map((_, i) => pintarRef(i)), h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.refeicoes.push({ tipo: "outro", nome: "Nova refeição", hora: "", itens: [], texto: "", subs: "" }); estado.sujo = true; pintarTudo(); } }, ic("mais"), "Adicionar refeição"));
    pintarTotais();
  }
  wrap.append(h("div", { class: "plano-topo" }, modoSeg), metas, totais, lista,
    fs(rec ? "Observações do recordatório" : "Orientações gerais ao paciente", orient), rec ? null : fs("Anotação interna", obs));
  pintarTudo();
  return {
    el: wrap,
    coletar: () => structuredClone(st),
    aplicar: (conteudo) => { const novo = structuredClone(conteudo || {}); Object.keys(st).forEach(k => delete st[k]); Object.assign(st, { modo: "calculado", meta: {}, refeicoes: [], orientacoes: "", obs: "" }, novo);
      orient.value = st.orientacoes || ""; obs.value = st.obs || ""; modoSeg.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (st.modo !== "qualitativo"))));
      metas?.querySelectorAll("input").forEach((inp, i) => { const k = C.NUTRIENTES[i][0]; inp.value = st.meta[k] != null ? String(C.arred(st.meta[k], 0)) : ""; }); pintarTudo(); }
  };
}
// campo de busca de alimentos com lista de sugestões
function buscaAlimento(base, escolher) {
  const inp = h("input", { type: "search", placeholder: "Adicionar alimento: digite para buscar", "aria-label": "Buscar alimento", autocomplete: "off" });
  const ul = h("ul", { class: "sugest", role: "listbox", hidden: true });
  let ativo = -1, achados = [];
  const pinta = () => {
    const t = semAc(inp.value).trim();
    achados = t.length < 2 ? [] : base.filter(a => semAc(a.n).includes(t)).sort((a, b) => semAc(a.n).indexOf(t) - semAc(b.n).indexOf(t) || a.n.length - b.n.length).slice(0, 8);
    ul.replaceChildren(...achados.map((a, i) => h("li", { role: "option", "aria-selected": String(i === ativo), onmousedown: e => { e.preventDefault(); pegar(a); } },
      h("b", {}, a.n), h("small", {}, `${a.kcal} kcal · C ${numBR(a.cho)} · P ${numBR(a.ptn)} · G ${numBR(a.lip)} por 100 g${a.proprio ? " · seu alimento" : ""}`))));
    if (t.length >= 2 && !achados.length) ul.replaceChildren(h("li", { class: "nada" }, "Nenhum alimento encontrado. Cadastre em Banco de alimentos."));
    ul.hidden = t.length < 2;
  };
  const pegar = a => { escolher(a); inp.value = ""; ul.hidden = true; ativo = -1; };
  inp.addEventListener("input", () => { ativo = -1; pinta(); });
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { ativo = Math.min(achados.length - 1, ativo + 1); pinta(); e.preventDefault(); }
    if (e.key === "ArrowUp") { ativo = Math.max(0, ativo - 1); pinta(); e.preventDefault(); }
    if (e.key === "Enter") { e.preventDefault(); if (achados[ativo >= 0 ? ativo : 0]) pegar(achados[ativo >= 0 ? ativo : 0]); }
    if (e.key === "Escape") ul.hidden = true;
  });
  inp.addEventListener("blur", () => setTimeout(() => { ul.hidden = true; }, 150));
  return h("div", { class: "busca-al" }, h("label", { class: "busca" }, ic("lupa"), inp), ul);
}

// ================================================================= PRESCRIÇÃO
function edPrescricao(c, ctx) {
  const st = c ? structuredClone(c) : { itens: [{ nome: "", dose: "", posologia: "", duracao: "", obs: "" }], orientacoes: "" };
  st.itens ||= [];
  const lista = h("div", { class: "presc" });
  const orient = h("textarea", { rows: 3, maxlength: 3000, placeholder: "Ex.: tomar com água, junto a uma refeição. Suspender e avisar em caso de desconforto." });
  orient.value = st.orientacoes || ""; orient.addEventListener("input", () => { st.orientacoes = orient.value; });
  const inp = (it, k, ph, max = 200) => { const i = h("input", { maxlength: max, valor: it[k] || "", placeholder: ph }); i.addEventListener("input", () => { it[k] = i.value; }); return i; };
  function pintar() {
    lista.replaceChildren(...st.itens.map((it, i) => h("section", { class: "card presc-it" }, h("div", { class: "presc-n" }, String(i + 1)),
      h("div", { class: "presc-campos" }, campo("Suplemento ou fórmula", inp(it, "nome", "Nome e composição", 300)),
        h("div", { class: "g3" }, campo("Dose", inp(it, "dose", "Ex.: 1 cápsula / 30 g")), campo("Como usar", inp(it, "posologia", "Ex.: após o almoço")), campo("Duração", inp(it, "duracao", "Ex.: 60 dias"))),
        campo("Observação", inp(it, "obs", "Opcional", 400))),
      h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover item", onclick: () => { st.itens.splice(i, 1); estado.sujo = true; pintar(); } }, ic("x")))),
      h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.itens.push({ nome: "", dose: "", posologia: "", duracao: "", obs: "" }); pintar(); lista.querySelectorAll(".presc-it input")[(st.itens.length - 1) * 5]?.focus(); } }, ic("mais"), "Adicionar item"));
  }
  pintar();
  return { el: h("div", {}, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "A prescrição sai impressa com seu nome e registro profissional. Prescreva conforme as normas do seu conselho.")), lista, fs("Orientações", orient)),
    coletar: () => structuredClone(st), aplicar: conteudo => { Object.assign(st, { itens: [], orientacoes: "" }, structuredClone(conteudo || {})); orient.value = st.orientacoes || ""; pintar(); } };
}

// ================================================================= PEDIDO DE EXAMES
function edPedido(c) {
  c = c || {}; const marcados = new Set(c.exames || []);
  const form = h("form", { class: "ed-form", onsubmit: e => e.preventDefault() });
  const outros = h("textarea", { name: "outros", rows: 2, maxlength: 2000, placeholder: "Outros exames, um por linha." }, c.outros || "");
  const just = h("textarea", { name: "justificativa", rows: 2, maxlength: 2000, placeholder: "Ex.: acompanhamento nutricional; investigação de deficiência de ferro." }, c.justificativa || "");
  const jejum = h("select", { name: "jejum" }, ["", "Jejum de 8 horas.", "Jejum de 12 horas.", "Jejum conforme orientação do laboratório."].map(v => h("option", { value: v, selected: (c.jejum || "") === v }, v || "Sem orientação de jejum")));
  form.append(h("div", { class: "pedido-grade" }, Object.entries(PEDIDO_GRUPOS).map(([g, l]) => h("fieldset", { class: "card pedido-g" }, h("legend", {}, h("b", {}, g)),
    l.map(e => h("label", { class: "check" }, h("input", { type: "checkbox", name: "ex", value: e, checked: marcados.has(e) }), h("span", {}, e)))))),
    fs("Complemento", campo("Outros exames", outros), campo("Indicação clínica", just), campo("Preparo", jejum)));
  const coletar = () => ({ exames: [...form.querySelectorAll("input[name=ex]:checked")].map(i => i.value), outros: outros.value, justificativa: just.value, jejum: jejum.value });
  return { el: form, coletar };
}

// ================================================================= RESULTADOS DE EXAMES
function edExames(c, ctx) {
  const st = c ? structuredClone(c) : { coleta: hoje(), laboratorio: "", itens: [], obs: "" };
  st.itens ||= [];
  const coleta = h("input", { type: "date", valor: st.coleta || hoje(), max: hoje() }); coleta.addEventListener("input", () => { st.coleta = coleta.value; });
  const lab = h("input", { maxlength: 100, valor: st.laboratorio || "", placeholder: "Opcional" }); lab.addEventListener("input", () => { st.laboratorio = lab.value; });
  const obs = h("textarea", { rows: 3, maxlength: 3000, placeholder: "Interpretação e conduta a partir dos exames." }); obs.value = st.obs || ""; obs.addEventListener("input", () => { st.obs = obs.value; });
  const corpo = h("tbody");
  const anteriores = ctx.itens.filter(i => i.tipo === "exames" && i.id !== ctx.item?.id);
  const ultimoDe = nome => { for (const i of [...anteriores].sort((a, b) => (b.conteudo.coleta || b.data).localeCompare(a.conteudo.coleta || a.data))) { const r = (i.conteudo.itens || []).find(x => x.exame === nome); if (r) return `${numBR(r.valor)} em ${dataBR(i.conteudo.coleta || i.data)}`; } return ""; };
  function pintar() {
    corpo.replaceChildren(...st.itens.map((it, i) => {
      const cel = (k, ph, w) => { const x = k === "exame" || k === "unidade" ? h("input", { maxlength: 80, valor: it[k] ?? "", placeholder: ph }) : numIn(k, it[k], ph); if (w) x.style.width = w; x.addEventListener("input", () => { it[k] = k === "exame" || k === "unidade" ? x.value : x.value.trim(); flag(); }); return x; };
      const st2 = h("td", { class: "ex-st" });
      const flag = () => { const s = foraFaixa(it); st2.replaceChildren(s === "alto" ? h("span", { class: "etq etq-alerta" }, "Acima") : s === "baixo" ? h("span", { class: "etq etq-amar" }, "Abaixo") : s === "ok" ? h("span", { class: "etq etq-verde" }, "Na faixa") : ""); };
      flag();
      const ant = it.exame ? ultimoDe(it.exame) : "";
      return h("tr", {}, h("td", {}, cel("exame", "Exame"), ant ? h("small", { class: "ex-ant" }, `Anterior: ${ant}`) : null), h("td", {}, cel("valor", "Valor", "90px")), h("td", {}, cel("unidade", "Unidade", "90px")),
        h("td", {}, cel("min", "Mín.", "70px")), h("td", {}, cel("max", "Máx.", "70px")), st2,
        h("td", {}, h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover", onclick: () => { st.itens.splice(i, 1); estado.sujo = true; pintar(); } }, ic("x"))));
    }));
  }
  const add = h("select", { "aria-label": "Adicionar exame comum", onchange: e => { const p = EXAMES_COMUNS[Number(e.target.value)]; if (p) { st.itens.push({ exame: p[0], valor: "", unidade: p[1], min: p[2] === "" ? "" : String(p[2]), max: p[3] === "" ? "" : String(p[3]) }); estado.sujo = true; pintar(); } e.target.value = ""; } },
    h("option", { value: "" }, "+ Adicionar exame comum"), EXAMES_COMUNS.map((p, i) => h("option", { value: String(i) }, p[0])));
  const todos = h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: () => { const ja = new Set(st.itens.map(x => x.exame)); for (const p of EXAMES_COMUNS.slice(0, 15)) if (!ja.has(p[0])) st.itens.push({ exame: p[0], valor: "", unidade: p[1], min: p[2] === "" ? "" : String(p[2]), max: p[3] === "" ? "" : String(p[3]) }); estado.sujo = true; pintar(); } }, "Adicionar painel básico");
  pintar();
  return { el: h("div", {}, fs("Coleta", h("div", { class: "g2" }, campo("Data da coleta", coleta), campo("Laboratório", lab))),
    h("section", { class: "card" }, h("div", { class: "filtros" }, add, todos, h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { st.itens.push({ exame: "", valor: "", unidade: "", min: "", max: "" }); pintar(); } }, ic("mais"), "Outro exame")),
      h("div", { class: "tab-wrap" }, h("table", { class: "tabela ex-tab" }, h("thead", {}, h("tr", {}, ["Exame", "Resultado", "Unidade", "Ref. mín.", "Ref. máx.", "", ""].map(x => h("th", {}, x)))), corpo)),
      h("p", { class: "rot" }, "As referências sugeridas são valores usuais para adultos. Use sempre a referência do laudo do laboratório.")),
    fs("Interpretação", obs)), coletar: () => structuredClone(st) };
}

// ================================================================= METAS
function edMetas(c) {
  const st = c ? structuredClone(c) : { agua: "", itens: [{ texto: "", prazo: "", status: "andamento" }], obs: "" };
  st.itens ||= [];
  const lista = h("div");
  const agua = numIn("agua", st.agua, "Ex.: 2,5"); agua.addEventListener("input", () => { st.agua = nv(agua.value); });
  const obs = h("textarea", { rows: 3, maxlength: 3000 }); obs.value = st.obs || ""; obs.addEventListener("input", () => { st.obs = obs.value; });
  function pintar() {
    lista.replaceChildren(...st.itens.map((it, i) => {
      const t = h("input", { maxlength: 200, valor: it.texto || "", placeholder: "Ex.: incluir legumes no almoço e no jantar" }); t.addEventListener("input", () => { it.texto = t.value; });
      const pz = h("input", { type: "date", valor: it.prazo || "" }); pz.addEventListener("input", () => { it.prazo = pz.value; });
      const s = h("select", { onchange: e => { it.status = e.target.value; } }, [["andamento", "Em andamento"], ["atingida", "Atingida"], ["ajustar", "Ajustar"]].map(([v, r]) => h("option", { value: v, selected: (it.status || "andamento") === v }, r)));
      return h("div", { class: "meta-l" }, campo(`Meta ${i + 1}`, t), campo("Prazo", pz), campo("Situação", s), h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover meta", onclick: () => { st.itens.splice(i, 1); estado.sujo = true; pintar(); } }, ic("x")));
    }), h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.itens.push({ texto: "", prazo: "", status: "andamento" }); pintar(); } }, ic("mais"), "Adicionar meta"));
  }
  pintar();
  return { el: h("div", {}, fs("Hidratação", h("div", { class: "g3" }, campo("Água por dia (litros)", agua))), fs("Metas combinadas", lista), fs("Observações", obs)), coletar: () => structuredClone(st) };
}

// ================================================================= ORIENTAÇÕES
function edOrientacao(c) {
  const t = h("textarea", { rows: 14, maxlength: 6000, placeholder: "Escreva as orientações ao paciente ou use um material educativo pronto." });
  t.value = c?.texto || "";
  return { el: fs("Texto ao paciente", t), coletar: () => ({ texto: t.value }), aplicar: (conteudo) => { t.value = (t.value.trim() ? t.value.trim() + "\n\n" : "") + (conteudo?.texto || ""); } };
}

// ================================================================= TELA: CALCULADORAS
export async function telaCalculadoras(el, args) {
  const tipo = ["avaliacao", "gasto"].includes(args?.[0]) ? args[0] : "avaliacao";
  const area = h("div");
  el.replaceChildren(cabecalho("Calculadoras", "Cálculos rápidos sem paciente: composição corporal, IMC e gasto energético."),
    h("div", { class: "seg mb", role: "group" }, [["avaliacao", "Composição corporal e IMC"], ["gasto", "Gasto energético e macros"]].map(([k, r]) => h("button", { type: "button", onclick: () => { location.hash = "#calculadoras/" + k; }, "aria-pressed": String(tipo === k) }, r))), area);
  await editorFerramenta(area, null, tipo, null);
}

// ================================================================= TELA: BANCO DE ALIMENTOS
const FAL = { q: "", g: "" };
export async function telaAlimentos(el) {
  await biblioteca(true).catch(() => []);
  const base = await todosAlimentos();
  const area = h("div");
  const busca = h("input", { type: "search", placeholder: "Buscar alimento", valor: FAL.q, "aria-label": "Buscar alimento" });
  const chips = h("div", { class: "chips", role: "group" }, [["", "Todos"], ["proprio", "Meus alimentos"], ...Object.entries(GRUPOS)].map(([k, r]) => h("button", { type: "button", class: "chip", "aria-pressed": String(FAL.g === k), onclick: e => { FAL.g = k; chips.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); pinta(); } }, r)));
  const pinta = () => {
    const t = semAc(FAL.q).trim();
    const l = base.filter(a => (!FAL.g || (FAL.g === "proprio" ? a.proprio : a.g === FAL.g)) && (!t || semAc(a.n).includes(t)));
    area.replaceChildren(l.length ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela al-tab" }, h("thead", {}, h("tr", {}, ["Alimento (100 g)", "kcal", "Carb. (g)", "Prot. (g)", "Gord. (g)", "Fibra (g)", "Medida caseira", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, l.slice(0, 200).map(a => h("tr", {}, h("td", {}, h("b", {}, a.n), h("small", { class: "al-g" }, a.proprio ? "Seu alimento" : GRUPOS[a.g] || "")), ...["kcal", "cho", "ptn", "lip", "fib"].map(k => h("td", { class: "num" }, numBR(a[k]))),
        h("td", {}, a.m ? `${a.m[0]} (${numBR(a.m[1])} g)` : "–"),
        h("td", {}, a.proprio ? h("button", { class: "bt bt-ghost bt-xs", onclick: () => alimentoForm(BIB.find(i => "p-" + i.id === a.id), () => telaAlimentos(el)) }, "Editar") : null))))))
      : vazio("lupa", "Nenhum alimento encontrado", "Cadastre o alimento com os valores do rótulo ou da tabela que você usa.", h("button", { class: "bt bt-sec bt-sm", onclick: () => alimentoForm(null, () => telaAlimentos(el)) }, "Cadastrar alimento")));
  };
  let tb; busca.addEventListener("input", () => { clearTimeout(tb); tb = setTimeout(() => { FAL.q = busca.value; pinta(); }, 200); });
  el.replaceChildren(cabecalho("Banco de alimentos", `${ALIMENTOS.length} alimentos de referência por 100 g, mais os que você cadastrar. Usado no plano alimentar e no recordatório.`,
    h("button", { class: "bt bt-pri", onclick: () => alimentoForm(null, () => telaAlimentos(el)) }, ic("mais"), "Novo alimento")),
    h("section", { class: "card" }, chips, h("div", { class: "filtros" }, h("label", { class: "busca" }, ic("lupa"), busca)), area,
      h("p", { class: "rot", style: null }, "Valores médios de referência de tabelas de composição de alimentos (como TACO e USDA). Industrializados variam: confira o rótulo.")));
  pinta();
}
function alimentoForm(item, depois) {
  const c = item?.conteudo || {};
  const aviso = h("div");
  const f = h("form", {}, aviso, campo("Nome do alimento", h("input", { name: "titulo", required: true, maxlength: 120, valor: item?.titulo || "" })),
    campo("Grupo", h("select", { name: "grupo" }, Object.entries(GRUPOS).map(([k, r]) => h("option", { value: k, selected: (c.grupo || "outros") === k }, r)))),
    h("p", { class: "rot" }, "Valores por 100 g (ou 100 ml)."),
    h("div", { class: "g3" }, [["kcal", "Energia (kcal)"], ["cho", "Carboidratos (g)"], ["ptn", "Proteínas (g)"], ["lip", "Gorduras (g)"], ["fib", "Fibras (g)"]].map(([k, r]) => campo(r, numIn(k, c[k])))),
    h("div", { class: "g2" }, campo("Medida caseira (opcional)", h("input", { name: "medida", maxlength: 60, valor: c.medida || "", placeholder: "Ex.: fatia" })), campo("Peso da medida (g)", numIn("medidaG", c.medidaG))),
    h("div", { class: "modal-acoes" }, item ? h("button", { type: "button", class: "bt bt-perigo", onclick: async () => { if (!await confirmar("Remover alimento?", "Planos já salvos continuam com os valores usados.", "Remover", true)) return; await api(`/prof/nutri/item/${item.id}/remover`, { metodo: "POST", dados: {} }); BIB = null; m.fechar(); toast("Alimento removido."); depois(); } }, "Remover") : null,
      h("button", { class: "bt bt-pri", type: "submit" }, "Salvar alimento")));
  const m = modal(item ? "Editar alimento" : "Novo alimento", "Fica disponível só para você, no plano alimentar e no recordatório.", f);
  f.addEventListener("submit", async e => {
    e.preventDefault(); const d = valores(f);
    const conteudo = { grupo: d.grupo, kcal: nv(d.kcal), cho: nv(d.cho), ptn: nv(d.ptn), lip: nv(d.lip), fib: nv(d.fib), medida: d.medida, medidaG: nv(d.medidaG) };
    if (conteudo.kcal == null) return msg(aviso, "Informe ao menos a energia (kcal).");
    try { await enviando(f.querySelector("[type=submit]"), () => item ? api(`/prof/nutri/item/${item.id}`, { metodo: "PUT", dados: { titulo: d.titulo, conteudo } }) : api("/prof/biblioteca", { metodo: "POST", dados: { tipo: "alimento", titulo: d.titulo, conteudo } }));
      BIB = null; m.fechar(); toast("Alimento salvo."); depois(); } catch (err) { sair401(err); msg(aviso, err.message); }
  });
}

// ================================================================= TELA: BIBLIOTECA
export async function telaBiblioteca(el) {
  const itens = await biblioteca(true);
  const linhaBib = (i, tipo) => {
    const res = resumoItem({ ...i, tipo: TIPO_DE_MODELO[tipo] });
    const remover = async () => { if (!await confirmar("Remover da biblioteca?", `"${i.titulo}" será removido. Registros de pacientes não mudam.`, "Remover", true)) return; await api(`/prof/nutri/item/${i.id}/remover`, { metodo: "POST", dados: {} }); BIB = null; toast("Removido."); telaBiblioteca(el); };
    return h("li", { class: "item branco" },
      h("a", { class: "corpo", href: "#biblioteca/editar/" + i.id }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, `Atualizado em ${dataBR(String(i.atualizadoEm).slice(0, 10))}`), res ? h("span", {}, res) : null)),
      h("div", { class: "dir" }, h("button", { class: "bt bt-lin bt-xs", onclick: () => usarComPaciente(i) }, ic("user"), "Usar com paciente"),
        h("button", { class: "bt bt-ghost bt-xs", "aria-label": "Remover " + i.titulo, onclick: remover }, ic("x"))));
  };
  const secao = (tipo, titulo, sub, extra = []) => {
    const l = itens.filter(i => i.tipo === tipo), T = TIPOS[TIPO_DE_MODELO[tipo]];
    const conteudo = l.length || extra.length ? h("ul", { class: "lista" }, extra, l.map(i => linhaBib(i, tipo))) : vazio(T.icone, "Nada salvo ainda");
    return card(titulo, T.icone, h("div", {}, h("p", { class: "rot mb" }, sub), conteudo, h("a", { class: "bt bt-sec bt-sm", href: "#biblioteca/novo/" + tipo }, ic("mais"), "Criar novo")));
  };
  const padrao = MATERIAIS.map(m => h("li", { class: "item" }, ic("docs"), h("div", { class: "corpo" }, h("b", {}, m.titulo), h("span", { class: "meta" }, "Material da Corpus · use em Orientações")),
    h("div", { class: "dir" }, h("button", { class: "bt bt-ghost bt-xs", onclick: () => modal(m.titulo, "Material educativo pronto da Corpus", h("p", { class: "nv-texto" }, m.texto), { largo: true }) }, ic("olho"), "Ver"),
      h("button", { class: "bt bt-lin bt-xs", onclick: async () => { await api("/prof/biblioteca", { metodo: "POST", dados: { tipo: "modelo_orientacao", titulo: m.titulo, conteudo: { texto: m.texto } } }); BIB = null; toast("Cópia criada para você editar."); telaBiblioteca(el); } }, ic("copiar"), "Copiar e editar"))));
  el.replaceChildren(cabecalho("Biblioteca", "Seus modelos reutilizáveis. Monte uma vez e aplique em qualquer paciente.", h("a", { class: "bt bt-lin", href: "#alimentos" }, ic("lupa"), "Banco de alimentos")),
    h("div", { class: "grade" }, secao("modelo_plano", "Modelos de plano alimentar", "Cardápios-base para adaptar a cada paciente."),
      secao("modelo_prescricao", "Modelos de prescrição", "Protocolos de suplementação que você costuma usar."),
      secao("modelo_orientacao", "Materiais educativos", "Textos de orientação para liberar ao paciente.", padrao)));
  el.querySelectorAll(".card > div > a.bt").forEach(a => { a.style.marginTop = "14px"; });
}
async function usarComPaciente(i) {
  const { pacientes } = await api("/prof/pacientes");
  if (!pacientes.length) return toast("Você ainda não tem pacientes com atendimento registrado.", true);
  const sel = h("select", { name: "p" }, pacientes.map(p => h("option", { value: p.id }, p.nome)));
  const f = h("form", {}, campo("Paciente", sel), h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Criar para o paciente")));
  const m = modal("Usar com paciente", `Uma cópia de "${i.titulo}" vai para a ficha do paciente, para você ajustar e liberar.`, f);
  f.addEventListener("submit", async e => { e.preventDefault(); try { const r = await enviando(f.querySelector("[type=submit]"), () => api(`/prof/nutri/item/${i.id}/duplicar`, { metodo: "POST", dados: { paciente_id: sel.value } }));
    m.fechar(); location.hash = `#pacientes/${sel.value}/ferramenta/${TIPO_DE_MODELO[i.tipo]}/${r.id}`; } catch (err) { sair401(err); toast(err.message, true); } });
}

// ================================================================= TELA: RELATÓRIOS
let PER = "mes";
export async function telaRelatorios(el) {
  const h0 = hoje(), [y, mo] = h0.split("-").map(Number);
  const iniMes = (dy, dm) => { const d = new Date(Date.UTC(dy, dm - 1, 1)); return d.toISOString().slice(0, 10); };
  const fimMes = (dy, dm) => new Date(Date.UTC(dy, dm, 0)).toISOString().slice(0, 10);
  const PERIODOS = { mes: ["Este mês", iniMes(y, mo), fimMes(y, mo)], anterior: ["Mês passado", iniMes(y, mo - 1), fimMes(y, mo - 1)], tri: ["Últimos 3 meses", iniMes(y, mo - 2), fimMes(y, mo)], ano: ["Este ano", `${y}-01-01`, `${y}-12-31`] };
  const [, de, ate] = PERIODOS[PER];
  const r = await api(`/prof/relatorios?de=${de}&ate=${ate}`);
  const canc = r.porStatus.cancelada || 0, taxa = r.consultas ? Math.round(canc / r.consultas * 100) : 0;
  const meses = Object.entries(r.porMes).sort(), maxM = Math.max(1, ...meses.map(([, v]) => v));
  const serv = Object.entries(r.porServico).sort((a, b) => b[1] - a[1]), maxS = Math.max(1, ...serv.map(([, v]) => v));
  const SERV = { consulta: "Consulta nutricional", retorno: "Retorno nutricional", bioimpedancia: "Bioimpedância", calorimetria: "Calorimetria indireta", rastreio: "Rastreio metabólico", psicanalise: "Psicanálise" };
  const barras = (l, max, nome) => h("ul", { class: "hbarras" }, l.map(([k, v]) => { const li = h("li", {}, h("span", {}, nome(k)), h("i", {}, h("em")), h("b", {}, String(v))); li.querySelector("em").style.width = (v / max * 100) + "%"; return li; }));
  const NOMES_MES = k => { const [yy, mm] = k.split("-"); return `${mesCurto(k + "-15")}/${yy.slice(2)}`; };
  el.replaceChildren(cabecalho("Relatórios do consultório", `${dataBR(de)} a ${dataBR(ate)} · apenas os seus atendimentos.`),
    h("div", { class: "seg mb", role: "group", "aria-label": "Período" }, Object.entries(PERIODOS).map(([k, [rot]]) => h("button", { type: "button", "aria-pressed": String(PER === k), onclick: () => { PER = k; telaRelatorios(el); } }, rot))),
    h("div", { class: "grade g-4 mb" }, kpi("Atendimentos", String(r.atendimentos), "estetoscopio", "", `${r.finalizados} finalizados`), kpi("Pacientes atendidos", String(r.pacientesAtendidos), "users", "verde", `${r.novos} novo${r.novos === 1 ? "" : "s"} no período`),
      kpi("Consultas na agenda", String(r.consultas), "cal", "bege", `${r.porStatus.realizada || 0} realizadas · ${r.porStatus.confirmada || 0} confirmadas`), kpi("Cancelamentos", `${taxa}%`, "alerta", taxa > 20 ? "amar" : "", `${canc} de ${r.consultas} consultas`)),
    h("div", { class: "grade g-2 mb" },
      card("Atendimentos por mês", "grafico", meses.length ? barras(meses, maxM, NOMES_MES) : vazio("grafico", "Sem atendimentos no período")),
      card("Por tipo de atendimento", "clipboard", serv.length ? barras(serv, maxS, k => SERV[k] || k) : vazio("clipboard", "Sem atendimentos no período"))),
    h("div", { class: "grade g-2 mb" },
      card("Pacientes sem retorno marcado", "relogio", h("div", {}, h("p", { class: "rot mb" }, "Último atendimento há mais de 30 dias e nenhuma consulta futura."),
        r.semRetorno.length ? h("ul", { class: "lista" }, r.semRetorno.map(p => { const z = zap(p.telefone, `Olá, ${primeiro(p.nome)}! Aqui é ${PROF?.nome || "da Clínica Corpus"}, da Clínica Corpus. Faz um tempinho desde o nosso último encontro. Que tal agendarmos o seu retorno para continuarmos o acompanhamento?`);
          return h("li", { class: "item branco" }, h("a", { class: "corpo", href: "#pacientes/" + p.id }, h("b", {}, p.nome), h("span", { class: "meta" }, `Último atendimento em ${dataBR(p.ultimo)}`)),
            z ? h("a", { class: "bt bt-lin bt-xs", href: z, target: "_blank", rel: "noopener" }, ic("zap"), "Chamar") : null); })) : vazio("ok", "Todos com retorno em dia"))),
      card("Aniversariantes do mês", "coracao", r.aniversariantes.length ? h("ul", { class: "lista" }, r.aniversariantes.map(p => { const z = zap(p.telefone, `Feliz aniversário, ${primeiro(p.nome)}! Toda a equipe da Clínica Corpus deseja um novo ciclo cheio de saúde. Um abraço, ${PROF?.nome || ""}.`);
        return h("li", { class: "item branco" }, h("div", { class: "dia" }, h("small", {}, "dia"), h("b", {}, p.dia)), h("a", { class: "corpo", href: "#pacientes/" + p.id }, h("b", {}, p.nome)), z ? h("a", { class: "bt bt-lin bt-xs", href: z, target: "_blank", rel: "noopener" }, ic("zap"), "Parabenizar") : null); }))
        : vazio("coracao", "Nenhum aniversariante este mês"))),
    card("Ferramentas usadas no período", "docs", Object.keys(r.ferramentas).length ? h("div", { class: "chips" }, Object.entries(r.ferramentas).map(([k, v]) => h("span", { class: "chip", "aria-pressed": "false" }, TIPOS[k]?.nome || k, h("small", {}, String(v))))) : vazio("docs", "Nenhuma ferramenta usada no período")));
}
