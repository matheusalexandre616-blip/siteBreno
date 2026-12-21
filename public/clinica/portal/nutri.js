// CORPUS CONNECT · Ferramentas clínicas do profissional de nutrição
// Avaliação antropométrica, gasto energético, plano alimentar com banco de alimentos, recordatório,
// prescrição, pedido e resultados de exames, metas, orientações, biblioteca, calculadoras,
// diário alimentar do paciente e relatórios do consultório.
import { api, h, ic, dataBR, numBR, hoje, somaDias, toast, msg, enviando, modal, confirmar, campo, valores, vazio, esqueleto, grafico, cabecalho, card, kpi, telBR, primeiro, mesCurto } from "/clinica/portal/nucleo.js";
import * as C from "/clinica/portal/nutri-calc.js";
import { ALIMENTOS, GRUPOS } from "/clinica/portal/alimentos.js";
import { TIPOS, REFEICOES, ROT_MEDIDAS, verItem, imprimir, totaisPlano, foraFaixa, refTexto, itemDiario, analisePlano, verSemana } from "/clinica/portal/nutri-ver.js";
import { imprimirPedidoProf } from "/clinica/portal/pedido-pdf.js";
import { QUESTIONARIOS, pontuacao } from "/clinica/portal/questionarios.js";
import { baseAlimentos, tabelaEquivalentes, gradeEquivalentes, macrosPorcoes, snapshotEq, bibliotecaTab, paraMotor, gruposMotor, buscaAlimento } from "/clinica/portal/tabelas.js";
import * as MP from "/clinica/portal/motor-porcoes.js";
import { metasDoPlano, painelDia, painelSemana } from "/clinica/portal/diario-resumo.js";
import { botaoBalanca } from "/clinica/portal/balanca.js";
import { botaoPlanoIA, botaoMaterialIA } from "/clinica/portal/nutri-ia-ui.js";
import { painelInteracoes } from "/clinica/portal/interacoes-ui.js";
import { conferirDiario } from "/clinica/portal/diario-conferir.js";
import { botaoEvolucaoPDF } from "/clinica/portal/evolucao-pdf.js";
import { cardLembretesCuidado } from "/clinica/portal/cuidado-ui.js";
import { painelBio, laudoBio, linhasBio, campoSegmentos, lerSegmentos, importarBio } from "/clinica/portal/bio.js";

export const estado = { sujo: false, salvar: null };
const LIBERAVEIS = ["avaliacao", "plano", "prescricao", "manipulado", "pedido_exames", "exames", "metas", "orientacao", "questionario", "gestante", "infantil", "resumo_exames"];
const MODELO_DE = { plano: "modelo_plano", prescricao: "modelo_prescricao", orientacao: "modelo_orientacao", anamnese: "modelo_anamnese" };
const TIPO_DE_MODELO = { modelo_plano: "plano", modelo_prescricao: "prescricao", modelo_orientacao: "orientacao", modelo_anamnese: "anamnese" };
const NOME_BIB = { modelo_plano: "Modelo de plano alimentar", modelo_prescricao: "Modelo de prescrição", modelo_orientacao: "Material educativo", modelo_anamnese: "Modelo de anamnese", alimento: "Alimento próprio" };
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
async function biblioteca(forcar = false) { if (!BIB || forcar) BIB = await bibliotecaTab(true); return BIB; }
// TACO completa + banco Corpus + alimentos e medidas caseiras do profissional (ver tabelas.js)
async function todosAlimentos() { return baseAlimentos(await biblioteca(true).catch(() => [])); }
const semAc = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function ultima(itens, tipo) { return itens.filter(i => i.tipo === tipo).sort((a, b) => b.data.localeCompare(a.data) || String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)))[0] || null; }
function dadosCorpo(itens, perfil) {
  const ua = ultima(itens, "avaliacao"), av = ua?.conteudo;
  return { dataAv: ua?.data || null, tmbMedida: nv(av?.medidas?.bio_tmb), peso: nv(av?.medidas?.peso), altura: nv(av?.medidas?.altura), massaMagra: av?.resultados?.massaMagra ?? nv(av?.medidas?.bio_massa_magra) ?? null, sexo: perfil?.sexo === "M" || perfil?.sexo === "F" ? perfil.sexo : av?.sexo || "",
    idade: C.idadeEm(perfil?.nascimento) ?? (nv(av?.idade) ?? null) };
}

// ================================================================= ABA "NUTRIÇÃO" NA FICHA DO PACIENTE
export async function abaNutricao(area, pac) {
  area.replaceChildren(esqueleto(3, 70));
  const d = await api("/prof/nutri/paciente/" + encodeURIComponent(pac.id));
  const pode = d.perfil.vinculado;
  const novo = tipo => () => { location.hash = `#pacientes/${pac.id}/ferramenta/${tipo}/novo`; };
  const grade = h("div", { class: "ferr-grade" }, Object.entries(TIPOS).filter(([, T]) => !T.fora).map(([k, T]) => {
    const n = d.itens.filter(i => i.tipo === k).length;
    return h("button", { type: "button", class: "ferr-bt c-" + T.cor, disabled: !pode, onclick: novo(k) }, h("span", { class: "fi" }, ic(T.icone)), h("b", {}, T.curto), h("small", {}, n ? `${n} registro${n === 1 ? "" : "s"}` : "Criar"));
  }));
  const lista = h("div");
  const pinta = () => {
    const grupos = Object.keys(TIPOS).filter(k => !TIPOS[k].fora).map(k => [k, d.itens.filter(i => i.tipo === k)]).filter(([, l]) => l.length);
    lista.replaceChildren(...(grupos.length ? grupos.map(([k, l]) => h("div", { class: "ferr-grupo" }, h("h4", { class: "rot" }, TIPOS[k].nome),
      k === "avaliacao" ? painelBio(l, { aoLaudo: ord => imprimir({ titulo: "Laudo de bioimpedância", paciente: pac.nome, profissional: PROF?.nome, registro: PROF?.registro, data: ord[ord.length - 1].data, corpo: laudoBio(ord) }) }) : null,
      k === "avaliacao" && l.length > 1 ? evolucaoAvaliacoes(l) : null,
      k === "avaliacao" && l.length > 1 ? botaoEvolucaoPDF(l, { paciente: pac.nome, prof: PROF, urlFoto }) : null,
      k === "avaliacao" && l.filter(i => Object.values(i.conteudo?.fotos || {}).some(Boolean)).length > 1 ? h("button", { type: "button", class: "bt bt-sec bt-sm mb", onclick: () => compararFotos(l) }, ic("olho"), "Comparar fotos lado a lado") : null,
      k === "exames" ? h("a", { class: "bt bt-sec bt-sm mb", href: `#pacientes/${pac.id}/exames` }, ic("grafico"), "Abrir a tabela comparativa de exames") : null,
      k === "exames" && l.length > 1 ? evolucaoExames(l) : null,
      h("ul", { class: "lista" }, l.map(i => linhaItem(i, pac, d, pinta)))))
      : [vazio("clipboard", "Nenhuma ferramenta usada ainda", pode ? "Comece por uma avaliação antropométrica ou um plano alimentar." : "Registre um atendimento com este paciente para usar as ferramentas.")]));
  };
  pinta();
  area.replaceChildren(h("p", { class: "rot mb" }, "Tudo aqui é visível só para você. O paciente vê apenas o que você liberar, na área \"Meu plano\"."), pontosAtencao(d), grade, lista);
}
function linhaItem(i, pac, d, repinta) {
  const T = TIPOS[i.tipo];
  const resumo = resumoItem(i);
  return h("li", { class: "item branco" },
    h("span", { class: "ferr-ic c-" + T.cor }, ic(T.icone)),
    h("a", { class: "corpo", href: `#pacientes/${pac.id}/ferramenta/${i.tipo}/${i.id}` }, h("b", {}, i.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(i.data)), resumo ? h("span", {}, resumo) : null)),
    h("div", { class: "dir" },
      LIBERAVEIS.includes(i.tipo) ? h("span", { class: "etq " + (i.liberado ? "etq-verde" : "etq-cinza") }, i.liberado ? "Liberado" : "Só você") : null,
      h("button", { class: "bt bt-lin bt-xs", "aria-label": "Imprimir " + i.titulo, onclick: () => imprimirItem(i, pac.nome, d.itens) }, ic("baixar"), "PDF"),
      h("button", { class: "bt bt-ghost bt-xs", "aria-label": "Mais ações", onclick: () => acoesItem(i, pac, d, repinta) }, "Mais")));
}
function resumoItem(i) {
  const c = i.conteudo || {};
  if (i.tipo === "avaliacao") return [c.medidas?.peso && `${numBR(c.medidas.peso)} kg`, c.resultados?.imc && `IMC ${f1(c.resultados.imc)}`, c.resultados?.gordura != null && `${f1(c.resultados.gordura)}% gordura`].filter(Boolean).join(" · ");
  if (i.tipo === "gasto") return c.resultados?.vet ? `VET ${f0(c.resultados.vet)} kcal` : "";
  if (i.tipo === "plano" || i.tipo === "recordatorio") { const t = totaisPlano(c).dia; return [`${(c.refeicoes || []).length} refeições`, c.modo !== "qualitativo" && t.kcal ? `${f0(t.kcal)} kcal` : ""].filter(Boolean).join(" · "); }
  if (i.tipo === "prescricao") return `${(c.itens || []).filter(x => x.nome).length} item(ns)`;
  if (i.tipo === "manipulado") return `${(c.formulas || []).filter(f => (f.ativos || []).some(a => a.ativo)).length} fórmula(s)`;
  if (i.tipo === "pedido_exames") return `${(c.exames || []).length} exame(s)`;
  if (i.tipo === "exames") { const fora = (c.itens || []).filter(x => ["alto", "baixo"].includes(foraFaixa(x))).length; return `${(c.itens || []).length} resultado(s)${fora ? ` · ${fora} fora da faixa` : ""}`; }
  if (i.tipo === "metas") { const ck = Object.values(c.checkins || {}).reduce((t, d) => t + Object.values(d || {}).filter(Boolean).length, 0); return `${(c.itens || []).filter(x => x.texto).length} meta(s)${ck ? ` · ${ck} check-in(s) do paciente` : ""}`; }
  if (i.tipo === "questionario") { const Q = QUESTIONARIOS[c.qid]; if (!c.respondidoEm) return `${Q?.nome || ""} · aguardando resposta`; const pt = Q?.pontuar ? pontuacao(c.qid, c.respostas || {}) : null; return `Respondido em ${dataBR(c.respondidoEm.slice(0, 10))}${pt ? pt.rotulo ? ` · ${Math.round(pt.total)} ${pt.unidade}` : Q.semGrupos ? ` · ${pt.faixa.split(":")[0]}` : ` · ${pt.total} pontos` : ""}`; }
  if (i.tipo === "anamnese" || i.tipo === "modelo_anamnese") { const l = (c.secoes || []).flatMap(x => x.perguntas || []); return `${l.filter(q => q.r).length} de ${l.length} respondidas`; }
  if (i.tipo === "gestante") return [c.semana != null && `${c.semana} semanas`, c.resultados?.situacao].filter(Boolean).join(" · ");
  if (i.tipo === "infantil") return [c.idadeTxt, c.classeImc].filter(Boolean).join(" · ");
  if (i.tipo === "plano" && c.reacoes && Object.keys(c.reacoes).length) return `${(c.refeicoes || []).length} refeições · ${Object.keys(c.reacoes).length} reação(ões) do paciente`;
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
export async function imprimirItem(i, pacienteNome, itens = []) {
  if (i.tipo === "pedido_exames" && i.id) return imprimirPedidoProf({ id: i.id, c: i.conteudo, titulo: i.titulo, data: i.data, pacienteNome, prof: PROF });
  const opts = i.tipo === "avaliacao" ? await optsAvaliacao(i.conteudo, itens, i.id) : undefined;
  imprimir({ titulo: i.titulo || TIPOS[i.tipo]?.nome, paciente: pacienteNome, profissional: PROF?.nome, registro: PROF?.registro, data: i.data, corpo: verItem(i.tipo, i.conteudo, opts) });
}
// fotos (frente, lado, costas) e histórico de peso e gordura para o relatório de avaliação
const FOTOS_AV = [["frente", "Frente"], ["lado", "Lado"], ["costas", "Costas"]];
const CACHE_FOTO = new Map();
async function urlFoto(docId) {
  if (CACHE_FOTO.has(docId)) return CACHE_FOTO.get(docId);
  const { url } = await api(`/documentos/${encodeURIComponent(docId)}/link`, { metodo: "POST", dados: {} });
  const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) throw new Error("Não foi possível abrir a foto.");
  const u = URL.createObjectURL(await r.blob()); CACHE_FOTO.set(docId, u); return u;
}
async function optsAvaliacao(c, itens, id) {
  const fotos = [];
  for (const [k, rot] of FOTOS_AV) if (c?.fotos?.[k]) { try { fotos.push([rot, await urlFoto(c.fotos[k])]); } catch { /* foto removida */ } }
  const historico = (itens || []).filter(i => i.tipo === "avaliacao" && i.id !== id).map(i => i.conteudo).concat(c ? [c] : [])
    .map((x, n) => ({ data: n, peso: nv(x.medidas?.peso), gordura: C.arred(x.resultados?.gordura, 1) }));
  const datas = (itens || []).filter(i => i.tipo === "avaliacao" && i.id !== id).map(i => i.data).concat([hoje()]);
  const hist = historico.map((p, n) => ({ ...p, data: datas[n] })).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  return { fotos, historico: hist };
}
function avisoLiberado(tipoVis, perfil) {
  const nome = TIPOS[tipoVis]?.nome || "material";
  const texto = `Olá, ${primeiro(perfil?.nome || "")}! Aqui é ${PROF?.nome || "a equipe"}, da Clínica Corpus. Seu ${nome.toLowerCase()} já está disponível na sua área do paciente: ${location.origin}/clinica/paciente/`;
  const z = zap(perfil?.telefone, texto);
  const m = modal("Concluído e liberado", `${nome} disponível para ${perfil?.nome || "o paciente"}.`, h("div", {},
    h("p", { class: "msg msg-ok" }, ic("ok"), h("span", {}, "O paciente já recebeu um aviso na área dele, em \"Meu plano\". Se quiser, avise também pelo WhatsApp com a mensagem pronta.")),
    h("p", { class: "nv-texto aviso-txt" }, texto),
    h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => m.fechar() }, "Fechar"),
      z ? h("a", { class: "bt bt-pri", href: z, target: "_blank", rel: "noopener", onclick: () => m.fechar() }, ic("zap"), "Informar pelo WhatsApp") : h("span", { class: "rot" }, "Paciente sem celular cadastrado."))));
}
// comparador de fotos da avaliação: duas datas lado a lado, por posição (frente, lado, costas)
function compararFotos(l) {
  const com = [...l].filter(i => Object.values(i.conteudo?.fotos || {}).some(Boolean)).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const selData = ini => h("select", {}, com.map((a, i) => h("option", { value: i, selected: i === ini }, dataBR(a.data))));
  const esq = selData(0), dir = selData(com.length - 1);
  let pose = FOTOS_AV.find(([k]) => com[com.length - 1].conteudo.fotos?.[k])?.[0] || FOTOS_AV[0][0];
  const poses = h("div", { class: "seg mb", role: "group" }), palco = h("div", { class: "cmp-fotos" });
  const quadro = async (sel, el) => { const a = com[Number(sel.value)], id = a.conteudo.fotos?.[pose];
    el.replaceChildren(h("small", { class: "rot" }, dataBR(a.data)), id ? h("div", { class: "cmp-img" }, h("div", { class: "giro" })) : h("div", { class: "cmp-img vazio-f" }, h("span", {}, "Sem foto nesta posição")));
    if (id) try { const u = await urlFoto(id); el.querySelector(".cmp-img").replaceChildren(h("img", { src: u, alt: `${FOTOS_AV.find(([k]) => k === pose)[1]} em ${dataBR(a.data)}` })); } catch { el.querySelector(".cmp-img").replaceChildren(h("span", {}, "Foto indisponível")); } };
  const a1 = h("figure"), a2 = h("figure");
  const pintar = () => { poses.replaceChildren(...FOTOS_AV.map(([k, r]) => h("button", { type: "button", "aria-pressed": String(k === pose), onclick: () => { pose = k; pintar(); } }, r)));
    palco.replaceChildren(a1, a2); quadro(esq, a1); quadro(dir, a2); };
  esq.addEventListener("change", pintar); dir.addEventListener("change", pintar);
  modal("Comparar fotos", "Escolha as datas e a posição. As fotos ficam só na ficha.", h("div", {}, h("div", { class: "g2 mb" }, campo("Antes", esq), campo("Depois", dir)), poses, palco), { largo: true });
  pintar();
}
function evolucaoAvaliacoes(l) {
  const pts = [...l].sort((a, b) => a.data.localeCompare(b.data)).map(i => ({ data: i.data, peso: nv(i.conteudo.medidas?.peso), imc: C.arred(i.conteudo.resultados?.imc, 1), gordura: C.arred(i.conteudo.resultados?.gordura, 1), massaMagra: C.arred(i.conteudo.resultados?.massaMagra, 1), cintura: nv(i.conteudo.medidas?.cintura),
    ...Object.fromEntries(["bio_musculo", "bio_agua", "bio_visceral", "bio_ossea", "bio_tmb", "bio_idade_met"].map(k => [k, nv(i.conteudo.medidas?.[k])])) }));
  const campos = [["peso", "Peso", "kg"], ["gordura", "% gordura", "%"], ["massaMagra", "Massa magra", "kg"], ["cintura", "Cintura", "cm"], ["imc", "IMC", ""],
    ["bio_musculo", "Massa muscular", "kg"], ["bio_agua", "Água corporal", "%"], ["bio_visceral", "Gordura visceral", ""], ["bio_ossea", "Massa óssea", "kg"], ["bio_tmb", "TMB do aparelho", "kcal"], ["bio_idade_met", "Idade metabólica", "anos"]]
    .filter(([k], i) => i < 5 || pts.filter(p => p[k] != null).length >= 2);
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

// adesão dos últimos 7 dias: refeições do plano marcadas e como o paciente avaliou cada registro
function adesaoSemana(diario, plano) {
  const ini = somaDias(hoje(), -6), sem = diario.filter(x => x.data >= ini);
  const conta = k => sem.filter(x => x.adesao === k).length, t = conta("total"), p = conta("parcial"), f = conta("fora");
  const prev = plano ? (plano.conteudo?.refeicoes || []).filter(r => r.itens?.length || r.texto).length * 7 : 0;
  const feitas = plano ? new Set(sem.filter(x => x.planoRef?.startsWith(plano.id + ":")).map(x => x.data + x.planoRef)).size : 0;
  if (!t && !p && !f && !feitas) return null;
  return h("section", { class: "card mb" }, h("div", { class: "card-t" }, ic("ok"), h("h3", {}, "Adesão nos últimos 7 dias")),
    h("div", { class: "nv-kpis" },
      prev ? h("div", { class: "nv-kpi" }, h("small", {}, "Refeições do plano marcadas"), h("b", {}, `${feitas} de ${prev}`), h("span", {}, `${Math.round(feitas / prev * 100)}% do previsto`)) : null,
      h("div", { class: "nv-kpi" }, h("small", {}, "Seguiu 100%"), h("b", {}, String(t)), h("span", {}, "registros")),
      h("div", { class: "nv-kpi" }, h("small", {}, "Em parte"), h("b", {}, String(p)), h("span", {}, "registros")),
      h("div", { class: "nv-kpi" }, h("small", {}, "Fora do plano"), h("b", {}, String(f)), h("span", {}, "registros"))),
    h("p", { class: "rot" }, "Como o próprio paciente avaliou cada refeição registrada no diário."));
}

// ================================================================= DIÁRIO ALIMENTAR (visão do profissional)
export async function abaDiario(area, pac) {
  area.replaceChildren(esqueleto(3, 70));
  const d = await api("/prof/nutri/paciente/" + encodeURIComponent(pac.id));
  const dias = [...new Set(d.diario.map(x => x.data))];
  const agua = dia => d.diario.filter(x => x.data === dia).reduce((t, x) => t + (x.agua || 0), 0);
  const planos = d.itens.filter(i => i.tipo === "plano").sort((a, b) => (b.liberado ? 1 : 0) - (a.liberado ? 1 : 0) || String(b.data).localeCompare(String(a.data)));
  const metas = metasDoPlano(planos[0]?.conteudo);
  const lembretes = d.perfil.vinculado ? await cardLembretesCuidado(pac.id).catch(() => null) : null;
  const refazer = () => abaDiario(area, pac);
  area.replaceChildren(h("p", { class: "rot mb" }, "Registros que o paciente faz na área dele (últimos 60 dias): refeições, alimentos, fotos, água e passos. Você pode deixar um retorno em cada registro."),
    d.diario.length ? h("div", { class: "grade g-2" }, painelDia(d.diario, metas, hoje(), { titulo: "Hoje" }), painelSemana(d.diario, metas, { paciente: false })) : null,
    adesaoSemana(d.diario, planos.find(p => p.liberado)),
    lembretes,
    dias.length ? dias.map(dia => h("div", { class: "diario-dia" }, h("h4", { class: "rot" }, `${dataBR(dia)}${agua(dia) ? ` · água ${numBR(C.arred(agua(dia) / 1000, 1))} L` : ""}`),
      h("ul", { class: "lista" }, d.diario.filter(x => x.data === dia).map(x => itemDiario(x, { prof: true, aoComentar: () => comentar(x, refazer), aoConferir: d.perfil.vinculado && (x.foto || x.itens?.length || x.texto) ? () => conferirDiario(x, { alimentos: todosAlimentos, aoSalvar: refazer }) : null })))))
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
  if (pid && tipoVis === "resumo_exames") { location.replace(`#pacientes/${pid}/exames`); return; }
  const T = TIPOS[tipoVis]; if (!T) throw Object.assign(new Error("Ferramenta desconhecida."), { status: 404 });
  const corpo = dadosCorpo(itens, perfil);
  const anterior = ultima(itens.filter(i => i.id !== item?.id), tipoVis);
  const ctx = { corpo, itens, perfil, anterior, item, tipo: tipoVis, avulso: !pid && !bib, pid, sugerirTitulo: null };
  const B = { avaliacao: edAvaliacao, gasto: edGasto, plano: edPlano, recordatorio: edPlano, prescricao: edPrescricao, manipulado: edManipulado, pedido_exames: edPedido, exames: edExames, metas: edMetas, orientacao: edOrientacao, anamnese: edAnamnese, questionario: edQuestionario, gestante: edGestante, infantil: edInfantil }[tipoVis];
  const ed = await B(item?.conteudo || null, ctx);

  const voltarHref = pid ? `#pacientes/${pid}/nutricao` : bib ? "#biblioteca" : "#calculadoras";
  const aviso = h("div");
  const titulo = h("input", { maxlength: 120, valor: item?.titulo || (bib ? NOME_BIB[tipo] : T.nome), "aria-label": "Título" });
  const data = h("input", { type: "date", valor: item?.data || hoje(), max: tipoVis === "metas" ? null : somaDias(hoje(), 1), "aria-label": "Data" });
  const libera = h("input", { type: "checkbox", checked: Boolean(item?.liberado) || (!item && tipoVis === "questionario") });
  ctx.sugerirTitulo = t => { if (!item && t) titulo.value = t; };
  if (ed.titulo && !item) titulo.value = ed.titulo;
  const podeLiberar = pid && LIBERAVEIS.includes(tipoVis);
  const status = h("span", { class: "salvo", role: "status" });
  const coletar = () => ({ tipo, titulo: titulo.value, data: data.value, conteudo: ed.coletar(), liberar: podeLiberar ? libera.checked : undefined });
  async function salvar(ev) {
    msg(aviso, "");
    const jaLiberado = Boolean(item?.liberado);
    try {
      const dados = coletar();
      const fn = async () => {
        if (item) await api(`/prof/nutri/item/${item.id}`, { metodo: "PUT", dados });
        else if (pid) { const r = await api(`/prof/nutri/paciente/${encodeURIComponent(pid)}`, { metodo: "POST", dados }); item = { id: r.id, tipo, liberado: dados.liberar }; history.replaceState(null, "", `#pacientes/${pid}/ferramenta/${tipo}/${r.id}`); }
        else { const r = await api("/prof/biblioteca", { metodo: "POST", dados }); item = { id: r.id, tipo }; BIB = null; history.replaceState(null, "", `#biblioteca/editar/${r.id}`); }
      };
      await (ev?.currentTarget ? enviando(ev.currentTarget, fn) : fn());
      estado.sujo = false; status.replaceChildren(ic("ok"), `Salvo às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`);
      if (item) item.liberado = Boolean(dados.liberar);
      if (dados.liberar && podeLiberar && !jaLiberado) avisoLiberado(tipoVis, perfil); else toast(dados.liberar && podeLiberar ? "Salvo e liberado ao paciente." : "Salvo.");
      return true;
    } catch (e) { sair401(e); msg(aviso, e.message); toast(e.message, true); return false; }
  }
  estado.salvar = () => estado.sujo ? salvar() : Promise.resolve(true);
  const btSalvar = h("button", { type: "button", class: "bt bt-pri", onclick: salvar }, ic("ok"), "Salvar");
  const btImp = h("button", { type: "button", class: "bt bt-lin", onclick: async () => tipoVis === "pedido_exames" && pid ? ((estado.sujo || !item) && !(await salvar()) ? null : imprimirPedidoProf({ id: item?.id, c: ed.coletar(), titulo: titulo.value, data: data.value, pacienteNome: perfil?.nome, prof: PROF })) : imprimir({ titulo: titulo.value || T.nome, paciente: perfil?.nome, profissional: PROF?.nome, registro: PROF?.registro, data: data.value, corpo: verItem(tipoVis, ed.coletar(), tipoVis === "avaliacao" ? await optsAvaliacao(ed.coletar(), itens, item?.id) : undefined), assinatura: !ctx.avulso }) }, ic("baixar"), "Imprimir / PDF");
  const btModelo = pid && MODELO_DE[tipoVis] ? h("button", { type: "button", class: "bt bt-ghost", onclick: async ev => {
    try { await enviando(ev.currentTarget, () => api("/prof/biblioteca", { metodo: "POST", dados: { tipo: MODELO_DE[tipoVis], titulo: titulo.value, data: hoje(), conteudo: ed.coletar() } })); BIB = null; toast("Salvo como modelo na sua biblioteca."); } catch (e) { sair401(e); toast(e.message, true); }
  } }, ic("docs"), "Salvar como modelo") : null;
  const btCarregar = (pid || bib) && ed.aplicar && (MODELO_DE[tipoVis] || tipoVis === "orientacao") ? h("button", { type: "button", class: "bt bt-ghost", onclick: () => carregarModelo(tipoVis, ed) }, ic("subir"), tipoVis === "orientacao" ? "Usar material" : "Usar modelo") : null;
  // rascunhos com IA: entram na tela para revisão e só valem depois de salvar
  const usarIA = fn => (conteudo, t) => { fn(conteudo); if (t && !item) titulo.value = t; estado.sujo = true; status.replaceChildren(ic("editar"), "Alterações não salvas"); };
  const btIA = tipoVis === "plano" && pid ? botaoPlanoIA({ pid, lerPlano: ed.coletar, alimentos: todosAlimentos, aplicar: usarIA(ed.aplicar) })
    : tipoVis === "orientacao" && (pid || bib) ? botaoMaterialIA({ pid, temTexto: () => Boolean(ed.coletar().texto.trim()), aplicar: usarIA(ed.definir) }) : null;
  const cab = h("div", { class: "ed-cab" },
    h("a", { class: "bt bt-ghost bt-sm", href: voltarHref, onclick: async e => { e.preventDefault(); if (estado.sujo && !await confirmar("Sair sem salvar?", "As alterações desta ferramenta ainda não foram salvas.", "Sair sem salvar", true)) return; estado.sujo = false; location.hash = voltarHref; } }, ic("seta"), pid ? perfil?.nome || "Paciente" : bib ? "Biblioteca" : "Calculadoras"),
    h("div", { class: "ed-tit" }, h("span", { class: "ferr-ic c-" + T.cor }, ic(T.icone)), h("div", {}, h("small", {}, bib ? NOME_BIB[tipo] : T.nome), ctx.avulso ? h("h2", {}, T.nome) : titulo)),
    ctx.avulso ? null : h("div", { class: "ed-meta" }, bib ? null : h("label", { class: "ed-data" }, h("span", {}, tipoVis === "exames" ? "Data do registro" : "Data"), data),
      podeLiberar ? h("label", { class: "check ed-libera" }, libera, h("span", {}, "Liberar ao paciente")) : null));
  const acoes = h("div", { class: "ed-acoes" }, ctx.avulso ? null : [btSalvar, status], btIA, btImp, btCarregar, btModelo);
  const raiz = h("div", { class: "editor-ferr" }, cab, aviso, ctx.avulso ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Calculadora rápida: nada é salvo. Para guardar na ficha, abra o paciente e use a aba Nutrição.")) : null, ed.el, acoes);
  el.replaceChildren(raiz);
  raiz.addEventListener("input", () => { if (!ctx.avulso) { estado.sujo = true; status.replaceChildren(ic("editar"), "Alterações não salvas"); } });
  raiz.addEventListener("change", () => { if (!ctx.avulso) estado.sujo = true; });
}

async function carregarModelo(tipo, ed) {
  const bib = await biblioteca(true).catch(() => []);
  const proprios = bib.filter(i => i.tipo === MODELO_DE[tipo]);
  const opcoes = tipo === "orientacao" ? [...MATERIAIS.map(m => ({ titulo: m.titulo, conteudo: { texto: m.texto }, padrao: true })), ...proprios]
    : tipo === "plano" ? [...MODELOS_PLANO, ...proprios] : tipo === "anamnese" ? [...MODELOS_ANAMNESE, ...proprios] : proprios;
  const corpo = opcoes.length ? h("ul", { class: "lista" }, opcoes.map(o => h("li", {}, h("button", { type: "button", class: "item branco item-bt", onclick: () => { ed.aplicar(o.conteudo, o.titulo); m.fechar(); estado.sujo = true; toast("Aplicado. Ajuste o que precisar e salve."); } },
    ic(o.padrao ? "docs" : "clipboard"), h("div", { class: "corpo" }, h("b", {}, o.titulo), h("span", { class: "meta" }, o.padrao ? (tipo === "orientacao" ? "Material da Corpus" : "Modelo pronto da Corpus") : "Seu modelo")), ic("setad")))))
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
// campo de peso com o botão da balança Bluetooth (se a balança mandar % de gordura, preenche a bioimpedância)
function pesoComBalanca(inp, form) {
  return h("div", { class: "ref-gbal" }, inp, botaoBalanca(inp, { modo: "corpo", depois: (v, leitura) => {
    // preenche só os campos vazios com o que a balança mandou (nada é inventado: campo sem dado fica vazio)
    const mapa = { gordura: "bio_gordura", massaMagra: "bio_massa_magra", agua: "bio_agua", tmb: "bio_tmb", musculo: "bio_musculo", impedancia: "bio_impedancia" };
    let n = 0;
    for (const [k, campo] of Object.entries(mapa)) { const el = form.elements[campo]; if (leitura?.[k] != null && el && !el.value) { el.value = numBR(leitura[k]); n++; } }
    if (n) { form.dispatchEvent(new Event("input", { bubbles: true })); toast(`${n} dado${n > 1 ? "s" : ""} de composição corporal vieram da balança.`); } } }));
}
function edAvaliacao(c, ctx) {
  c = c || {}; const m = c.medidas || {}, dob = c.dobras || {};
  const fotos = { ...(c.fotos || {}) };
  const form = h("form", { class: "ed-form", autocomplete: "off", onsubmit: e => e.preventDefault() });
  const protocolo = h("select", { name: "protocolo" }, h("option", { value: "" }, "Sem dobras (usar bioimpedância)"), Object.entries(C.PROTOCOLOS).map(([k, p]) => h("option", { value: k, selected: c.protocolo === k }, p.nome)));
  form.append(
    fs("Dados para os cálculos", h("div", { class: "g3" }, campo("Sexo", sexoSel(c.sexo || ctx.corpo.sexo)), campo("Idade (anos)", numIn("idade", c.idade ?? ctx.corpo.idade)), campo("Peso (kg)", pesoComBalanca(numIn("peso", m.peso), form)))),
    fs("Medidas", h("div", { class: "g3" }, campo("Altura (cm)", numIn("altura", m.altura ?? ctx.corpo.altura)), ...["pescoco", "braco", "cintura", "abdomen", "quadril", "coxa", "panturrilha"].map(k => campo(`${ROT_MEDIDAS[k][0]} (cm)`, numIn(k, m[k]))))),
    fs("Dobras cutâneas (mm)", campo("Protocolo", protocolo), h("div", { class: "g3 dobras" }, Object.entries(C.DOBRAS).map(([k, r]) => campo(r, numIn("d_" + k, dob[k]))))),
    fs("Bioimpedância (opcional)", h("p", { class: "rot" }, "Copie do aparelho, importe o arquivo exportado pela balança ou use o botão da balança Bluetooth no Peso."),
      h("div", { class: "ed-bts mb" }, h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: () => importarBio(form) }, ic("subir"), "Importar da balança (CSV, JSON ou texto)")),
      h("div", { class: "g3" }, ["bio_gordura", "bio_massa_magra", "bio_musculo", "bio_agua", "bio_agua_l", "bio_visceral", "bio_ossea", "bio_proteina", "bio_tmb", "bio_idade_met", "bio_impedancia"].map(k => campo(`${ROT_MEDIDAS[k][0]}${ROT_MEDIDAS[k][1] === "nível" ? "" : ` (${ROT_MEDIDAS[k][1]})`}`, numIn(k, m[k])))),
      campoSegmentos(c, numIn, campo)),
    ctx.pid ? fs("Fotos da avaliação", h("p", { class: "rot" }, "Registro visual para comparar a evolução. Ficam só na ficha (categoria Avaliações) e no seu relatório, nunca em divulgação."), blocoFotos(ctx.pid, fotos, () => form.dispatchEvent(new Event("change")))) : null,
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
    r.classeGordura = C.classeGordura(r.gordura, sexo, idade);
    r.pesoMin = C.pesoPorImc(18.5, alt); r.pesoMax = C.pesoPorImc(24.9, alt);
    r.imm = C.imm(r.massaMagra, alt); r.img = C.img(r.massaGorda, alt);
    r.conicidade = C.conicidade(medidas.cintura, peso, alt); r.riscoConicidade = C.riscoConicidade(r.conicidade, sexo);
    for (const k of Object.keys(r)) if (typeof r[k] === "number") r[k] = C.arred(r[k], 3);
    return { sexo, idade, medidas, dobras, protocolo: form.elements.protocolo.value, obs: form.elements.obs.value, resultados: r, fotos: { ...fotos }, segmentos: lerSegmentos(form, ler) };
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
      r.imm ? linhaRes("Índice de massa magra", `${f1(r.imm)} kg/m²`, r.img ? `Índice de massa gorda ${f1(r.img)} kg/m²` : "") : null,
      r.conicidade ? linhaRes("Índice de conicidade", numBR(C.arred(r.conicidade, 2)), r.riscoConicidade, r.riscoConicidade === "Adequado" ? "ok" : "at") : null,
      r.somaDobras ? linhaRes("Soma das dobras", `${f1(r.somaDobras)} mm`, r.densidade ? `Densidade ${numBR(C.arred(r.densidade, 4))} g/ml (Siri)` : "") : null,
      r.fonteGordura && r.fonteGordura !== "Bioimpedância" && d.medidas.bio_gordura != null ? linhaRes("Dobras x bioimpedância", `${numBR(C.arred(r.gordura - d.medidas.bio_gordura, 1))} p.p.`, `${f1(r.gordura)}% pelas dobras e ${f1(d.medidas.bio_gordura)}% pela bioimpedância`) : null,
      ...linhasBio(d));
  }
  form.addEventListener("input", pintar); form.addEventListener("change", pintar); pintar();
  return { el: h("div", { class: "ed-duo" }, form, res.el), coletar: calcular };
}

// envio das fotos (reduzidas no aparelho para no máximo 1280 px, em JPEG)
async function reduzirFoto(file, max = 1280) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  return await new Promise(res => cv.toBlob(res, "image/jpeg", 0.85));
}
function blocoFotos(pid, fotos, mudou) {
  const grade = h("div", { class: "av-fotos" });
  const pinta = () => grade.replaceChildren(...FOTOS_AV.map(([k, rot]) => {
    const img = h("div", { class: "av-foto-img" }, ic("user"));
    if (fotos[k]) urlFoto(fotos[k]).then(u => img.replaceChildren(h("img", { src: u, alt: rot }))).catch(() => img.replaceChildren(h("small", {}, "Foto indisponível")));
    const arq = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try { toast("Enviando foto...");
        const blob = await reduzirFoto(f);
        const r = await api("/prof/documentos", { metodo: "POST", corpo: blob, headers: { "content-type": "image/jpeg", "x-paciente": pid, "x-titulo": encodeURIComponent(`Avaliação · foto ${rot.toLowerCase()} · ${dataBR(hoje())}`), "x-visibilidade": "privado", "x-categoria": "avaliacoes" } });
        fotos[k] = r.id; estado.sujo = true; mudou(); pinta(); toast("Foto adicionada. Salve a avaliação.");
      } catch (err) { sair401(err); toast(err.message, true); } } });
    return h("div", { class: "av-foto" }, img, h("b", {}, rot), h("div", { class: "av-foto-bt" },
      h("button", { type: "button", class: "bt bt-lin bt-xs", onclick: () => arq.click() }, ic("subir"), fotos[k] ? "Trocar" : "Adicionar"),
      fotos[k] ? h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Tirar foto " + rot, onclick: () => { delete fotos[k]; estado.sujo = true; mudou(); pinta(); } }, ic("x")) : null), arq);
  }));
  pinta();
  return grade;
}

// ================================================================= GASTO ENERGÉTICO
function edGasto(c, ctx) {
  c = c || {};
  const form = h("form", { class: "ed-form", autocomplete: "off", onsubmit: e => e.preventDefault() });
  const eq = h("select", { name: "equacao" }, Object.entries(C.EQUACOES).map(([k, e]) => h("option", { value: k, selected: (c.equacao || "mifflin") === k }, e.nome)));
  const fa = h("select", { name: "fa" }, Object.entries(C.ATIVIDADE).map(([k, r]) => h("option", { value: k, selected: String(c.fa || "1.375") === k }, r)));
  if (!c.equacao && ctx.corpo.tmbMedida) eq.value = "medida";
  const objetivo = h("select", { name: "objetivo" }, Object.entries(C.OBJETIVOS).map(([k, [r]]) => h("option", { value: k, selected: (c.objetivo || "") === k }, r)));
  objetivo.addEventListener("change", () => { const a = C.OBJETIVOS[objetivo.value]?.[1]; if (a != null) form.elements.ajuste.value = String(a); });
  const modo = h("select", { name: "modo" }, h("option", { value: "pct", selected: c.modo !== "gkg" }, "Proteína em % do VET"), h("option", { value: "gkg", selected: c.modo === "gkg" }, "Proteína em g/kg de peso"));
  form.append(
    fs("Dados do paciente", h("div", { class: "g3" }, campo("Sexo", sexoSel(c.sexo || ctx.corpo.sexo)), campo("Idade (anos)", numIn("idade", c.idade ?? ctx.corpo.idade)), campo("Peso (kg)", numIn("peso", c.peso ?? ctx.corpo.peso)),
      campo("Altura (cm)", numIn("altura", c.altura ?? ctx.corpo.altura)), campo("Massa magra (kg)", numIn("massaMagra", c.massaMagra ?? (ctx.corpo.massaMagra != null ? C.arred(ctx.corpo.massaMagra, 1) : null)), "Para Katch-McArdle, Cunningham e Tinsley."),
      campo("TMB medida (kcal)", numIn("tmbMedida", c.tmbMedida ?? ctx.corpo.tmbMedida), "Da bioimpedância, se houver.")),
      ctx.corpo.dataAv && !c.peso ? h("p", { class: "rot" }, `Peso, altura, massa magra e TMB medida vieram da avaliação de ${dataBR(ctx.corpo.dataAv)}. Confira antes de salvar.`) : null),
    fs("Cálculo", h("div", { class: "g3" }, campo("Equação da TMB", eq), campo("Nível de atividade", fa), campo("Objetivo", objetivo), campo("Ajuste do VET (kcal)", numIn("ajuste", c.ajuste, "Ex.: -400 ou 300"), "Negativo para déficit, positivo para superávit."))),
    fs("Macronutrientes", h("div", { class: "g3" }, campo("Forma de definir a proteína", modo), campo("Proteína (% do VET)", numIn("ptnPct", c.ptnPct ?? 20)), campo("Proteína (g/kg)", numIn("ptnGkg", c.ptnGkg ?? 1.6)),
      campo("Gorduras (% do VET)", numIn("lipPct", c.lipPct ?? 30)), campo("Água (ml por kg)", numIn("mlKg", c.mlKg ?? 35)))),
    fs("Observações", h("textarea", { name: "obs", rows: 3, maxlength: 3000 }, c.obs || "")));
  const res = painelRes("Resultados");
  function calcular() {
    const v = { sexo: form.elements.sexo.value, idade: ler(form, "idade"), peso: ler(form, "peso"), altura: ler(form, "altura"), massaMagra: ler(form, "massaMagra"), tmbMedida: ler(form, "tmbMedida") };
    const equacao = eq.value, faV = Number(fa.value), ajuste = ler(form, "ajuste") || 0;
    const tm = C.tmb(equacao, v), get = tm ? tm * faV : null, vet = get ? get + ajuste : null;
    const mac = C.macros(vet, { modo: modo.value, ptnPct: ler(form, "ptnPct") ?? 20, lipPct: ler(form, "lipPct") ?? 30, ptnGkg: ler(form, "ptnGkg") ?? 1.6, peso: v.peso });
    const todas = Object.fromEntries(Object.keys(C.EQUACOES).map(k => [k, C.arred(C.tmb(k, v), 0)]));
    return { ...v, equacao, objetivo: objetivo.value, fa: faV, ajuste, modo: modo.value, ptnPct: ler(form, "ptnPct"), ptnGkg: ler(form, "ptnGkg"), lipPct: ler(form, "lipPct"), mlKg: ler(form, "mlKg") || 35, obs: form.elements.obs.value,
      resultados: { tmb: C.arred(tm, 0), get: C.arred(get, 0), vet: C.arred(vet, 0), macros: mac ? Object.fromEntries(Object.entries(mac).map(([k, x]) => [k, C.arred(x, 1)])) : null, agua: C.arred(C.agua(v.peso, ler(form, "mlKg") || 35), 0), todas } };
  }
  function pintar() {
    const d = calcular(), r = d.resultados;
    const falta = C.EQUACOES[d.equacao].precisa.filter(k => !d[k] && d[k] !== 0);
    res.corpo.replaceChildren(
      r.tmb ? [linhaRes("Taxa metabólica basal", `${f0(r.tmb)} kcal`, C.EQUACOES[d.equacao].nome), linhaRes("Gasto energético total", `${f0(r.get)} kcal`, `TMB × ${numBR(d.fa)}`),
        linhaRes("VET planejado", `${f0(r.vet)} kcal`, d.ajuste ? `Ajuste de ${d.ajuste > 0 ? "+" : ""}${d.ajuste} kcal` : "Sem ajuste", "ok")]
        : h("p", { class: "rot" }, `Para esta equação, informe: ${falta.map(k => ({ peso: "peso", altura: "altura", idade: "idade", sexo: "sexo", massaMagra: "massa magra", tmbMedida: "TMB medida" })[k]).join(", ")}.`),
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
const kcalPorcoes = r => Object.entries(r.porcoes || {}).reduce((t, [g, n]) => t + (Number(n) || 0) * (C.EQUIV[g]?.[1] || 0), 0);
// modelos prontos da Corpus (método por equivalentes e qualitativo), para adaptar a cada paciente
const refsEq = (cafe, lm, alm, lt, jan, ceia) => [["cafe", "07:00", cafe], ["lanche_manha", "10:00", lm], ["almoco", "12:30", alm], ["lanche_tarde", "16:00", lt], ["jantar", "19:30", jan], ["ceia", "22:00", ceia]]
  .filter(([, , p]) => p).map(([t, hr, p]) => ({ tipo: t, nome: REFEICOES[t], hora: hr, itens: [], texto: "", subs: "", porcoes: p }));
const BASE_ORIENT = "Beba água ao longo do dia. Prefira preparações assadas, cozidas ou grelhadas. Use ervas e temperos naturais. Mastigue com calma e evite telas durante as refeições.";
const MODELOS_PLANO = [
  ["Base por equivalentes · cerca de 1.500 kcal", { modo: "equivalentes", meta: { kcal: 1500 }, orientacoes: BASE_ORIENT, refeicoes: refsEq({ cereais: 1, laticinios: 1, frutas: 1 }, { frutas: 1, gorduras: 0.5 }, { cereais: 1.5, leguminosas: 1, carnes: 1, hortalicas: 3, gorduras: 0.5 }, { laticinios: 1, cereais: 0.5 }, { cereais: 0.5, carnes: 1, hortalicas: 2 }, null) }],
  ["Base por equivalentes · cerca de 1.800 kcal", { modo: "equivalentes", meta: { kcal: 1800 }, orientacoes: BASE_ORIENT, refeicoes: refsEq({ cereais: 1, laticinios: 1, frutas: 1 }, { frutas: 1, gorduras: 1 }, { cereais: 2, leguminosas: 1, carnes: 1, hortalicas: 3, gorduras: 0.5 }, { laticinios: 1, cereais: 1 }, { cereais: 1, carnes: 1, hortalicas: 2 }, { frutas: 1 }) }],
  ["Base por equivalentes · cerca de 2.200 kcal", { modo: "equivalentes", meta: { kcal: 2200 }, orientacoes: BASE_ORIENT, refeicoes: refsEq({ cereais: 1.5, laticinios: 1, frutas: 1, gorduras: 0.5 }, { frutas: 1, gorduras: 1, laticinios: 0.5 }, { cereais: 2, leguminosas: 1.5, carnes: 1.5, hortalicas: 3, gorduras: 0.5 }, { laticinios: 1, cereais: 1, frutas: 1 }, { cereais: 1.5, carnes: 1, hortalicas: 2, gorduras: 0.5 }, { laticinios: 1 }) }],
  ["Rotina com treino no fim do dia (equivalentes)", { modo: "equivalentes", meta: { kcal: 2000 }, rotina: "Treino às 18h. Pré-treino às 16h30 e refeição pós-treino no jantar.", orientacoes: BASE_ORIENT + " No dia sem treino, reduza 1 porção de cereais no jantar.", refeicoes: refsEq({ cereais: 1, laticinios: 1, frutas: 1 }, { frutas: 1, gorduras: 0.5 }, { cereais: 2, leguminosas: 1, carnes: 1, hortalicas: 3, gorduras: 0.5 }, { cereais: 1.5, frutas: 1, laticinios: 0.5 }, { cereais: 1.5, carnes: 1.5, hortalicas: 2 }, null) }],
  ["Alimentação equilibrada (qualitativo)", { modo: "qualitativo", orientacoes: BASE_ORIENT, refeicoes: [
    { tipo: "cafe", nome: "Café da manhã", hora: "07:00", itens: [], texto: "1 porção de pão integral, tapioca ou cuscuz + 1 fonte de proteína (ovo, queijo branco ou iogurte natural) + 1 fruta.", subs: "" },
    { tipo: "lanche_manha", nome: "Lanche da manhã", hora: "10:00", itens: [], texto: "1 fruta + 1 punhado pequeno de castanhas.", subs: "" },
    { tipo: "almoco", nome: "Almoço", hora: "12:30", itens: [], texto: "Metade do prato com verduras e legumes, um quarto com arroz ou tubérculo e feijão, um quarto com carne, frango, peixe ou ovos.", subs: "" },
    { tipo: "lanche_tarde", nome: "Lanche da tarde", hora: "16:00", itens: [], texto: "Iogurte natural com fruta e aveia, ou pão integral com queijo branco.", subs: "" },
    { tipo: "jantar", nome: "Jantar", hora: "19:30", itens: [], texto: "Mesma lógica do almoço, em porção um pouco menor. Pode trocar por omelete com salada.", subs: "" }] }]
].map(([titulo, conteudo]) => ({ titulo, conteudo, padrao: true }));
async function edPlano(c, ctx) {
  const rec = ctx.tipo === "recordatorio";
  const base = await todosAlimentos();
  const PORID = new Map(base.map(a => [a.id, a]));
  const achar = id => paraMotor(PORID.get(id)); // formato do motor de porções (motor-porcoes.js)
  const gasto = ultima(ctx.itens, "gasto")?.conteudo?.resultados;
  const VAZIO = () => ({ modo: "calculado", meta: {}, refeicoes: [], orientacoes: "", obs: "", rotina: "", recomendacoes: "", receitas: [], compras: null });
  const st = c ? Object.assign(VAZIO(), structuredClone(c)) : Object.assign(VAZIO(), { refeicoes: REF_PADRAO.map(([t, hr]) => ({ tipo: t, nome: REFEICOES[t], hora: hr, itens: [], texto: "", subs: "" })) });
  st.meta ||= {}; st.refeicoes ||= []; st.receitas ||= [];
  // tabela de equivalentes: a do profissional (ou a padrão), mantendo os valores que um plano salvo já usou
  const tabAtual = tabelaEquivalentes(BIB || []);
  const eqTab = { ...tabAtual, grupos: { ...tabAtual.grupos, ...(st.eqTab?.grupos || {}) } };
  const kcalPorcoes = r => macrosPorcoes(r.porcoes, eqTab).kcal;
  const grade = rec ? null : gradeEquivalentes(st, eqTab, () => { estado.sujo = true; lista.querySelectorAll("[data-kref]").forEach(x => { const r = st.refeicoes[Number(x.dataset.kref)]; if (r) x.textContent = `${f0(kcalPorcoes(r))} kcal`; }); });
  const wrap = h("div", { class: "plano" });
  const totais = h("div", { class: "plano-tot", role: "status" });
  const lista = h("div", { class: "plano-refs" });
  const MODOS = rec ? [["calculado", "Com cálculo"], ["qualitativo", "Só descrição"]] : [["calculado", "Por alimentos"], ["equivalentes", "Por equivalentes"], ["qualitativo", "Qualitativo"]];
  const marcaModo = () => modoSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.modo === (st.modo || "calculado"))));
  const modoSeg = h("div", { class: "seg", role: "group", "aria-label": "Método do plano" }, MODOS.map(([v, r]) =>
    h("button", { type: "button", dados: { modo: v }, "aria-pressed": "false", onclick: () => { st.modo = v; marcaModo(); estado.sujo = true; pintarTudo(); } }, r)));
  marcaModo();
  const dicaModo = h("p", { class: "rot" });
  const metaIn = k => { const i = numIn("meta_" + k, st.meta[k] != null ? C.arred(st.meta[k], 0) : ""); i.addEventListener("input", () => { st.meta[k] = nv(i.value); pintarTotais(); }); return i; };
  const metas = rec ? null : fs("Meta do plano", h("div", { class: "g5" }, C.NUTRIENTES.map(([k, rot, un]) => campo(`${rot} (${un})`, metaIn(k)))),
    gasto?.vet ? h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => { st.meta = { kcal: gasto.vet, cho: gasto.macros?.choG, ptn: gasto.macros?.ptnG, lip: gasto.macros?.lipG, fib: st.meta.fib || 25 }; estado.sujo = true; preencheMetas(); pintarTudo(); } }, ic("grafico"), `Usar último gasto energético (${f0(gasto.vet)} kcal)`) : h("p", { class: "rot" }, "Dica: calcule o gasto energético do paciente para preencher a meta com um toque."));
  // metas diárias que o paciente acompanha no diário (água e passos)
  st.metasDia ||= {};
  const mdIn = (k, ph) => { const i = h("input", { inputmode: "numeric", valor: st.metasDia[k] ?? "", placeholder: ph }); i.addEventListener("input", () => { st.metasDia[k] = nv(i.value); estado.sujo = true; }); return i; };
  const aguaIn = mdIn("agua", "Ex.: 2000"), passosIn = mdIn("passos", "Ex.: 7000");
  const metasDia = rec ? null : fs("Metas diárias no diário do paciente", h("div", { class: "g3" }, campo("Água (ml por dia)", aguaIn), campo("Passos por dia", passosIn),
    ctx.corpo.peso ? h("div", { class: "campo" }, h("span", { class: "rot" }, " "), h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => { st.metasDia.agua = Math.round(C.agua(ctx.corpo.peso) / 50) * 50; aguaIn.value = st.metasDia.agua; estado.sujo = true; } }, `Água: 35 ml/kg (${numBR(ctx.corpo.peso)} kg)`)) : null),
    h("p", { class: "rot" }, "O paciente vê o progresso do dia e da semana no diário (energia e macros pela meta acima, água e passos por estas metas)."));
  // cardápio de 7 dias gerado pelas trocas de equivalentes (o profissional revisa; o plano não muda)
  const semEl = h("div");
  function pintarSemana() {
    const sem = st.semana;
    semEl.replaceChildren(rec || st.modo !== "calculado" ? "" : fs("Cardápio de 7 dias", h("p", { class: "rot" }, "Gera uma variação para cada dia trocando os alimentos por equivalentes do mesmo grupo (dia 1 = plano acima). Confira antes de liberar: só entram alimentos com valores reais da tabela."),
      h("div", { class: "ed-bts" }, h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => {
        st.semana = MP.cardapioSemana(st, gruposMotor(tabelaEquivalentes(BIB || []), base), achar); estado.sujo = true; pintarSemana();
        toast(st.semana.some((d, i) => i && d.refeicoes.some(r => r.itens.some(x => x.trocadoDe))) ? "Cardápio de 7 dias gerado." : "Nenhum alimento do plano tem equivalentes na tabela: os 7 dias ficaram iguais.");
      } }, ic("troca"), sem ? "Gerar de novo" : "Gerar cardápio de 7 dias"),
        sem ? h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { delete st.semana; estado.sujo = true; pintarSemana(); } }, ic("x"), "Remover do plano") : null),
      sem ? verSemana(sem) : null));
  }
  const preencheMetas = () => metas?.querySelectorAll(".g5 input").forEach((inp, i) => { const k = C.NUTRIENTES[i][0]; inp.value = st.meta[k] != null ? String(C.arred(st.meta[k], 0)) : ""; });
  const area = (k, rows, max, ph) => { const t = h("textarea", { rows, maxlength: max, placeholder: ph }); t.value = st[k] || ""; t.addEventListener("input", () => { st[k] = t.value; }); return t; };
  const orient = area("orientacoes", 4, 4000, rec ? "Observações sobre o recordatório (dia típico, fim de semana, etc.)." : "Ex.: beber água ao longo do dia, temperar com ervas, preferir preparações assadas.");
  const obs = area("obs", 2, 2000, "Anotação interna (não aparece para o paciente).");
  const rotina = area("rotina", 2, 1500, "Ex.: acorda às 6h, trabalha das 8h às 17h, treina às 18h, dorme às 23h.");
  const recom = area("recomendacoes", 3, 3000, "Ex.: iogurte natural integral sem açúcar; pão 100% integral; whey protein isolado (conferir rótulo).");
  const receitas = h("div", { class: "rec-lista" });
  const compraLiga = h("input", { type: "checkbox", checked: Boolean(st.compras) });
  const compraDias = numIn("compraDias", st.compras?.dias || 7); compraDias.style.maxWidth = "90px";
  const syncCompras = () => { st.compras = compraLiga.checked ? { dias: Math.min(31, Math.max(1, Math.round(nv(compraDias.value) || 7))) } : null; };
  compraLiga.addEventListener("change", syncCompras); compraDias.addEventListener("input", syncCompras);
  const kcalLiga = h("input", { type: "checkbox", checked: st.kcalPaciente !== false, onchange: e => { st.kcalPaciente = e.target.checked; estado.sujo = true; } });
  const blocoKcal = rec ? null : fs("O que o paciente vê", h("label", { class: "check" }, kcalLiga, h("span", {}, "Mostrar calorias e macronutrientes por refeição no app do paciente")));
  const blocoCompras = rec ? null : fs("Lista de compras", h("div", { class: "filtros" }, h("label", { class: "check" }, compraLiga, h("span", {}, "Gerar lista de compras a partir dos alimentos do plano")), h("label", { class: "ed-data" }, h("span", {}, "Dias"), compraDias)),
    h("p", { class: "rot" }, "Disponível no método por alimentos. Aparece no PDF e na área do paciente."));
  function pintarReceitas() {
    receitas.replaceChildren(...st.receitas.map((r, i) => {
      const inp = (k, ph, max = 120) => { const x = h("input", { maxlength: max, valor: r[k] || "", placeholder: ph }); x.addEventListener("input", () => { r[k] = x.value; }); return x; };
      const ta = (k, ph) => { const x = h("textarea", { rows: 3, maxlength: 3000, placeholder: ph }); x.value = r[k] || ""; x.addEventListener("input", () => { r[k] = x.value; }); return x; };
      return h("section", { class: "card rec-it" }, h("div", { class: "g2" }, campo("Nome da receita", inp("titulo", "Ex.: Panqueca de banana e aveia")), campo("Rendimento", inp("rendimento", "Ex.: 2 porções", 60))),
        h("div", { class: "g2" }, campo("Ingredientes", ta("ingredientes", "Um por linha")), campo("Modo de preparo", ta("preparo", "Passo a passo"))),
        h("button", { type: "button", class: "bt bt-ghost bt-xs", onclick: () => { st.receitas.splice(i, 1); estado.sujo = true; pintarReceitas(); } }, ic("x"), "Remover receita"));
    }), h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => { st.receitas.push({ titulo: "", rendimento: "", ingredientes: "", preparo: "" }); pintarReceitas(); } }, ic("mais"), "Adicionar receita"));
  }

  function pintarTotais() {
    dicaModo.textContent = st.modo === "equivalentes" ? "Por equivalentes: defina porções de cada grupo por refeição. O paciente recebe a lista de substituição com as quantidades de cada alimento."
      : st.modo === "qualitativo" ? "Qualitativo: descreva as refeições em texto livre, sem cálculo." : "Por alimentos: monte cada refeição com o banco de alimentos e acompanhe os nutrientes em tempo real.";
    totais.hidden = false;
    if (st.modo === "qualitativo") { totais.replaceChildren(h("span", { class: "rot" }, "Plano qualitativo: sem cálculo de nutrientes.")); return; }
    if (st.modo === "equivalentes") {
      // a grade "Refeições do planejamento" mostra porções, macros e o resumo do dia
      totais.replaceChildren(); totais.hidden = true; grade?.pintarTotais();
      lista.querySelectorAll("[data-kref]").forEach(s => { const r = st.refeicoes[Number(s.dataset.kref)]; if (r) s.textContent = `${f0(kcalPorcoes(r))} kcal`; });
      return;
    }
    const { dia } = totaisPlano(st);
    const pct = (k) => st.meta[k] ? Math.round(dia[k] / st.meta[k] * 100) : null;
    const dist = dia.kcal ? { cho: dia.cho * 4 / dia.kcal * 100, ptn: dia.ptn * 4 / dia.kcal * 100, lip: dia.lip * 9 / dia.kcal * 100 } : null;
    totais.replaceChildren(h("div", { class: "tot-grade" }, C.NUTRIENTES.map(([k, rot, un]) => { const p = pct(k);
      return h("div", { class: "tot " + (p == null ? "" : p > 110 ? "acima" : p < 90 ? "abaixo" : "ok") }, h("small", {}, rot), h("b", {}, `${f0(dia[k])} ${un}`), p != null ? h("span", { class: "tot-barra" }, h("i", { style: null })) : null, p != null ? h("em", {}, `${p}% da meta`) : null); })),
      dist ? h("small", { class: "tot-dist" }, `Distribuição: carboidratos ${f0(dist.cho)}% · proteínas ${f0(dist.ptn)}% · gorduras ${f0(dist.lip)}%${ctx.corpo.peso ? ` · proteína ${numBR(C.arred(dia.ptn / ctx.corpo.peso, 1))} g/kg` : ""}`) : null);
    totais.querySelectorAll(".tot-barra i").forEach((i, n) => { const k = C.NUTRIENTES.filter(([kk]) => st.meta[kk])[n]?.[0]; if (k) i.style.width = Math.min(100, pct(k)) + "%"; });
    lista.querySelectorAll("[data-kref]").forEach(s => { const r = st.refeicoes[Number(s.dataset.kref)]; if (!r) return; const t = C.somar((r.itens || []).map(i => C.nutrientesItem(i.b, i.g)));
      s.textContent = `${f0(t.kcal)} kcal`; const m = s.parentElement.querySelector(".ref-macros"); if (m) m.textContent = t.kcal ? `C ${f0(t.cho)} g · P ${f0(t.ptn)} g · G ${f0(t.lip)} g` : ""; });
    pintarExtras();
    lista.querySelectorAll("[data-kit]").forEach(s => { const [ri, ii] = s.dataset.kit.split("-").map(Number); const it = st.refeicoes[ri]?.itens[ii]; if (it) s.textContent = f0(C.nutrientesItem(it.b, it.g).kcal); });
    analise.replaceChildren(!rec && dia.kcal ? analisePlano({ ...st, peso: ctx.corpo.peso }, dia) : "");
  }
  const analise = h("div", { class: "card plano-an" });
  // outros nutrientes do dia pelo motor (dado ausente fica fora da soma e é avisado, nunca vira NaN)
  const extras = h("details", { class: "card plano-extras" });
  function pintarExtras() {
    if (rec || st.modo !== "calculado") { extras.hidden = true; return; }
    const t = MP.totaisDia(st, achar).dia; extras.hidden = !t.valores.kcal;
    const lin = [["kj", "Energia", "kJ"], ["sat", "Gorduras saturadas", "g"], ["trans", "Gorduras trans", "g"], ["col", "Colesterol", "mg"], ["na", "Sódio", "mg"], ["ca", "Cálcio", "mg"], ["fe", "Ferro", "mg"]];
    extras.replaceChildren(h("summary", {}, "Outros nutrientes do dia"), h("div", { class: "tab-wrap" }, h("table", { class: "tabela" }, h("tbody", {}, lin.map(([k, r, u]) => h("tr", {}, h("td", {}, r),
      h("td", { class: "num" }, `${numBR(C.arred(t.valores[k], 1))} ${u}`), h("td", {}, t.incompletos.includes(k) ? h("small", { class: "rot" }, "parcial: algum alimento não tem esse dado na tabela") : null)))))));
  }
  // histórico das trocas por equivalente (só o profissional vê)
  const histEl = h("div");
  function pintarHistorico() {
    const l = [...(st.historico || [])].reverse();
    histEl.replaceChildren(l.length ? fs("Histórico de trocas", h("ul", { class: "lista hist-trocas" }, l.map(x => h("li", { class: "item" }, ic("troca"), h("div", { class: "corpo" },
      h("b", {}, `${x.de.nome} → ${x.para.nome}`), h("span", { class: "meta" }, `${x.refeicao ? x.refeicao + " · " : ""}${numBR(x.de.g)} g (${x.de.kcal} kcal) → ${numBR(x.para.g)} g (${x.para.kcal} kcal) · ${new Date(x.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`)))))) : null);
  }
  // trocar um alimento por outro do mesmo grupo de equivalência
  function trocar(ri, ii) {
    const it = st.refeicoes[ri].itens[ii];
    const { grupo, porcoes, atual, opcoes } = MP.opcoesTroca(it, gruposMotor(tabelaEquivalentes(BIB || []), base), achar);
    const cab = h("div", { class: "troca-atual" }, h("small", {}, "Na refeição agora"), h("b", {}, atual.nome), h("span", {}, [atual.medida, `${numBR(atual.gramas)} g`, `${f0(atual.valores.kcal)} kcal`, `C ${f0(atual.valores.cho)} · P ${f0(atual.valores.ptn)} · G ${f0(atual.valores.lip)} g`].filter(Boolean).join(" · ")));
    if (!grupo || !opcoes.length) return modal("Trocar por equivalente", "", h("div", {}, cab, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, grupo ? "Não há outros alimentos neste grupo da sua tabela de equivalentes." : "Este alimento não está em nenhum grupo da tabela de equivalentes. Inclua-o na lista do grupo para poder trocar.")),
      h("div", { class: "modal-acoes" }, h("a", { class: "bt bt-lin", href: "#alimentos/equivalentes" }, "Abrir tabela de equivalentes"))));
    const m = modal("Trocar por equivalente", `${grupo.nome} · ${numBR(porcoes)} porç${porcoes === 1 ? "ão" : "ões"} do grupo. As quantidades já estão ajustadas.`, h("div", {}, cab,
      h("ul", { class: "lista troca-lista" }, opcoes.map(o => h("li", { class: "item branco" }, h("div", { class: "corpo" }, h("b", {}, o.nome, o.estimado ? h("small", { class: "etq etq-amar sem-ponto" }, "valor do grupo") : null),
        h("span", { class: "meta" }, [o.medida, `${numBR(o.gramas)} g`, `${f0(o.valores.kcal)} kcal (${o.difKcal > 0 ? "+" : ""}${o.difKcal})`, `C ${f0(o.valores.cho)} · P ${f0(o.valores.ptn)} · G ${f0(o.valores.lip)} g`].filter(Boolean).join(" · "))),
        h("button", { type: "button", class: "bt bt-pri bt-sm", onclick: () => {
          const novo = MP.trocarItem(st, ri, ii, o, { autor: PROF?.nome || null, achar });
          const ni = novo.refeicoes[ri].itens[ii]; const al = PORID.get(ni.aid); if (al) ni.fonte = al.fonte;
          st.refeicoes = novo.refeicoes; st.historico = novo.historico; estado.sujo = true; m.fechar(); pintarTudo(); pintarHistorico(); toast(`Trocado: ${atual.nome} → ${o.nome}.`);
        } }, ic("troca"), "Trocar"))))), { largo: true });
  }
  function pintarRef(ri) {
    const r = st.refeicoes[ri], qual = st.modo === "qualitativo", eq = st.modo === "equivalentes";
    const nome = h("input", { class: "ref-nome", maxlength: 60, valor: r.nome || REFEICOES[r.tipo] || "", "aria-label": "Nome da refeição" }); nome.addEventListener("input", () => { r.nome = nome.value; if (eq) grade?.pintar(); });
    const hora = h("input", { type: "time", valor: r.hora || "", "aria-label": "Horário" }); hora.addEventListener("input", () => { r.hora = hora.value; if (eq) grade?.pintar(); });
    const mover = d => () => { const j = ri + d; if (j < 0 || j >= st.refeicoes.length) return; [st.refeicoes[ri], st.refeicoes[j]] = [st.refeicoes[j], st.refeicoes[ri]]; estado.sujo = true; pintarTudo(); };
    const texto = h("textarea", { rows: qual ? 4 : 2, maxlength: 3000, placeholder: qual ? "Descreva a refeição. Ex.: 1 fatia de pão integral com ovo mexido e 1 fruta." : "Observação da refeição (opcional)." }); texto.value = r.texto || ""; texto.addEventListener("input", () => { r.texto = texto.value; });
    const subs = h("textarea", { rows: 2, maxlength: 3000, placeholder: "Ex.: trocar o pão por 2 colheres de sopa de tapioca ou 1 unidade de batata-doce média." }); subs.value = r.subs || ""; subs.addEventListener("input", () => { r.subs = subs.value; });
    const porcoes = null; // no método por equivalentes as porções são editadas na grade "Refeições do planejamento"
    const itens = qual || eq ? null : h("div", { class: "ref-itens" }, (r.itens || []).length ? h("table", { class: "tabela ref-tab" }, h("thead", {}, h("tr", {}, ["Alimento", "Medida caseira", "Gramas", "kcal", ""].map(x => h("th", {}, x)))),
      h("tbody", {}, r.itens.map((it, ii) => {
        const g = numIn("g", it.g); g.classList.add("ref-g"); g.addEventListener("input", () => { it.g = nv(g.value); pintarTotais(); });
        const med = h("input", { class: "ref-med", maxlength: 60, valor: it.med || "", placeholder: "Ex.: 2 colheres de sopa" }); med.addEventListener("input", () => { it.med = med.value; });
        // medida caseira: quantidade × medida da tabela calcula os gramas; "Outra" libera o texto livre
        const meds = PORID.get(it.aid)?.medidas || [];
        let celMed = med;
        if (meds.length) {
          const qtd = numIn("q", it.mq ?? "", "1"); qtd.classList.add("ref-q"); qtd.setAttribute("aria-label", "Quantidade de medidas");
          const sel = h("select", { class: "ref-sel", "aria-label": "Medida caseira" }, meds.map((m, mi) => h("option", { value: String(mi), selected: it.mu === m[0] }, `${m[0]} (${numBR(m[1])} g)`)), h("option", { value: "outra", selected: it.mu == null && !!it.med }, "Outra (digitar)"));
          const aplicarMed = () => {
            med.hidden = sel.value !== "outra"; if (sel.value === "outra") { delete it.mu; delete it.mg; delete it.mq; return; }
            const [txt, gm] = meds[Number(sel.value)], q = nv(qtd.value) || 1;
            Object.assign(it, { mq: q, mu: txt, mg: gm, med: `${numBR(q)} ${txt}`, g: C.arred(q * gm, 1) }); g.value = numBR(it.g); estado.sujo = true; pintarTotais();
          };
          sel.addEventListener("change", aplicarMed); qtd.addEventListener("input", () => { if (sel.value !== "outra") aplicarMed(); });
          med.hidden = sel.value !== "outra";
          const mult = h("div", { class: "ref-mult", role: "group", "aria-label": "Multiplicar porção" }, [["½", 0.5], ["1", 1], ["1½", 1.5], ["2", 2]].map(([r, v]) => h("button", { type: "button", class: "chip", onclick: () => { if (sel.value === "outra") sel.value = "0"; qtd.value = numBR(v); aplicarMed(); } }, r + "×")));
          celMed = h("div", { class: "ref-medsel" }, qtd, sel, med, mult);
        }
        return h("tr", {}, h("td", { class: "ref-al" }, it.nome, it.fonte ? h("small", { class: "al-g" }, it.fonte) : null), h("td", {}, celMed), h("td", {}, h("div", { class: "ref-gbal" }, g, botaoBalanca(g, { modo: "alimento" }))), h("td", { class: "num", dados: { kit: `${ri}-${ii}` } }, "0"),
          h("td", { class: "ref-acoes" }, h("button", { type: "button", class: "bt bt-ghost bt-xs", title: "Trocar por equivalente", "aria-label": "Trocar " + it.nome + " por equivalente", onclick: () => trocar(ri, ii) }, ic("troca")),
            h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover " + it.nome, onclick: () => { r.itens.splice(ii, 1); estado.sujo = true; pintarTudo(); } }, ic("x"))));
      }))) : null, buscaAlimento(base, al => { (r.itens ||= []).push({ aid: al.id, nome: al.n, fonte: al.fonte, g: al.m ? al.m[1] : 100, med: al.m ? `1 ${al.m[0]}` : "", ...(al.m ? { mq: 1, mu: al.m[0], mg: al.m[1] } : {}), b: { kcal: al.kcal, cho: al.cho, ptn: al.ptn, lip: al.lip, fib: al.fib } }); estado.sujo = true; pintarTudo(); }));
    return h("section", { class: "card ref" },
      h("div", { class: "ref-cab" }, nome, hora, qual ? null : h("span", { class: "etq etq-bege sem-ponto", dados: { kref: ri } }, "0 kcal"), qual || eq ? null : h("small", { class: "ref-macros" }),
        h("div", { class: "ref-ord" }, h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Subir refeição", disabled: ri === 0, onclick: mover(-1) }, "↑"),
          h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Descer refeição", disabled: ri === st.refeicoes.length - 1, onclick: mover(1) }, "↓"),
          h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover refeição", onclick: async () => { if ((r.itens || []).length && !await confirmar("Remover refeição?", `"${r.nome}" e os alimentos dela saem do plano.`, "Remover", true)) return; st.refeicoes.splice(ri, 1); estado.sujo = true; pintarTudo(); } }, ic("x")))),
      itens, porcoes, campo(qual ? "Descrição" : eq ? "Sugestão de cardápio (opcional)" : "Observação", texto), rec || eq ? null : campo("Substituições", subs));
  }
  function pintarTudo() {
    lista.replaceChildren(st.modo === "equivalentes" && grade ? grade.el : null, ...st.refeicoes.map((_, i) => pintarRef(i)), h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.refeicoes.push({ tipo: "outro", nome: "Nova refeição", hora: "", itens: [], texto: "", subs: "" }); estado.sujo = true; pintarTudo(); } }, ic("mais"), "Adicionar refeição"));
    analise.hidden = rec || st.modo !== "calculado";
    if (st.modo === "equivalentes") grade?.pintar();
    pintarExtras(); pintarSemana();
    if (blocoCompras) blocoCompras.hidden = st.modo !== "calculado";
    pintarTotais();
  }
  wrap.append(h("div", { class: "plano-topo" }, modoSeg, dicaModo), rec ? null : fs("Rotina do paciente", rotina, h("p", { class: "rot" }, "Horários de acordar, trabalho, treino e sono. Ajuda a distribuir as refeições e sai no PDF.")),
    metas, metasDia, totais, lista, extras, analise, histEl, semEl,
    fs(rec ? "Observações do recordatório" : "Orientações gerais ao paciente", orient),
    rec ? null : fs("Produtos e marcas recomendados", recom),
    rec ? null : fs("Receitas", receitas), blocoKcal, blocoCompras, rec ? null : fs("Anotação interna", obs));
  pintarReceitas(); pintarTudo(); pintarHistorico(); pintarSemana();
  return {
    el: wrap,
    coletar: () => { const o = { ...structuredClone(st), peso: ctx.corpo.peso ?? null }; if (st.modo === "equivalentes") o.eqTab = snapshotEq(st, eqTab); else delete o.eqTab; return o; },
    aplicar: (conteudo) => { const novo = structuredClone(conteudo || {}); Object.keys(st).forEach(k => delete st[k]); Object.assign(st, VAZIO(), novo); st.meta ||= {}; st.receitas ||= [];
      orient.value = st.orientacoes || ""; obs.value = st.obs || ""; rotina.value = st.rotina || ""; recom.value = st.recomendacoes || "";
      compraLiga.checked = Boolean(st.compras); kcalLiga.checked = st.kcalPaciente !== false; compraDias.value = String(st.compras?.dias || 7);
      marcaModo(); preencheMetas(); pintarReceitas(); pintarTudo(); pintarHistorico(); }
  };
}
// campo de busca de alimentos com lista de sugestões
// ================================================================= PRESCRIÇÃO
function edPrescricao(c, ctx) {
  const st = c ? structuredClone(c) : { itens: [{ nome: "", dose: "", posologia: "", duracao: "", obs: "" }], orientacoes: "" };
  st.itens ||= [];
  const lista = h("div", { class: "presc" });
  const orient = h("textarea", { rows: 3, maxlength: 3000, placeholder: "Ex.: tomar com água, junto a uma refeição. Suspender e avisar em caso de desconforto." });
  orient.value = st.orientacoes || ""; orient.addEventListener("input", () => { st.orientacoes = orient.value; });
  const inp = (it, k, ph, max = 200) => { const i = h("input", { maxlength: max, valor: it[k] || "", placeholder: ph }); i.addEventListener("input", () => { it[k] = i.value; inter.atualizar(); }); return i; };
  const inter = painelInteracoes(() => st.itens, ctx.pid ? ctx.perfil : null);
  function pintar() {
    inter.atualizar();
    lista.replaceChildren(...st.itens.map((it, i) => h("section", { class: "card presc-it" }, h("div", { class: "presc-n" }, String(i + 1)),
      h("div", { class: "presc-campos" }, campo("Suplemento ou fórmula", inp(it, "nome", "Nome e composição", 300)),
        h("div", { class: "g3" }, campo("Dose", inp(it, "dose", "Ex.: 1 cápsula / 30 g")), campo("Como usar", inp(it, "posologia", "Ex.: após o almoço")), campo("Duração", inp(it, "duracao", "Ex.: 60 dias"))),
        campo("Observação", inp(it, "obs", "Opcional", 400))),
      h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover item", onclick: () => { st.itens.splice(i, 1); estado.sujo = true; pintar(); } }, ic("x")))),
      h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.itens.push({ nome: "", dose: "", posologia: "", duracao: "", obs: "" }); pintar(); lista.querySelectorAll(".presc-it input")[(st.itens.length - 1) * 5]?.focus(); } }, ic("mais"), "Adicionar item"));
  }
  pintar();
  return { el: h("div", {}, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "A prescrição sai impressa com seu nome e registro profissional. Prescreva conforme as normas do seu conselho.")), lista, inter.el, fs("Orientações", orient)),
    coletar: () => structuredClone(st), aplicar: conteudo => { Object.assign(st, { itens: [], orientacoes: "" }, structuredClone(conteudo || {})); orient.value = st.orientacoes || ""; pintar(); } };
}

// ================================================================= PRESCRIÇÃO DE MANIPULADOS
// O profissional escreve ativos e doses; o sistema não sugere doses (decisão do profissional, conforme o conselho).
const FORMAS = ["Cápsulas", "Sachês", "Pó (pote)", "Solução oral", "Gotas", "Goma/chocolate funcional", "Creme/gel", "Outra"];
function edManipulado(c, ctx) {
  const nova = () => ({ nome: "", forma: "Cápsulas", quantidade: "", ativos: [{ ativo: "", dose: "" }], excipiente: "", posologia: "", duracao: "" });
  const st = c ? structuredClone(c) : { formulas: [nova()], orientacoes: "" };
  st.formulas ||= [];
  const lista = h("div", { class: "presc" });
  const orient = h("textarea", { rows: 3, maxlength: 3000, placeholder: "Ex.: manipular em farmácia de confiança. Tomar com água após a refeição." });
  orient.value = st.orientacoes || ""; orient.addEventListener("input", () => { st.orientacoes = orient.value; });
  const inp = (o, k, ph, max = 200) => { const i = h("input", { maxlength: max, valor: o[k] || "", placeholder: ph }); i.addEventListener("input", () => { o[k] = i.value; estado.sujo = true; inter.atualizar(); }); return i; };
  const inter = painelInteracoes(() => st.formulas.flatMap(f => (f.ativos || []).map(a => ({ nome: a.ativo, dose: a.dose, posologia: f.posologia }))), ctx.pid ? ctx.perfil : null);
  function pintar() {
    inter.atualizar();
    lista.replaceChildren(...st.formulas.map((f, fi) => {
      const forma = h("select", {}, FORMAS.map(x => h("option", { selected: f.forma === x }, x))); forma.addEventListener("change", () => { f.forma = forma.value; });
      const ativos = h("div", { class: "manip-ativos" }, (f.ativos ||= []).map((a, ai) => h("div", { class: "manip-at" }, inp(a, "ativo", "Ativo", 160), inp(a, "dose", "Dose (ex.: 200 mg)", 60),
        h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover ativo", onclick: () => { f.ativos.splice(ai, 1); pintar(); } }, ic("x")))),
        h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { f.ativos.push({ ativo: "", dose: "" }); pintar(); } }, ic("mais"), "Ativo"));
      return h("section", { class: "card presc-it" }, h("div", { class: "presc-n" }, String(fi + 1)),
        h("div", { class: "presc-campos" }, h("div", { class: "g3" }, campo("Nome da fórmula (opcional)", inp(f, "nome", "Ex.: Fórmula 1")), campo("Forma", forma), campo("Quantidade", inp(f, "quantidade", "Ex.: 60 cápsulas"))),
          campo("Ativos e doses por unidade", ativos), h("div", { class: "g3" }, campo("Excipiente", inp(f, "excipiente", "Opcional")), campo("Como usar", inp(f, "posologia", "Ex.: 1 cápsula após o almoço")), campo("Duração", inp(f, "duracao", "Ex.: 60 dias")))),
        h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover fórmula", onclick: () => { st.formulas.splice(fi, 1); estado.sujo = true; pintar(); } }, ic("x")));
    }), h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.formulas.push(nova()); pintar(); } }, ic("mais"), "Adicionar fórmula"));
  }
  pintar();
  return { el: h("div", {}, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Sai impressa com seu nome e registro profissional, pronta para a farmácia de manipulação. Prescreva dentro das normas do seu conselho.")), lista, inter.el, fs("Orientações", orient)),
    coletar: () => structuredClone(st), aplicar: conteudo => { Object.assign(st, { formulas: [], orientacoes: "" }, structuredClone(conteudo || {})); orient.value = st.orientacoes || ""; pintar(); } };
}

// ================================================================= PEDIDO DE EXAMES
// protocolos de pedido: atalhos que marcam um conjunto de exames (sugestões; o profissional ajusta ao caso)
export const PROTOCOLOS_PEDIDO = {
  "Check-up nutricional": ["Hemograma completo", "Ferritina", "Glicemia de jejum", "Hemoglobina glicada (HbA1c)", "Colesterol total e frações", "Triglicerídeos", "TGO (AST)", "TGP (ALT)", "Creatinina", "TSH", "Vitamina D (25-OH)", "Vitamina B12"],
  "Investigação de anemia": ["Hemograma completo", "Ferritina", "Ferro sérico", "Índice de saturação da transferrina", "Vitamina B12", "Ácido fólico"],
  "Perfil metabólico": ["Glicemia de jejum", "Hemoglobina glicada (HbA1c)", "Insulina de jejum", "Colesterol total e frações", "Triglicerídeos", "Ácido úrico", "TGP (ALT)", "Gama-GT", "PCR ultrassensível"],
  "Função renal": ["Ureia", "Creatinina", "Ácido úrico", "Urina tipo 1 (EAS)"],
  "Tireoide": ["TSH", "T4 livre"],
  "Micronutrientes": ["Ferritina", "Vitamina D (25-OH)", "Vitamina B12", "Ácido fólico", "Zinco", "Magnésio", "Cálcio"]
};
// avaliações feitas no consultório, que também entram no pedido e no acompanhamento do paciente
export const AVALIACOES_CONSULTORIO = {
  antropometria: ["Antropometria", "Peso, altura, circunferências e dobras cutâneas."],
  bioimpedancia: ["Bioimpedância", "Composição corporal pela balança de bioimpedância."],
  recordatorio: ["Recordatório alimentar", "O que você comeu nas últimas 24 horas."],
  questionario: ["Questionário", "Perguntas sobre hábitos, sintomas e rotina."],
  fotos: ["Fotos de acompanhamento", "Fotos de frente, lado e costas para comparar a evolução."]
};
export const PREPARO_BIA = "Para a bioimpedância: evite exercício intenso nas 12 horas anteriores, não consuma bebida alcoólica nas 24 horas anteriores, evite café e chás no dia, esvazie a bexiga antes do exame e venha com roupa leve.";
function edPedido(c) {
  c = c || {}; const marcados = new Set(c.exames || []), avs = new Set(c.avaliacoes || []);
  const form = h("form", { class: "ed-form", onsubmit: e => e.preventDefault() });
  const outros = h("textarea", { name: "outros", rows: 2, maxlength: 2000, placeholder: "Outros exames, um por linha." }, c.outros || "");
  const just = h("textarea", { name: "justificativa", rows: 2, maxlength: 2000, placeholder: "Ex.: acompanhamento nutricional; investigação de deficiência de ferro." }, c.justificativa || "");
  const jejum = h("select", { name: "jejum" }, ["", "Jejum de 8 horas.", "Jejum de 12 horas.", "Jejum conforme orientação do laboratório."].map(v => h("option", { value: v, selected: (c.jejum || "") === v }, v || "Sem orientação de jejum")));
  const preparo = h("textarea", { name: "preparo", rows: 3, maxlength: 2000, placeholder: "Orientações de preparo que o paciente verá na área dele." }, c.preparo || "");
  const prazo = h("input", { type: "date", name: "prazo", valor: c.prazo || "", min: hoje() });
  const marcar = lista => { form.querySelectorAll("input[name=ex]").forEach(i => { if (lista.includes(i.value)) i.checked = true; }); conta(); };
  const contador = h("small", { class: "rot" });
  const conta = () => { contador.textContent = `${form.querySelectorAll("input[name=ex]:checked").length} exame(s) marcado(s)`; };
  const bia = h("input", { type: "checkbox", name: "av", value: "bioimpedancia", checked: avs.has("bioimpedancia") });
  bia.addEventListener("change", () => { if (bia.checked && !preparo.value.includes("bioimpedância")) preparo.value = (preparo.value ? preparo.value.trim() + "\n" : "") + PREPARO_BIA; });
  form.append(
    fs("Protocolos prontos", h("p", { class: "rot" }, "Um toque marca o conjunto. São sugestões: ajuste ao caso do paciente."),
      h("div", { class: "chips ped-prot" }, Object.entries(PROTOCOLOS_PEDIDO).map(([n, l]) => h("button", { type: "button", class: "chip", onclick: () => marcar(l) }, ic("mais"), n))),
      h("div", { class: "ed-bts" }, contador, h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { form.querySelectorAll("input[name=ex]").forEach(i => { i.checked = false; }); conta(); } }, "Limpar seleção"))),
    h("div", { class: "pedido-grade" }, Object.entries(PEDIDO_GRUPOS).map(([g, l]) => h("fieldset", { class: "card pedido-g" }, h("legend", {}, h("b", {}, g)),
      l.map(e => h("label", { class: "check" }, h("input", { type: "checkbox", name: "ex", value: e, checked: marcados.has(e), onchange: conta }), h("span", {}, e)))))),
    fs("Avaliações no consultório", h("p", { class: "rot" }, "Aparecem para o paciente junto com o pedido, com o preparo."),
      h("div", { class: "g3" }, Object.entries(AVALIACOES_CONSULTORIO).map(([k, [r, d]]) => h("label", { class: "check" }, k === "bioimpedancia" ? bia : h("input", { type: "checkbox", name: "av", value: k, checked: avs.has(k) }), h("span", {}, h("b", {}, r), h("small", { class: "rot" }, " " + d)))))),
    fs("Complemento", campo("Outros exames", outros), campo("Indicação clínica", just), h("div", { class: "g2" }, campo("Jejum", jejum), campo("Fazer até (opcional)", prazo)), campo("Preparo para o paciente", preparo)));
  conta();
  const coletar = () => ({ ...c, exames: [...form.querySelectorAll("input[name=ex]:checked")].map(i => i.value), avaliacoes: [...form.querySelectorAll("input[name=av]:checked")].map(i => i.value),
    outros: outros.value, justificativa: just.value, jejum: jejum.value, preparo: preparo.value, prazo: prazo.value });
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
  const doLaudo = new WeakSet(), avisoLaudo = h("div");
  const ultimoDe = nome => { for (const i of [...anteriores].sort((a, b) => (b.conteudo.coleta || b.data).localeCompare(a.conteudo.coleta || a.data))) { const r = (i.conteudo.itens || []).find(x => x.exame === nome); if (r) return `${numBR(r.valor)} em ${dataBR(i.conteudo.coleta || i.data)}`; } return ""; };
  function pintar() {
    corpo.replaceChildren(...st.itens.map((it, i) => {
      const cel = (k, ph, w) => { const x = k === "exame" || k === "unidade" ? h("input", { maxlength: 80, valor: it[k] ?? "", placeholder: ph }) : numIn(k, it[k], ph); if (w) x.style.width = w; x.addEventListener("input", () => { it[k] = k === "exame" || k === "unidade" ? x.value : x.value.trim(); flag(); }); return x; };
      const st2 = h("td", { class: "ex-st" });
      const flag = () => { const s = foraFaixa(it); st2.replaceChildren(s === "alto" ? h("span", { class: "etq etq-alerta" }, "Acima") : s === "baixo" ? h("span", { class: "etq etq-amar" }, "Abaixo") : s === "ok" ? h("span", { class: "etq etq-verde" }, "Na faixa") : ""); };
      flag();
      const ant = it.exame ? ultimoDe(it.exame) : "";
      return h("tr", { class: doLaudo.has(it) ? "ex-laudo" : null }, h("td", {}, cel("exame", "Exame"), doLaudo.has(it) ? h("small", { class: "ex-do-laudo" }, "Do laudo · confira") : null, ant ? h("small", { class: "ex-ant" }, `Anterior: ${ant}`) : null), h("td", {}, cel("valor", "Valor", "90px")), h("td", {}, cel("unidade", "Unidade", "90px")),
        h("td", {}, cel("min", "Mín.", "70px")), h("td", {}, cel("max", "Máx.", "70px")), st2,
        h("td", {}, h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover", onclick: () => { st.itens.splice(i, 1); estado.sujo = true; pintar(); } }, ic("x"))));
    }));
  }
  const add = h("select", { "aria-label": "Adicionar exame comum", onchange: e => { const p = EXAMES_COMUNS[Number(e.target.value)]; if (p) { st.itens.push({ exame: p[0], valor: "", unidade: p[1], min: p[2] === "" ? "" : String(p[2]), max: p[3] === "" ? "" : String(p[3]) }); estado.sujo = true; pintar(); } e.target.value = ""; } },
    h("option", { value: "" }, "+ Adicionar exame comum"), EXAMES_COMUNS.map((p, i) => h("option", { value: String(i) }, p[0])));
  const todos = h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: () => { const ja = new Set(st.itens.map(x => x.exame)); for (const p of EXAMES_COMUNS.slice(0, 15)) if (!ja.has(p[0])) st.itens.push({ exame: p[0], valor: "", unidade: p[1], min: p[2] === "" ? "" : String(p[2]), max: p[3] === "" ? "" : String(p[3]) }); estado.sujo = true; pintar(); } }, "Adicionar painel básico");
  const aplicarLaudo = ({ escolhidos, dataColeta, arquivo }) => {
    for (const r of escolhidos) {
      const mesmo = st.itens.find(x => semAc(x.exame).trim() === semAc(r.exame) && String(x.valor ?? "").trim() === "");
      const temRef = r.min !== "" || r.max !== "";
      const alvo = mesmo || { exame: r.exame, valor: "", unidade: "", min: "", max: "" };
      Object.assign(alvo, { valor: r.valor, unidade: r.unidade || alvo.unidade, min: temRef ? r.min : alvo.min, max: temRef ? r.max : alvo.max });
      if (!mesmo) st.itens.push(alvo);
      doLaudo.add(alvo);
    }
    if (dataColeta) { st.coleta = dataColeta; coleta.value = dataColeta; }
    estado.sujo = true; pintar();
    const url = URL.createObjectURL(arquivo);
    avisoLaudo.replaceChildren(h("div", { class: "msg msg-info laudo-aviso" }, ic("info"), h("span", {}, h("b", {}, `${escolhidos.length} resultado${escolhidos.length === 1 ? "" : "s"} preenchido${escolhidos.length === 1 ? "" : "s"} a partir do laudo. `), "Confira cada valor, unidade e referência com o arquivo e corrija o que for preciso antes de salvar."),
      h("a", { class: "bt bt-lin bt-sm", href: url, target: "_blank", rel: "noopener" }, "Abrir o laudo")));
  };
  const arqLaudo = h("input", { type: "file", accept: "application/pdf,image/jpeg,image/png,image/webp,image/*", hidden: true, "aria-label": "Arquivo do laudo", onchange: () => { const f = arqLaudo.files[0]; arqLaudo.value = ""; if (f) lerLaudo(f, { st, pid: ctx.pid, aplicar: aplicarLaudo }); } });
  const btLaudo = h("button", { type: "button", class: "bt bt-pri bt-sm", onclick: () => arqLaudo.click() }, ic("subir"), "Ler laudo (PDF ou foto)");
  pintar();
  // pedido de exames a que estes resultados respondem: ao salvar, o pedido avança para "Resultados lançados"
  const pedidos = ctx.itens.filter(i => i.tipo === "pedido_exames").sort((a, b) => String(b.data).localeCompare(String(a.data)));
  if (st.pedidoId === undefined && pedidos[0] && !ctx.item) { const ped = sessionStorage.getItem("corpus_pedido"); sessionStorage.removeItem("corpus_pedido"); st.pedidoId = pedidos.some(p => p.id === ped) ? ped : pedidos[0].id; }
  const pedSel = pedidos.length ? h("select", { "aria-label": "Pedido relacionado" }, h("option", { value: "" }, "Nenhum"), pedidos.map(p => h("option", { value: p.id, selected: st.pedidoId === p.id }, `${p.titulo} · ${dataBR(p.data)}`))) : null;
  // laudos que o paciente enviou para o pedido escolhido: lidos aqui mesmo, sem baixar e subir de novo
  const laudosPac = h("div", { class: "laudos-pac" });
  let FLUXO = null;
  async function pintarLaudosPac() {
    if (!ctx.pid || !pedidos.length) return;
    try { FLUXO ||= (await api(`/prof/exames/paciente/${encodeURIComponent(ctx.pid)}`)).pedidos; } catch { return; }
    const p = FLUXO.find(x => x.id === st.pedidoId);
    if (p?.fluxo?.coleta && !ctx.item && !st._coletaDoPedido) { st._coletaDoPedido = true; st.coleta = p.fluxo.coleta; coleta.value = p.fluxo.coleta; if (p.fluxo.laboratorio && !lab.value) { st.laboratorio = p.fluxo.laboratorio; lab.value = p.fluxo.laboratorio; } }
    laudosPac.replaceChildren(p?.laudos?.length ? h("div", { class: "msg msg-info laudos-pac-l" }, ic("doc"), h("span", {}, h("b", {}, `O paciente enviou ${p.laudos.length} arquivo${p.laudos.length === 1 ? "" : "s"} para este pedido. `), "Leia aqui para preencher os resultados."),
      p.laudos.map(l => h("button", { type: "button", class: "bt bt-pri bt-sm", onclick: async ev => {
        const bt = ev.currentTarget; bt.disabled = true;
        try {
          const { url } = await api(`/documentos/${l.id}/link`, { metodo: "POST", dados: {} });
          const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) throw new Error("Não foi possível abrir o laudo.");
          const blob = await r.blob();
          await lerLaudo(new File([blob], `laudo.${l.tipo || "pdf"}`, { type: blob.type }), { st, pid: null, aplicar: aplicarLaudo });
        } catch (e) { toast(e.message, true); } finally { bt.disabled = false; }
      } }, ic("olho"), `Ler laudo ${l.tipo ? l.tipo.toUpperCase() : ""} de ${dataBR(l.data.slice(0, 10))}`))) : "");
  }
  pedSel?.addEventListener("change", () => { st.pedidoId = pedSel.value || null; pintarLaudosPac(); });
  pintarLaudosPac();
  return { el: h("div", {}, fs("Coleta", h("div", { class: pedSel ? "g3" : "g2" }, campo("Data da coleta", coleta), campo("Laboratório", lab), pedSel ? campo("Responde ao pedido", pedSel) : null)),
    h("section", { class: "card" }, h("div", { class: "filtros" }, btLaudo, arqLaudo, add, todos, h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { st.itens.push({ exame: "", valor: "", unidade: "", min: "", max: "" }); pintar(); } }, ic("mais"), "Outro exame")),
      laudosPac, avisoLaudo, h("div", { class: "tab-wrap" }, h("table", { class: "tabela ex-tab" }, h("thead", {}, h("tr", {}, ["Exame", "Resultado", "Unidade", "Ref. mín.", "Ref. máx.", "", ""].map(x => h("th", {}, x)))), corpo)),
      h("p", { class: "rot" }, "As referências sugeridas são valores usuais para adultos. Use sempre a referência do laudo do laboratório. \"Acima\" e \"Abaixo\" só comparam o resultado com a referência informada, como apoio: não são diagnóstico.")),
    fs("Interpretação", obs)), coletar: () => { const o = structuredClone(st); delete o._coletaDoPedido; return o; } };
}

// ---------- leitura do laudo (PDF ou foto), feita no próprio aparelho
const TIPOS_LAUDO_DOC = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export async function lerLaudo(arquivo, { st, pid, aplicar }) {
  if (arquivo.size > 25 * 1048576) return toast("Arquivo muito grande (acima de 25 MB).", true);
  const etapa = h("p", { class: "laudo-etapa", role: "status" }, "Preparando a leitura…");
  const barra = h("progress", { class: "laudo-prog", max: 100, value: 0 });
  const corpo = h("div", { class: "laudo" }, h("p", { class: "msg msg-info" }, ic("cadeado"), h("span", {}, "A leitura acontece neste aparelho. O laudo não é enviado a nenhum serviço externo.")), etapa, barra);
  let fechado = false;
  const m = modal("Ler laudo de exames", arquivo.name || "Laudo", corpo, { largo: true, aoFechar: () => { fechado = true; } });
  let L, lido;
  try {
    L = await import("/clinica/portal/laudo.js");
    lido = await L.lerArquivo(arquivo, (txt, p) => { etapa.textContent = txt + "…"; if (p != null) barra.value = Math.round(p * 100); });
  } catch (e) {
    console.error(e);
    if (!fechado) corpo.replaceChildren(h("div", { class: "msg msg-erro" }, ic("alerta"), h("span", {}, e?.message && /formato|suportad/i.test(e.message) ? e.message : "Não foi possível ler este arquivo. Tente outro PDF ou uma foto nítida e reta do laudo.")),
      h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => m.fechar() }, "Fechar")));
    return;
  }
  if (fechado) return;
  const { itens, coleta: dataLaudo } = L.interpretar(lido.linhas);
  const ja = new Map(st.itens.filter(x => String(x.valor ?? "").trim() !== "").map(x => [semAc(x.exame).trim(), x]));
  const caixas = itens.map(() => h("input", { type: "checkbox", checked: true }));
  const usarData = dataLaudo ? h("input", { type: "checkbox", checked: true }) : null;
  const podeGuardar = pid && TIPOS_LAUDO_DOC.includes(arquivo.type) && arquivo.size <= 8 * 1048576;
  const guardar = podeGuardar ? h("input", { type: "checkbox", checked: true }) : null;
  const texto = h("details", { class: "laudo-texto" }, h("summary", {}, "Ver o texto lido do laudo"), h("pre", {}, lido.linhas.join("\n").trim() || "(nenhum texto encontrado)"));
  const btOk = h("button", { type: "button", class: "bt bt-pri" }, ic("ok"), "Preencher os campos");
  const atualizar = () => { const n = caixas.filter(c => c.checked).length; btOk.disabled = !n && !usarData?.checked; btOk.lastChild.textContent = n ? `Preencher ${n} resultado${n === 1 ? "" : "s"}` : "Preencher os campos"; };
  caixas.forEach(c => c.addEventListener("change", atualizar)); usarData?.addEventListener("change", atualizar);
  btOk.addEventListener("click", async () => {
    const escolhidos = itens.filter((_, i) => caixas[i].checked);
    aplicar({ escolhidos, dataColeta: usarData?.checked ? dataLaudo : "", arquivo });
    m.fechar();
    toast("Campos preenchidos. Confira com o laudo e salve.");
    if (guardar?.checked) {
      const dt = dataBR(usarData?.checked ? dataLaudo : st.coleta || hoje());
      try { await api("/prof/documentos", { metodo: "POST", corpo: arquivo, headers: { "content-type": arquivo.type, "x-paciente": pid, "x-titulo": encodeURIComponent(`Laudo de exames ${dt}`), "x-visibilidade": "privado", "x-categoria": "exames" } }); toast("Campos preenchidos e laudo guardado nos documentos do paciente."); }
      catch (e) { sair401(e); toast("Os campos foram preenchidos, mas o laudo não foi guardado: " + e.message, true); }
    }
  });
  atualizar();
  corpo.replaceChildren(
    itens.length ? h("p", { class: "laudo-res" }, h("b", {}, `Encontramos ${itens.length} resultado${itens.length === 1 ? "" : "s"}.`), " Desmarque o que não quiser usar. Depois de preencher, confira cada valor com o laudo antes de salvar.")
      : h("div", { class: "msg msg-erro" }, ic("alerta"), h("span", {}, "Não reconhecemos resultados neste arquivo. Em foto, tente de novo com o laudo reto, inteiro e bem iluminado. Você também pode preencher manualmente.")),
    lido.metodo === "ocr" && itens.length ? h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, "Leitura feita a partir de imagem: números podem ser trocados (ex.: 8 e 3, vírgula e ponto). Confira com atenção redobrada.")) : null,
    itens.length ? h("ul", { class: "laudo-lista" }, itens.map((r, i) => { const ant = ja.get(semAc(r.exame)); return h("li", {}, h("label", { class: "check" }, caixas[i], h("span", {},
      h("b", {}, r.exame), h("span", { class: "laudo-val" }, `${numBR(r.valor)} ${r.unidade}`.trim()),
      h("small", {}, r.min !== "" || r.max !== "" ? `Referência do laudo: ${refTexto(r)} ${r.unidade}`.trim() : "Referência não encontrada no laudo: preencha se houver."),
      ant ? h("small", { class: "laudo-obs" }, `Já há ${numBR(ant.valor)} ${ant.unidade || ""} digitado: o do laudo entra em uma nova linha.`) : null))); })) : null,
    usarData ? h("label", { class: "check" }, usarData, h("span", {}, `Usar a data de coleta do laudo: ${dataBR(dataLaudo)}`)) : null,
    guardar ? h("label", { class: "check" }, guardar, h("span", {}, "Guardar o laudo nos documentos do paciente (categoria Exames, visível só para a equipe)")) : null,
    texto,
    h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => m.fechar() }, "Cancelar"), itens.length || usarData ? btOk : null));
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
  return { el: fs("Texto ao paciente", t), coletar: () => ({ texto: t.value }), definir: conteudo => { t.value = conteudo?.texto || ""; }, aplicar: (conteudo) => { t.value = (t.value.trim() ? t.value.trim() + "\n\n" : "") + (conteudo?.texto || ""); } };
}

// ================================================================= ANAMNESE (com modelos editáveis)
const S = (titulo, ...perguntas) => ({ titulo, perguntas: perguntas.map(p => ({ p, r: "" })) });
const ANAMNESE_PADRAO = [
  S("Motivo e objetivos", "Motivo da consulta", "Objetivo principal", "Já fez acompanhamento nutricional? Como foi?"),
  S("Histórico de saúde", "Doenças diagnosticadas", "Cirurgias", "Medicamentos em uso", "Suplementos em uso", "Alergias ou intolerâncias alimentares", "Histórico de saúde da família"),
  S("Hábitos de vida", "Atividade física (tipo, frequência e horário)", "Sono (horas por noite e qualidade)", "Consumo de bebida alcoólica", "Tabagismo", "Ingestão de água por dia"),
  S("Digestão e intestino", "Frequência de evacuação", "Consistência das fezes", "Gases, estufamento ou azia"),
  S("Comportamento alimentar", "Quem prepara as refeições", "Refeições fora de casa", "Alimentos preferidos", "Alimentos que não come", "Beliscos, compulsão ou fome emocional", "Horários em que sente mais fome"),
  S("Saúde da mulher (se aplicável)", "Ciclo menstrual", "Gestações e amamentação", "Uso de contraceptivo ou reposição hormonal")
];
const MODELOS_ANAMNESE = [
  ["Anamnese completa Corpus", ANAMNESE_PADRAO],
  ["Anamnese esportiva", [S("Treino", "Modalidade e objetivo esportivo", "Frequência, duração e horário dos treinos", "Competições previstas", "Como se alimenta antes e depois do treino", "Suplementos em uso"), ...ANAMNESE_PADRAO.slice(1, 3)]],
  ["Anamnese para cirurgia bariátrica", [S("Cirurgia", "Técnica e data (prevista ou realizada)", "Peso antes da cirurgia", "Equipe que acompanha", "Suplementação de vitaminas e minerais", "Tolerância a alimentos após a cirurgia", "Episódios de mal-estar após comer"), ...ANAMNESE_PADRAO.slice(1, 5)]]
].map(([titulo, secoes]) => ({ titulo, conteudo: { secoes }, padrao: true }));
function edAnamnese(c, ctx) {
  const st = { secoes: structuredClone(c?.secoes?.length ? c.secoes : ANAMNESE_PADRAO) };
  const el = h("div", { class: "anam" });
  function pintar() {
    el.replaceChildren(...st.secoes.map((sec, si) => {
      const tit = h("input", { class: "anam-tit", maxlength: 80, valor: sec.titulo, "aria-label": "Título da seção" }); tit.addEventListener("input", () => { sec.titulo = tit.value; });
      return h("section", { class: "card anam-sec" }, h("div", { class: "anam-cab" }, tit,
        h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover seção", onclick: async () => { if (!await confirmar("Remover seção?", `"${sec.titulo}" e as respostas dela saem da anamnese.`, "Remover", true)) return; st.secoes.splice(si, 1); estado.sujo = true; pintar(); } }, ic("x"))),
        ...sec.perguntas.map((q, qi) => {
          const p = h("input", { class: "anam-p", maxlength: 160, valor: q.p, "aria-label": "Pergunta" }); p.addEventListener("input", () => { q.p = p.value; });
          const r = h("textarea", { rows: ctx.tipo === "anamnese" && ctx.pid ? 2 : 1, maxlength: 2000, placeholder: ctx.pid ? "Resposta" : "Resposta (no modelo, deixe em branco)" }); r.value = q.r || ""; r.addEventListener("input", () => { q.r = r.value; });
          return h("div", { class: "anam-q" }, h("div", { class: "anam-pl" }, p, h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover pergunta", onclick: () => { sec.perguntas.splice(qi, 1); estado.sujo = true; pintar(); } }, ic("x"))), r);
        }),
        h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { sec.perguntas.push({ p: "Nova pergunta", r: "" }); estado.sujo = true; pintar(); el.querySelectorAll(".anam-sec")[si]?.querySelectorAll(".anam-p")[sec.perguntas.length - 1]?.select(); } }, ic("mais"), "Pergunta"));
    }), h("button", { type: "button", class: "bt bt-sec", onclick: () => { st.secoes.push({ titulo: "Nova seção", perguntas: [{ p: "Nova pergunta", r: "" }] }); estado.sujo = true; pintar(); } }, ic("mais"), "Adicionar seção"));
  }
  pintar();
  return { el: h("div", {}, h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Edite perguntas e seções à vontade. Salve como modelo para reaproveitar o seu roteiro com outros pacientes.")), el),
    coletar: () => structuredClone(st), aplicar: conteudo => { const novo = structuredClone(conteudo?.secoes || []); const atual = new Map(st.secoes.flatMap(s => s.perguntas.map(q => [q.p, q.r])));
      st.secoes = novo.map(s => ({ ...s, perguntas: (s.perguntas || []).map(q => ({ p: q.p, r: q.r || atual.get(q.p) || "" })) })); pintar(); } };
}

// ================================================================= QUESTIONÁRIOS (o paciente responde na área dele)
function edQuestionario(c, ctx) {
  const st = c ? structuredClone(c) : { qid: "sintomas" };
  const respondido = Boolean(st.respondidoEm);
  const sel = h("select", { disabled: respondido, onchange: e => { st.qid = e.target.value; ctx.sugerirTitulo?.(QUESTIONARIOS[st.qid].nome); pintar(); } }, Object.entries(QUESTIONARIOS).map(([k, Q]) => h("option", { value: k, selected: st.qid === k }, Q.nome)));
  const info = h("div");
  function pintar() {
    const Q = QUESTIONARIOS[st.qid]; const n = Q.grupos.reduce((t, g) => t + g.itens.length, 0) + (Q.texto || []).length;
    info.replaceChildren(respondido ? verItem("questionario", st) : h("div", { class: "card" }, h("b", {}, Q.nome), h("p", { class: "rot" }, Q.desc), h("p", {}, `${n} pergunta${n === 1 ? "" : "s"}${Q.pontuar ? " · gera pontuação por área" : ""}.`),
      h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Deixe \"Liberar ao paciente\" marcado e salve. O paciente recebe um aviso e responde em \"Meu plano\". As respostas aparecem aqui e nos pontos de atenção da ficha."))));
  }
  pintar();
  return { el: h("div", {}, fs("Questionário", campo("Qual questionário", sel, respondido ? "Já respondido: não pode ser trocado." : "")), info), coletar: () => structuredClone(st), titulo: QUESTIONARIOS[st.qid]?.nome };
}

// ================================================================= GESTANTE
function edGestante(c, ctx) {
  c = c || {};
  const form = h("form", { class: "ed-form", autocomplete: "off", onsubmit: e => e.preventDefault() });
  const dum = h("input", { type: "date", name: "dum", valor: c.dum || "", max: hoje() });
  form.append(fs("Gestação", h("div", { class: "g3" }, campo("Data da última menstruação", dum, "Calcula a idade gestacional."), campo("Ou semanas de gestação", numIn("semana", c.semana)), campo("Altura (cm)", numIn("altura", c.altura ?? ctx.corpo.altura)))),
    fs("Peso", h("div", { class: "g3" }, campo("Peso antes da gestação (kg)", numIn("pesoPre", c.pesoPre)), campo("Peso atual (kg)", numIn("pesoAtual", c.pesoAtual ?? ctx.corpo.peso)))),
    fs("Observações", h("textarea", { name: "obs", rows: 3, maxlength: 3000, placeholder: "Sintomas, exames do pré-natal, suplementação indicada pelo obstetra." }, c.obs || "")));
  const res = painelRes("Resultados");
  function calcular() {
    let semana = ler(form, "semana");
    if (dum.value) semana = Math.floor((new Date(hoje() + "T12:00:00") - new Date(dum.value + "T12:00:00")) / (7 * 864e5));
    const v = { dum: dum.value, semana: semana != null && semana >= 0 && semana <= 42 ? semana : null, altura: ler(form, "altura"), pesoPre: ler(form, "pesoPre"), pesoAtual: ler(form, "pesoAtual"), obs: form.elements.obs.value };
    const r = C.gestacao(v);
    return { ...v, resultados: r ? Object.fromEntries(Object.entries(r).map(([k, x]) => [k, typeof x === "number" ? C.arred(x, 2) : Array.isArray(x) ? x.map(y => C.arred(y, 1)) : x])) : {} };
  }
  function pintar() {
    const d = calcular(), r = d.resultados;
    res.corpo.replaceChildren(d.semana != null ? linhaRes("Idade gestacional", `${d.semana} semanas`, d.semana <= 13 ? "1º trimestre" : d.semana <= 27 ? "2º trimestre" : "3º trimestre") : null,
      r.imcPre ? [linhaRes("IMC pré-gestacional", f1(r.imcPre), r.classe), linhaRes("Ganho total recomendado", `${numBR(r.totalMin)} a ${numBR(r.totalMax)} kg`, "IOM, 2009"),
        linhaRes("Ganho semanal no 2º e 3º trimestres", `${numBR(r.semanalMin)} a ${numBR(r.semanalMax)} kg`, "")] : h("p", { class: "rot" }, "Informe altura e peso antes da gestação."),
      r.esperado ? linhaRes("Ganho esperado até esta semana", `${f1(r.esperado[0])} a ${f1(r.esperado[1])} kg`, "") : null,
      r.ganho != null ? linhaRes("Ganho até agora", `${r.ganho > 0 ? "+" : ""}${f1(r.ganho)} kg`, r.situacao, /Dentro/.test(r.situacao) ? "ok" : "at") : null);
  }
  form.addEventListener("input", pintar); form.addEventListener("change", pintar); pintar();
  return { el: h("div", { class: "ed-duo" }, form, res.el), coletar: calcular };
}

// ================================================================= CRIANÇA E ADOLESCENTE
function edInfantil(c, ctx) {
  c = c || {};
  const form = h("form", { class: "ed-form", autocomplete: "off", onsubmit: e => e.preventDefault() });
  const nasc = h("input", { type: "date", name: "nasc", valor: c.nascimento || ctx.perfil?.nascimento || "", max: hoje() });
  const z = (k, rot) => campo(rot, numIn(k, c[k], "Ex.: -0,8"));
  form.append(fs("Idade", h("div", { class: "g3" }, campo("Data de nascimento", nasc), campo("Sexo", sexoSel(c.sexo || ctx.corpo.sexo)))),
    fs("Medidas", h("div", { class: "g3" }, campo("Peso (kg)", numIn("peso", c.peso)), campo("Estatura (cm)", numIn("estatura", c.estatura)), campo("Perímetro cefálico (cm)", numIn("pc", c.pc), "Até 2 anos."))),
    fs("Escore-z nas curvas da OMS", h("p", { class: "rot" }, "Informe o escore-z de cada índice conforme as curvas de crescimento da OMS (0 a 5 anos e 5 a 19 anos) para a idade e o sexo."),
      h("div", { class: "g3" }, z("zPeso", "Peso para idade"), z("zEstatura", "Estatura para idade"), z("zImc", "IMC para idade"))),
    fs("Observações", h("textarea", { name: "obs", rows: 3, maxlength: 3000, placeholder: "Alimentação complementar, aleitamento, apetite, rotina escolar." }, c.obs || "")));
  const res = painelRes("Resultados");
  function calcular() {
    const meses = C.idadeMeses(nasc.value), anos = meses == null ? null : meses / 12;
    const idadeTxt = meses == null ? "" : meses < 24 ? `${meses} ${meses === 1 ? "mês" : "meses"}` : `${Math.floor(meses / 12)} anos${meses % 12 ? ` e ${meses % 12} ${meses % 12 === 1 ? "mês" : "meses"}` : ""}`;
    const peso = ler(form, "peso"), estatura = ler(form, "estatura"), zPeso = ler(form, "zPeso"), zEstatura = ler(form, "zEstatura"), zImc = ler(form, "zImc");
    return { nascimento: nasc.value, sexo: form.elements.sexo.value, idadeMeses: meses, idadeTxt, peso, estatura, pc: ler(form, "pc"), imc: C.arred(C.imc(peso, estatura), 2), zPeso, zEstatura, zImc,
      classePeso: anos != null && anos < 10 ? C.classeZ("peso", zPeso, anos) : "", classeEstatura: C.classeZ("estatura", zEstatura, anos), classeImc: C.classeZ("imc", zImc, anos), obs: form.elements.obs.value };
  }
  function pintar() {
    const d = calcular();
    res.corpo.replaceChildren(d.idadeTxt ? linhaRes("Idade", d.idadeTxt, "") : h("p", { class: "rot" }, "Informe a data de nascimento."),
      d.imc ? linhaRes("IMC", f1(d.imc), d.classeImc || "Informe o escore-z do IMC", /Eutrofia/.test(d.classeImc) ? "ok" : d.classeImc ? "at" : "") : null,
      d.classePeso ? linhaRes("Peso para idade", `z ${numBR(d.zPeso)}`, d.classePeso, d.classePeso === "Peso adequado" ? "ok" : "at") : null,
      d.classeEstatura ? linhaRes("Estatura para idade", `z ${numBR(d.zEstatura)}`, d.classeEstatura, d.classeEstatura === "Estatura adequada" ? "ok" : "at") : null,
      h("p", { class: "rot" }, "Classificação segundo os pontos de corte do Ministério da Saúde para o escore-z. Peso para idade só até 10 anos."));
  }
  form.addEventListener("input", pintar); form.addEventListener("change", pintar); pintar();
  return { el: h("div", { class: "ed-duo" }, form, res.el), coletar: calcular };
}

// ================================================================= PONTOS DE ATENÇÃO (apoio à conduta, não é diagnóstico)
function pontosAtencao(d) {
  const P = [], it = d.itens;
  const av = ultima(it, "avaliacao")?.conteudo?.resultados;
  if (av?.classeImc && !/Eutrofia/.test(av.classeImc)) P.push(["at", `IMC ${f1(av.imc)}: ${av.classeImc.toLowerCase()}.`, "avaliacao"]);
  if (av?.riscoRce && av.riscoRce !== "Adequado") P.push(["at", `Relação cintura/altura ${numBR(C.arred(av.rce, 2))}: ${av.riscoRce.toLowerCase()}.`, "avaliacao"]);
  if (av?.riscoConicidade && av.riscoConicidade !== "Adequado") P.push(["at", `Índice de conicidade ${numBR(C.arred(av.conicidade, 2))} acima do ponto de corte.`, "avaliacao"]);
  const ex = ultima(it, "exames");
  for (const x of ex?.conteudo?.itens || []) { const s = foraFaixa(x); if (s === "alto" || s === "baixo") P.push(["at", `${x.exame} ${s === "alto" ? "acima" : "abaixo"} da referência (${numBR(x.valor)} ${x.unidade || ""}) em ${dataBR(ex.conteudo.coleta || ex.data)}.`, "exames"]); }
  for (const q of it.filter(i => i.tipo === "questionario" && i.conteudo?.respondidoEm)) {
    const Q = QUESTIONARIOS[q.conteudo.qid]; if (!Q?.pontuar || Q.semGrupos) continue;
    const pt = pontuacao(q.conteudo.qid, q.conteudo.respostas || {}); const top = [...pt.porGrupo].sort((a, b) => b[1] - a[1])[0];
    if (Q.mg) { if (pt.total > 400) P.push(["at", `${Q.nome}: cerca de ${Math.round(pt.total)} mg de cafeína por dia.`, "questionario"]); continue; }
    if (pt.total >= (Q.faixas?.[1]?.[0] ?? 20)) P.push(["at", `${Q.nome}: ${pt.total} pontos${top?.[1] ? `, maior em ${top[0].toLowerCase()}` : ""}.`, "questionario"]);
  }
  const gest = ultima(it, "gestante")?.conteudo?.resultados;
  if (gest?.situacao && !/Dentro/.test(gest.situacao)) P.push(["at", `Gestação: ganho de peso ${gest.situacao.toLowerCase()}.`, "gestante"]);
  for (const m of ultima(it, "metas")?.conteudo?.itens || []) if (m.status === "ajustar" && m.texto) P.push(["info", `Meta para ajustar: ${m.texto}.`, "metas"]);
  const plano = it.filter(i => i.tipo === "plano" && i.liberado).sort((a, b) => b.data.localeCompare(a.data))[0];
  if (plano && plano.data < somaDias(hoje(), -60)) P.push(["info", `Plano alimentar liberado há mais de 60 dias (${dataBR(plano.data)}). Vale revisar.`, "plano"]);
  if (plano && !d.diario.some(x => x.data >= somaDias(hoje(), -7))) P.push(["info", "Sem registros no diário alimentar nos últimos 7 dias.", "diario"]);
  const pend = it.filter(i => i.tipo === "questionario" && i.liberado && !i.conteudo?.respondidoEm).length;
  if (pend) P.push(["info", `${pend} questionário${pend === 1 ? "" : "s"} aguardando resposta do paciente.`, "questionario"]);
  if (!P.length) return null;
  return h("section", { class: "card pontos mb" }, h("div", { class: "card-t" }, ic("alerta"), h("h3", {}, "Pontos de atenção")),
    h("ul", { class: "pontos-l" }, P.map(([cls, t]) => h("li", { class: cls }, ic(cls === "at" ? "alerta" : "info"), h("span", {}, t)))),
    h("p", { class: "rot" }, "Sugestões automáticas a partir dos registros desta ficha, para apoiar a sua análise. Não são diagnóstico: a conduta é sempre do profissional."));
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
  el.replaceChildren(cabecalho("Biblioteca", "Seus modelos reutilizáveis. Monte uma vez e aplique em qualquer paciente.", h("a", { class: "bt bt-lin", href: "#alimentos" }, ic("lupa"), "Tabelas de alimentos")),
    h("div", { class: "grade" }, secao("modelo_plano", "Modelos de plano alimentar", "Cardápios-base para adaptar a cada paciente."),
      secao("modelo_prescricao", "Modelos de prescrição", "Protocolos de suplementação que você costuma usar."),
      secao("modelo_orientacao", "Materiais educativos", "Textos de orientação para liberar ao paciente.", padrao),
      secao("modelo_anamnese", "Modelos de anamnese", "Seu roteiro de perguntas. Há também modelos prontos da Corpus no botão \"Usar modelo\" da anamnese.")));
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
