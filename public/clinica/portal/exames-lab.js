// CORPUS CONNECT · Exames Laboratoriais & Biomarcadores (ficha do paciente, aba "Exames")
// Junta todos os registros de "Resultados de exames" do profissional em uma tabela comparativa por data
// de coleta, com faixa do laboratório, meta clínica (definida e editável pelo profissional), tendência,
// curva de evolução, observações por biomarcador e o resumo em linguagem simples que só chega ao
// paciente quando o profissional liberar.
// Status: Alterado = fora da faixa do laboratório; Ótimo = dentro da meta clínica; Subótimo = dentro da
// faixa do laboratório, fora da meta. Sem meta definida, mostra "Na faixa". É apoio, não diagnóstico.
// O modo de exemplo usa dados fictícios, fica só na tela e nunca é gravado.
import { api, h, ic, dataBR, numBR, hoje, toast, enviando, confirmar, campo, vazio, esqueleto, primeiro } from "/clinica/portal/nucleo.js";
import { EXAMES_COMUNS, lerLaudo } from "/clinica/portal/nutri.js";
import { verResumoExames, ST_PACIENTE } from "/clinica/portal/exames-paciente.js";
import { pedidosDaFicha } from "/clinica/portal/exames-central.js";

const NS = "http://www.w3.org/2000/svg";
const CATS = [["metabolico", "Metabólico"], ["vitaminas", "Vitaminas e Minerais"], ["hormonal", "Hormonal/Tireoide"], ["intestinal", "Intestinal"], ["esportivo", "Esportivo"]];
const NOME_CAT = Object.fromEntries(CATS);
const ST = { otimo: ["Ótimo", "exl-b-ok"], subotimo: ["Subótimo", "exl-b-sub"], alterado: ["Alterado", "exl-b-alt"], faixa: ["Na faixa", "exl-b-faixa"] };
const semAc = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// chave segura para o servidor (letras, números e _; até 40)
export const chaveDe = nome => semAc(nome).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "exame";
const num = v => { if (v === "" || v == null) return null; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
const fmt = v => v == null ? "–" : numBR(Math.round(v * 100) / 100);
const faixaTxt = (mi, ma) => mi != null && ma != null ? `${fmt(mi)}–${fmt(ma)}` : mi != null ? `> ${fmt(mi)}` : ma != null ? `< ${fmt(ma)}` : "–";

// categoria automática pelo nome (o profissional pode trocar)
const PALAVRAS = [
  ["hormonal", ["tsh", "t4", "t3", "tireo", "cortisol", "testosterona", "estradiol", "progesterona", "prolactina", "shbg", "dhea", "lh", "fsh", "tpo"]],
  ["intestinal", ["fezes", "parasitol", "calprotectina", "zonulina", "lactoferrina", "sangue oculto", "elastase"]],
  ["esportivo", ["cpk", "ck", "creatinoquinase", "creatina quinase", "lactato", "ldh", "desidrogenase", "mioglobina", "amonia"]],
  ["metabolico", ["glicemia", "glicose", "glicada", "hba1c", "insulina", "homa", "colesterol", "hdl", "ldl", "vldl", "triglic", "tgo", "tgp", "ast", "alt", "gama", "ggt", "ureia", "creatinina", "acido urico", "pcr", "proteina c", "albumina", "fosfatase"]],
  ["vitaminas", ["vitamina", "vit", "b12", "folico", "folato", "ferritina", "ferro", "transferrina", "zinco", "magnesio", "calcio", "selenio", "potassio", "sodio", "fosforo", "cobre", "hemoglobina", "hemograma", "omega"]]
];
// palavras curtas (até 3 letras) só valem como palavra inteira
export function categoriaAuto(nome) {
  const n = " " + semAc(nome).replace(/[^a-z0-9]+/g, " ") + " ";
  for (const [cat, l] of PALAVRAS) if (l.some(p => p.length <= 3 ? n.includes(` ${p} `) : n.includes(p))) return cat;
  return "";
}

// ---------------------------------------------------------------- dados
// registros = itens "exames" do profissional; cfg = { metas: { chave: { min, max, cat } }, notas: { chave: texto } }
export function montarTabela(registros) {
  const porData = new Map();
  for (const r of registros) {
    const c = r.conteudo || {}, d = c.coleta || r.data;
    if (!porData.has(d)) porData.set(d, { data: d, labs: new Set(), ids: [] });
    const col = porData.get(d); if (c.laboratorio) col.labs.add(c.laboratorio); col.ids.push(r.id);
  }
  const datas = [...porData.keys()].sort();
  const linhas = new Map();
  const ord = [...registros].sort((a, b) => String((a.conteudo || {}).coleta || a.data).localeCompare(String((b.conteudo || {}).coleta || b.data)) || String(a.atualizadoEm || "").localeCompare(String(b.atualizadoEm || "")));
  for (const r of ord) {
    const c = r.conteudo || {}, d = c.coleta || r.data;
    for (const it of c.itens || []) {
      const v = num(it.valor); if (!it.exame || v == null) continue;
      const k = chaveDe(it.exame);
      if (!linhas.has(k)) linhas.set(k, { chave: k, nome: String(it.exame).trim(), unidade: "", valores: {}, refMin: null, refMax: null });
      const L = linhas.get(k);
      const mi = num(it.min), ma = num(it.max);
      L.valores[d] = { valor: v, min: mi, max: ma, reg: r.id };
      if (it.unidade) L.unidade = it.unidade;
      if (mi != null || ma != null) { L.refMin = mi; L.refMax = ma; }
    }
  }
  return { datas, colunas: datas.map(d => porData.get(d)), linhas: [...linhas.values()] };
}
export function statusDe(v, ref, meta) {
  if (v == null) return null;
  if ((ref.min != null && v < ref.min) || (ref.max != null && v > ref.max)) return "alterado";
  if (meta && (meta.min != null || meta.max != null)) return (meta.min == null || v >= meta.min) && (meta.max == null || v <= meta.max) ? "otimo" : "subotimo";
  return ref.min != null || ref.max != null ? "faixa" : null;
}
// distância até a meta (0 dentro dela); sem meta, até a faixa do laboratório
const distancia = (v, meta, L) => {
  const temMeta = meta && (meta.min != null || meta.max != null);
  const mi = temMeta ? meta.min : L.refMin, ma = temMeta ? meta.max : L.refMax;
  if (mi == null && ma == null) return null;
  return mi != null && v < mi ? mi - v : ma != null && v > ma ? v - ma : 0;
};
export function tendencia(L, meta, datas) {
  const vs = datas.map(d => L.valores[d]?.valor).filter(v => v != null);
  if (vs.length < 2) return { seta: "", sentido: "neutro", texto: "Uma coleta só" };
  const a = vs[vs.length - 2], b = vs[vs.length - 1];
  const seta = Math.abs(b - a) <= Math.abs(a) * 0.02 ? "→" : b > a ? "↑" : "↓";
  const temMeta = meta && (meta.min != null || meta.max != null);
  const da = distancia(a, meta, L), db = distancia(b, meta, L);
  if (seta === "→") return { seta, sentido: "neutro", texto: "Estável" };
  if (da == null) return { seta, sentido: "neutro", texto: b > a ? "Subiu" : "Caiu" };
  if (da === 0 && db === 0) return { seta, sentido: "neutro", texto: temMeta ? "Segue dentro da meta" : "Segue dentro da faixa do laboratório" };
  if (db < da) return { seta, sentido: "melhora", texto: temMeta ? "Aproximando da meta" : "Aproximando da faixa do laboratório" };
  return { seta, sentido: "piora", texto: temMeta ? "Afastando da meta" : "Afastando da faixa do laboratório" };
}
const metaDe = (cfg, L) => { const m = cfg.metas?.[L.chave] || {}; return { min: num(m.min), max: num(m.max), cat: m.cat || categoriaAuto(L.nome) }; };
const badge = (s, txt) => s ? h("span", { class: "exl-b " + ST[s][1] }, txt ?? ST[s][0]) : null;

// ---------------------------------------------------------------- demonstração (dados fictícios, nunca gravados)
const DEMO_DATAS = ["2026-05-15", "2026-08-18", "2026-12-02"];
const DEMO = [
  ["Vitamina D (25-OH)", "ng/mL", 20, 100, 40, 60, [21.4, 33.8, 46.5], "vitaminas", "Suplementação ajustada em maio. Exposição solar orientada."],
  ["Ferritina", "ng/mL", 15, 150, 50, 120, [28, 42, 68], "vitaminas", "Aumento de fontes de ferro heme e vitamina C nas refeições principais."],
  ["Insulina Basal", "µUI/mL", 2.6, 24.9, 2.0, 8.0, [14.2, 9.6, 6.4], "metabolico", "Redução de ultraprocessados e treino de força 3x por semana."],
  ["Vitamina B12", "pg/mL", 197, 771, 500, 900, [310, 485, 612], "vitaminas", ""],
  ["TSH", "µUI/mL", 0.27, 4.20, 0.50, 2.50, [2.15, 1.82, 1.65], "hormonal", "Acompanhar junto ao médico assistente."]
];
function dadosDemo() {
  const registros = DEMO_DATAS.map((d, n) => ({ id: "demo-" + n, tipo: "exames", data: d, conteudo: { coleta: d, laboratorio: "Laboratório (exemplo)", itens: DEMO.map(x => ({ exame: x[0], unidade: x[1], min: x[2], max: x[3], valor: x[6][n] })) } }));
  const cfg = { metas: {}, notas: {} };
  for (const x of DEMO) { const k = chaveDe(x[0]); cfg.metas[k] = { min: x[4], max: x[5], cat: x[7] }; if (x[8]) cfg.notas[k] = x[8]; }
  return { registros, cfg, cfgItem: null, resumoItem: null, perfil: { nome: "Paciente Exemplo" }, pode: true };
}

// ---------------------------------------------------------------- tela
// pac = paciente da ficha; demo = true abre o exemplo (nada é salvo)
export async function abaExames(area, pac, { demo = false, prof = null } = {}) {
  area.replaceChildren(esqueleto(3, 70));
  let D;
  if (demo) D = dadosDemo();
  else {
    const d = await api("/prof/nutri/paciente/" + encodeURIComponent(pac.id));
    const recente = t => d.itens.filter(i => i.tipo === t).sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)))[0] || null;
    const cfgItem = recente("biomarcadores");
    D = { registros: d.itens.filter(i => i.tipo === "exames"), cfg: structuredClone(cfgItem?.conteudo || {}), cfgItem, resumoItem: recente("resumo_exames"), perfil: d.perfil || pac, pode: Boolean(d.perfil?.vinculado) };
  }
  D.cfg.metas ||= {}; D.cfg.notas ||= {};
  const S = { filtro: "todos", demo, pac, prof };
  const recarregar = () => abaExames(area, pac, { demo, prof });

  // salva metas e observações (um registro por paciente, nunca liberado ao paciente)
  async function salvarCfg() {
    if (demo) { toast("Exemplo: alteração só nesta tela, nada foi salvo."); return; }
    const dados = { tipo: "biomarcadores", titulo: "Metas e observações de exames", data: hoje(), conteudo: D.cfg };
    if (D.cfgItem) await api(`/prof/nutri/item/${D.cfgItem.id}`, { metodo: "PUT", dados });
    else { const r = await api(`/prof/nutri/paciente/${encodeURIComponent(pac.id)}`, { metodo: "POST", dados }); D.cfgItem = { id: r.id, tipo: "biomarcadores" }; }
    toast("Salvo.");
  }

  const tab = h("div"), resumo = h("div"), chips = h("div", { class: "exl-filtros", role: "group", "aria-label": "Filtrar por categoria" });
  function pintar() {
    const T = montarTabela(D.registros);
    const datas = T.datas.slice(-8);
    const linhas = T.linhas.map(L => ({ L, meta: metaDe(D.cfg, L) }));
    const conta = k => k === "todos" ? linhas.length : linhas.filter(x => x.meta.cat === k).length;
    chips.replaceChildren(...[["todos", "Todos"], ...CATS].map(([k, r]) => h("button", { type: "button", class: "exl-chip", "aria-pressed": String(S.filtro === k), onclick: () => { S.filtro = k; pintar(); } }, r, h("span", {}, String(conta(k))))));
    const vis = linhas.filter(x => S.filtro === "todos" || x.meta.cat === S.filtro);
    if (!T.linhas.length) {
      tab.replaceChildren(vazio("auditoria", "Nenhum resultado de exame lançado", "Lance um resultado ou importe um laudo para montar a tabela comparativa.",
        h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => { location.hash = "#exames-exemplo"; } }, ic("olho"), "Ver exemplo com dados fictícios")));
    } else if (!vis.length) tab.replaceChildren(vazio("lupa", "Nenhum exame nesta categoria", "Escolha outra categoria ou ajuste a categoria de um exame no painel dele."));
    else {
      const col = T.colunas.slice(-8);
      tab.replaceChildren(h("div", { class: "exl-scroll", tabindex: "0", role: "region", "aria-label": "Tabela comparativa de exames" }, h("table", { class: "exl-tab" },
        h("thead", {}, h("tr", {}, h("th", { class: "fx fx1" }, "Exame"), h("th", { class: "fx fx2" }, "Ref. Lab"), h("th", { class: "fx fx3" }, "Meta Clínica (Ótima)"), h("th", { class: "fx fx4" }, "Tendência"),
          col.map(c => h("th", { class: "num" }, dataBR(c.data), c.labs.size ? h("small", {}, [...c.labs].join(", ")) : null)))),
        h("tbody", {}, vis.map(({ L, meta }) => {
          const t = tendencia(L, meta, datas);
          return h("tr", { tabindex: "0", "aria-label": `Ver evolução de ${L.nome}`, onclick: () => detalhe(L), onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); detalhe(L); } } },
            h("td", { class: "fx fx1" }, h("b", {}, L.nome), h("small", {}, [L.unidade, NOME_CAT[meta.cat]].filter(Boolean).join(" · "))),
            h("td", { class: "fx fx2 num" }, faixaTxt(L.refMin, L.refMax)),
            h("td", { class: "fx fx3 num" }, meta.min != null || meta.max != null ? h("span", { class: "exl-meta" }, faixaTxt(meta.min, meta.max)) : h("span", { class: "exl-sem-meta" }, "Definir")),
            h("td", { class: "fx fx4" }, t.seta ? h("span", { class: "exl-tend t-" + t.sentido, title: t.texto }, t.seta, h("span", { class: "sr" }, t.texto)) : h("span", { class: "exl-sem-meta" }, "–")),
            datas.map(d => { const x = L.valores[d]; if (!x) return h("td", { class: "num exl-vazio" }, "–");
              const s = statusDe(x.valor, { min: x.min ?? L.refMin, max: x.max ?? L.refMax }, meta);
              return h("td", { class: "num" }, h("div", { class: "exl-cel" }, h("b", {}, fmt(x.valor)), badge(s))); }));
        })))),
        h("p", { class: "exl-nota" }, "Toque em um exame para ver a curva de evolução, ajustar a meta clínica e escrever observações. Os status comparam o resultado com a faixa do laboratório e com a meta que você definiu: são apoio à conduta, não diagnóstico."));
    }
    pintarResumo(T, linhas, datas);
  }

  // ------------------------------------------------ painel lateral do biomarcador
  function detalhe(L) {
    const T = montarTabela(D.registros), datas = T.datas;
    const meta = metaDe(D.cfg, L);
    const pts = datas.filter(d => L.valores[d]).map(d => ({ data: d, ...L.valores[d] }));
    const ult = pts[pts.length - 1], pri = pts[0];
    const sUlt = statusDe(ult.valor, { min: ult.min ?? L.refMin, max: ult.max ?? L.refMax }, meta);
    const t = tendencia(L, meta, datas);
    const graf = h("div", { class: "exl-graf" });
    const mMin = h("input", { inputmode: "decimal", autocomplete: "off", valor: meta.min == null ? "" : numBR(meta.min), placeholder: "Mín." });
    const mMax = h("input", { inputmode: "decimal", autocomplete: "off", valor: meta.max == null ? "" : numBR(meta.max), placeholder: "Máx." });
    const cat = h("select", {}, h("option", { value: "" }, "Sem categoria"), CATS.map(([k, r]) => h("option", { value: k, selected: meta.cat === k }, r)));
    const nota = h("textarea", { rows: 4, maxlength: 2000, placeholder: "Conduta, contexto da coleta, suplementação em uso, próximos passos…" }); nota.value = D.cfg.notas[L.chave] || "";
    const desenhar = () => graf.replaceChildren(curva(pts, { min: L.refMin, max: L.refMax }, { min: num(mMin.value), max: num(mMax.value) }, L.unidade) || vazio("grafico", "Uma coleta só", "A curva aparece a partir da segunda data."));
    [mMin, mMax].forEach(x => x.addEventListener("input", desenhar)); desenhar();
    const salvar = h("button", { type: "button", class: "bt bt-pri", onclick: async ev => {
      const mi = num(mMin.value), ma = num(mMax.value);
      if ((mMin.value.trim() && mi == null) || (mMax.value.trim() && ma == null)) return toast("Use só números na meta (ex.: 40 ou 2,5).", true);
      if (mi != null && ma != null && mi > ma) return toast("O mínimo da meta é maior que o máximo.", true);
      D.cfg.metas[L.chave] = { min: mi ?? "", max: ma ?? "", cat: cat.value, nome: L.nome };
      if (nota.value.trim()) D.cfg.notas[L.chave] = nota.value.trim(); else delete D.cfg.notas[L.chave];
      try { await enviando(ev.currentTarget, salvarCfg); g.fechar(); pintar(); } catch (e) { toast(e.message, true); }
    } }, ic("ok"), "Salvar meta e observações");
    const g = gaveta(L.nome, [L.unidade, NOME_CAT[meta.cat]].filter(Boolean).join(" · ") || "Biomarcador", h("div", { class: "exl-det" },
      h("div", { class: "exl-kpis" },
        h("div", {}, h("small", {}, "Último resultado"), h("b", {}, `${fmt(ult.valor)} `, h("span", {}, L.unidade)), h("span", {}, dataBR(ult.data), " ", badge(sUlt))),
        pts.length > 1 ? h("div", {}, h("small", {}, "Variação"), h("b", {}, `${ult.valor - pri.valor > 0 ? "+" : ""}${fmt(ult.valor - pri.valor)}`), h("span", {}, `desde ${dataBR(pri.data)}`)) : null,
        h("div", {}, h("small", {}, "Tendência"), h("b", { class: "exl-tend t-" + t.sentido }, t.seta || "–"), h("span", {}, t.texto))),
      graf,
      h("div", { class: "exl-legenda" }, h("span", { class: "lg-lab" }, `Faixa do laboratório ${faixaTxt(L.refMin, L.refMax)}`), h("span", { class: "lg-meta" }, "Meta clínica")),
      h("ul", { class: "exl-hist" }, [...pts].reverse().map(p => h("li", {}, h("span", {}, dataBR(p.data)), h("b", {}, `${fmt(p.valor)} ${L.unidade}`), badge(statusDe(p.valor, { min: p.min ?? L.refMin, max: p.max ?? L.refMax }, meta))))),
      h("fieldset", { class: "exl-fs" }, h("legend", {}, "Meta clínica (sua conduta)"),
        h("div", { class: "g3" }, campo("Mínimo", mMin), campo("Máximo", mMax), campo("Categoria", cat)),
        h("small", { class: "rot" }, "A meta é sua: defina conforme o caso. Deixe em branco para usar só a faixa do laboratório.")),
      campo("Observações clínicas", nota, "Só você vê. Não vão para o paciente."),
      h("div", { class: "exl-acoes" }, D.pode || demo ? salvar : h("span", { class: "rot" }, "Registre um atendimento com este paciente para editar."))));
  }

  // ------------------------------------------------ resumo do paciente (pré-visualização + liberação)
  function pintarResumo(T, linhas, datas) {
    if (!T.linhas.length) { resumo.replaceChildren(); return; }
    const ultData = datas[datas.length - 1];
    const itens = linhas.filter(x => x.L.valores[ultData]).map(({ L, meta }) => {
      const x = L.valores[ultData], s = statusDe(x.valor, { min: x.min ?? L.refMin, max: x.max ?? L.refMax }, meta) || "faixa", t = tendencia(L, meta, datas);
      return { nome: L.nome, valor: x.valor, unidade: L.unidade, status: s, tend: t.sentido === "melhora" ? "melhora" : "", frase: frase(s, t.sentido) };
    });
    const melhoraram = itens.filter(i => i.tend === "melhora").length;
    const salvo = D.resumoItem?.conteudo;
    const introPadrao = melhoraram ? `Olá, ${primeiro(D.perfil?.nome) || "tudo bem"}! Seus exames de ${dataBR(ultData)} mostram avanço em ${melhoraram} marcador${melhoraram === 1 ? "" : "es"}. Cada ajuste que você fez no dia a dia faz parte disso. Vamos seguir juntos!`
      : `Olá, ${primeiro(D.perfil?.nome) || "tudo bem"}! Estes são os seus exames de ${dataBR(ultData)}. Vamos conversar sobre cada ponto e seguir juntos no seu acompanhamento.`;
    const intro = h("textarea", { rows: 3, maxlength: 600, "aria-label": "Mensagem ao paciente" }); intro.value = salvo?.coleta === ultData && salvo?.intro ? salvo.intro : introPadrao;
    const prev = h("div", { class: "exl-cel-prev" });
    const conteudo = () => ({ coleta: ultData, intro: intro.value.trim(), itens, geradoEm: hoje() });
    const desenhar = () => prev.replaceChildren(h("div", { class: "exl-tel" }, h("div", { class: "exl-tel-barra" }, h("span", {}), h("b", {}, "Corpus · Área do paciente")), verResumoExames(conteudo(), { profissional: S.prof?.nome || (demo ? "Profissional (exemplo)" : ""), registro: S.prof?.registro })));
    intro.addEventListener("input", desenhar); desenhar();
    const liberado = Boolean(D.resumoItem?.liberado);
    const desatualizado = salvo && salvo.coleta !== ultData;
    async function gravar(liberar) {
      if (demo) { toast(liberar ? "Exemplo: em um paciente real, o resumo ficaria visível na área dele." : "Exemplo: nada foi salvo."); return; }
      const dados = { tipo: "resumo_exames", titulo: "Resumo dos seus exames", data: ultData > hoje() ? hoje() : ultData, conteudo: conteudo(), liberar };
      if (D.resumoItem) await api(`/prof/nutri/item/${D.resumoItem.id}`, { metodo: "PUT", dados });
      else { const r = await api(`/prof/nutri/paciente/${encodeURIComponent(pac.id)}`, { metodo: "POST", dados }); D.resumoItem = { id: r.id }; }
      // resumo liberado fecha os pedidos que já tinham resultados lançados
      if (liberar) { try { const { pedidos } = await api(`/prof/exames/paciente/${encodeURIComponent(pac.id)}`);
        for (const p of pedidos.filter(p => p.fluxo.status === "resultados")) await api(`/prof/exames/${p.id}/etapa`, { metodo: "POST", dados: { status: "concluido", nota: "resumo liberado ao paciente" } }); } catch {} }
      toast(liberar ? "Resumo liberado. O paciente recebe um aviso na área dele." : liberado ? "Resumo ocultado do paciente." : "Resumo salvo. Só você vê.");
      recarregar();
    }
    const bt = (txt, cls, icn, liberar, confirmarAntes) => h("button", { type: "button", class: "bt " + cls, disabled: !D.pode && !demo, onclick: async ev => {
      const alvoBt = ev.currentTarget;
      if (confirmarAntes && !demo && !await confirmar("Liberar ao paciente?", "O resumo, com os valores e a mensagem desta prévia, fica visível na área do paciente.", "Liberar")) return;
      try { await enviando(alvoBt, () => gravar(liberar)); } catch (e) { toast(e.message, true); } } }, ic(icn), txt);
    resumo.replaceChildren(h("section", { class: "exl-resumo" },
      h("div", { class: "exl-resumo-txt" },
        h("div", { class: "exl-resumo-t" }, h("h3", {}, "Resumo para o paciente"),
          demo ? h("span", { class: "etq etq-roxo" }, "Exemplo") : h("span", { class: "etq " + (liberado ? "etq-verde" : "etq-cinza") }, liberado ? "Visível ao paciente" : "Só você vê")),
        h("p", { class: "rot" }, "Prévia de como o paciente vê os exames mais recentes, em linguagem simples. Nada aparece para ele até você liberar."),
        desatualizado && liberado ? h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, `O paciente ainda vê o resumo de ${dataBR(salvo.coleta)}. Libere de novo para atualizar.`)) : null,
        campo("Mensagem de abertura", intro, "Escreva no seu tom. Evite prometer resultados."),
        h("ul", { class: "exl-leg-pac" }, Object.entries(ST_PACIENTE).map(([k, [r, c]]) => h("li", {}, h("span", { class: "etq " + c }, r), h("small", {}, { otimo: "dentro da meta clínica", subotimo: "na faixa do laboratório, fora da meta", alterado: "fora da faixa do laboratório", faixa: "sem meta definida" }[k])))),
        h("div", { class: "exl-acoes" },
          liberado && !desatualizado ? bt("Ocultar do paciente", "bt-lin", "olhox", false) : bt(liberado ? "Atualizar e liberar" : "Liberar ao paciente", "bt-pri", "olho", true, true),
          liberado ? (desatualizado ? null : bt("Salvar mensagem", "bt-ghost", "ok", true)) : bt("Salvar sem liberar", "bt-ghost", "ok", false))),
      prev));
  }

  // ------------------------------------------------ lançamento manual / importar laudo
  function lancar({ importar = false } = {}) {
    const st = { coleta: hoje(), laboratorio: "", itens: [] };
    const conhecidos = new Map(EXAMES_COMUNS.map(p => [chaveDe(p[0]), { nome: p[0], unidade: p[1], min: p[2], max: p[3] }]));
    for (const L of montarTabela(D.registros).linhas) conhecidos.set(L.chave, { nome: L.nome, unidade: L.unidade, min: L.refMin ?? "", max: L.refMax ?? "" });
    const lista = h("datalist", { id: "exl-nomes" }, [...conhecidos.values()].map(x => h("option", { value: x.nome })));
    const coleta = h("input", { type: "date", valor: st.coleta, max: hoje() });
    const lab = h("input", { maxlength: 100, placeholder: "Opcional" });
    const corpo = h("div", { class: "exl-linhas" }), aviso = h("div");
    const nova = (x = {}) => { st.itens.push({ exame: x.exame || "", valor: x.valor ?? "", unidade: x.unidade || "", min: x.min ?? "", max: x.max ?? "", laudo: Boolean(x.laudo) }); };
    function linhas() {
      corpo.replaceChildren(...st.itens.map((it, i) => {
        const inp = (k, ph, extra = {}) => { const x = h("input", { valor: it[k] === "" || it[k] == null ? "" : String(it[k]).replace(".", ","), placeholder: ph, "aria-label": ph, autocomplete: "off", ...extra });
          x.addEventListener("input", () => { it[k] = x.value; if (k === "exame") { const c = conhecidos.get(chaveDe(x.value)); if (c) { for (const kk of ["unidade", "min", "max"]) if (it[kk] === "" || it[kk] == null) it[kk] = c[kk] === "" ? "" : String(c[kk]); linhas(); corpo.querySelectorAll(".exl-l")[i]?.querySelector("input[aria-label='Valor']")?.focus(); } } }); return x; };
        return h("div", { class: "exl-l" + (it.laudo ? " do-laudo" : "") },
          h("div", { class: "exl-l-nome" }, inp("exame", "Exame", { list: "exl-nomes", maxlength: 80 }), it.laudo ? h("small", {}, "Do laudo · confira") : null),
          inp("valor", "Valor", { inputmode: "decimal" }), inp("unidade", "Unidade", { maxlength: 20 }), inp("min", "Ref. mín.", { inputmode: "decimal" }), inp("max", "Ref. máx.", { inputmode: "decimal" }),
          h("button", { type: "button", class: "bt bt-ghost bt-xs", "aria-label": "Remover linha", onclick: () => { st.itens.splice(i, 1); linhas(); } }, ic("x")));
      }));
    }
    nova(); linhas();
    const arq = h("input", { type: "file", accept: "application/pdf,image/*", hidden: true, "aria-label": "Arquivo do laudo", onchange: () => { const f = arq.files[0]; arq.value = ""; if (f) importarLaudo(f); } });
    function importarLaudo(f) {
      lerLaudo(f, { st: { itens: st.itens.filter(x => String(x.valor).trim()), coleta: coleta.value }, pid: demo ? null : pac.id, aplicar: ({ escolhidos, dataColeta }) => {
        st.itens = st.itens.filter(x => x.exame || String(x.valor).trim());
        for (const r of escolhidos) nova({ ...r, laudo: true });
        if (dataColeta) coleta.value = dataColeta;
        linhas();
        aviso.replaceChildren(h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, `${escolhidos.length} resultado(s) lidos do laudo. Confira valor, unidade e referência antes de salvar.`)));
      } });
    }
    const salvar = h("button", { type: "button", class: "bt bt-pri", onclick: async ev => {
      const itens = st.itens.filter(x => x.exame.trim() && num(x.valor) != null).map(x => ({ exame: x.exame.trim(), valor: String(num(x.valor)), unidade: x.unidade.trim(), min: num(x.min) == null ? "" : String(num(x.min)), max: num(x.max) == null ? "" : String(num(x.max)) }));
      const ruins = st.itens.filter(x => x.exame.trim() && String(x.valor).trim() && num(x.valor) == null);
      if (ruins.length) return toast(`Confira o valor de ${ruins[0].exame}: use só números.`, true);
      if (!coleta.value || coleta.value > hoje()) return toast("Informe a data da coleta (até hoje).", true);
      if (!itens.length) return toast("Preencha ao menos um exame com valor.", true);
      if (demo) { D.registros.push({ id: "demo-" + Date.now(), tipo: "exames", data: coleta.value, conteudo: { coleta: coleta.value, laboratorio: lab.value, itens } }); g.fechar(); pintar(); toast("Exemplo: resultado adicionado só nesta tela, nada foi salvo."); return; }
      try {
        await enviando(ev.currentTarget, () => api(`/prof/nutri/paciente/${encodeURIComponent(pac.id)}`, { metodo: "POST", dados: { tipo: "exames", titulo: "Resultados de exames", data: coleta.value, conteudo: { coleta: coleta.value, laboratorio: lab.value.trim(), itens, obs: "" }, liberar: false } }));
        g.fechar(); toast("Resultados salvos na ficha."); recarregar();
      } catch (e) { toast(e.message, true); }
    } }, ic("ok"), "Salvar resultados");
    const g = gaveta(importar ? "Importar laudo" : "Lançar resultado", demo ? "Exemplo: nada é salvo." : "Os resultados entram na ficha e na tabela comparativa. Ficam só com você.", h("div", { class: "exl-lanc" },
      lista,
      h("div", { class: "g2" }, campo("Data da coleta", coleta), campo("Laboratório", lab)),
      h("div", { class: "exl-lanc-bts" }, h("button", { type: "button", class: "bt bt-sec bt-sm", onclick: () => arq.click() }, ic("subir"), "Importar laudo (PDF ou foto)"), arq,
        h("button", { type: "button", class: "bt bt-lin bt-sm", onclick: () => { nova(); linhas(); corpo.lastChild?.querySelector("input")?.focus(); } }, ic("mais"), "Outro exame")),
      aviso,
      h("div", { class: "exl-l exl-l-cab", "aria-hidden": "true" }, ["Exame", "Valor", "Unidade", "Ref. mín.", "Ref. máx.", ""].map(x => h("span", {}, x))),
      corpo,
      h("p", { class: "rot" }, "Use a referência do laudo do laboratório. A leitura do laudo acontece neste aparelho e sempre precisa de conferência."),
      h("div", { class: "exl-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => g.fechar() }, "Cancelar"), salvar)), { largo: true });
    if (importar) arq.click();
  }

  // ------------------------------------------------ montagem
  const novoPedido = () => { if (demo) return toast("Exemplo: em um paciente real, abre o pedido de exames pronto para imprimir ou salvar em PDF."); location.hash = `#pacientes/${pac.id}/ferramenta/pedido_exames/novo`; };
  const podeEditar = D.pode || demo;
  // pedidos de exames do paciente com o andamento (coleta, laudo enviado, análise)
  const faixaPed = h("div");
  if (!demo) pedidosDaFicha(pac).then(el => { if (el) faixaPed.replaceWith(el); }).catch(() => {});
  area.replaceChildren(h("div", { class: "exl" },
    demo ? h("div", { class: "exl-demo" }, ic("info"), h("div", {}, h("b", {}, "Exemplo com dados fictícios."), " Esta tela serve para conhecer o módulo. Nada aqui pertence a um paciente e nada é gravado.")) : null,
    h("div", { class: "exl-cab" },
      h("div", {}, h("h2", {}, "Exames Laboratoriais & Biomarcadores"), h("p", {}, demo ? "Paciente Exemplo · 3 coletas" : `${D.registros.length} registro${D.registros.length === 1 ? "" : "s"} de exames · visível só para você`)),
      h("div", { class: "exl-cab-bts" },
        h("button", { type: "button", class: "bt bt-lin bt-sm", disabled: !podeEditar, onclick: novoPedido }, ic("doc"), "Novo Pedido de Exame (PDF)"),
        h("button", { type: "button", class: "bt bt-sec bt-sm", disabled: !podeEditar, onclick: () => lancar() }, ic("mais"), "Lançar Resultado Manual"),
        h("button", { type: "button", class: "bt bt-pri bt-sm", disabled: !podeEditar, onclick: () => lancar({ importar: true }) }, ic("subir"), "Importar Laudo (PDF / OCR)"))),
    !podeEditar ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Registre um atendimento com este paciente para lançar exames.")) : null,
    faixaPed,
    chips,
    h("div", { class: "exl-leg" }, badge("otimo"), h("small", {}, "dentro da meta clínica"), badge("subotimo"), h("small", {}, "na faixa do laboratório, fora da meta"), badge("alterado"), h("small", {}, "fora da faixa do laboratório")),
    tab, resumo));
  if (sessionStorage.getItem("corpus_ir_resumo")) { sessionStorage.removeItem("corpus_ir_resumo"); setTimeout(() => area.querySelector(".exl-resumo")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); }
  pintar();
}

const frase = (s, sentido) => ({
  otimo: "Está dentro da meta que combinamos. Ótimo trabalho!",
  subotimo: sentido === "melhora" ? "Está melhorando e já dentro da faixa do laboratório. Seguimos ajustando para chegar à meta." : "Está dentro da faixa do laboratório. Vamos ajustar alguns detalhes para chegar à meta.",
  alterado: "Merece atenção. Vamos conversar sobre isso com calma na sua consulta.",
  faixa: "Está dentro da faixa de referência do laboratório."
})[s] || "";

// ---------------------------------------------------------------- curva (SVG) com faixa do laboratório e meta clínica
function curva(pts, ref, meta, un) {
  if (pts.length < 2) return null;
  const el = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
  const W = 560, H = 240, PL = 44, PR = 18, PT = 22, PB = 34;
  const vs = pts.map(p => p.valor), lim = [...vs, ref.min, ref.max, meta.min, meta.max].filter(v => v != null);
  let mn = Math.min(...lim), mx = Math.max(...lim); const pad = (mx - mn || Math.abs(mx) || 1) * 0.08; mn -= pad; mx += pad; if (Math.min(...vs) >= 0 && mn < 0) mn = 0;
  const x = i => PL + i * (W - PL - PR) / (pts.length - 1), y = v => PT + (mx - v) / (mx - mn) * (H - PT - PB);
  const faixa = (a, b, cls) => { const y1 = y(b ?? mx), y2 = y(a ?? mn); return el("rect", { x: PL, y: Math.min(y1, y2), width: W - PL - PR, height: Math.abs(y2 - y1), class: cls }); };
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "exl-svg", role: "img", "aria-label": `Evolução: ${pts.map(p => `${dataBR(p.data)} ${numBR(p.valor)} ${un}`).join(", ")}` });
  if (ref.min != null || ref.max != null) svg.append(faixa(ref.min, ref.max, "f-lab"));
  if (meta.min != null || meta.max != null) svg.append(faixa(meta.min, meta.max, "f-meta"));
  for (let i = 0; i <= 4; i++) { const v = mn + (mx - mn) * i / 4; svg.append(el("line", { x1: PL, x2: W - PR, y1: y(v), y2: y(v), class: "grade" }), el("text", { x: PL - 6, y: y(v) + 4, "text-anchor": "end", class: "eixo" }, fmt(v))); }
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.valor)}`).join("");
  svg.append(el("path", { d, class: "linha" }));
  pts.forEach((p, i) => {
    const s = statusDe(p.valor, { min: p.min ?? ref.min, max: p.max ?? ref.max }, meta) || "faixa";
    svg.append(el("circle", { cx: x(i), cy: y(p.valor), r: 6, class: "pt-" + s }), el("text", { x: x(i), y: y(p.valor) - 12, "text-anchor": "middle", class: "val" }, fmt(p.valor)),
      el("text", { x: x(i), y: H - 10, "text-anchor": i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle", class: "eixo" }, dataBR(p.data)));
  });
  return svg;
}

// ---------------------------------------------------------------- gaveta lateral (no celular, sobe de baixo)
function gaveta(titulo, sub, corpo, { largo = false } = {}) {
  const anterior = document.activeElement;
  const fechar = () => { g.classList.add("saindo"); setTimeout(() => g.remove(), 180); document.removeEventListener("keydown", tecla); document.body.classList.remove("exl-travado"); anterior?.focus?.(); };
  const tecla = e => { if (e.key === "Escape") fechar(); };
  const g = h("div", { class: "exl-gaveta", role: "dialog", "aria-modal": "true", "aria-label": titulo, onmousedown: e => { if (e.target === g) fechar(); } },
    h("div", { class: "exl-gaveta-c" + (largo ? " largo" : "") },
      h("div", { class: "exl-gaveta-t" }, h("div", {}, h("h3", {}, titulo), sub ? h("p", {}, sub) : null), h("button", { type: "button", class: "bt bt-ghost bt-icone", "aria-label": "Fechar", onclick: () => fechar() }, ic("x"))),
      h("div", { class: "exl-gaveta-corpo" }, corpo)));
  document.addEventListener("keydown", tecla);
  document.body.append(g); document.body.classList.add("exl-travado");
  setTimeout(() => g.querySelector(".exl-gaveta-t button")?.focus(), 40);
  return { fechar, el: g };
}
