// ============================================================================
// CORPUS CONNECT · Leituras clínicas usadas pelo painel do profissional e pela IA
// Sempre a partir dos registros do PRÓPRIO profissional. A classificação é a mesma da aba Exames:
// alterado = fora da faixa do laboratório; otimo/subotimo = dentro ou fora da meta definida pelo
// profissional; faixa = na faixa do laboratório e sem meta definida.
// ============================================================================
export const numero = v => { if (v === "" || v == null) return null; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
export const semAcento = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const chaveExame = nome => semAcento(nome).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "exame";
export const hojeBR = (desloc = 0) => new Date(Date.now() - 3 * 3600e3 + desloc * 864e5).toISOString().slice(0, 10);
export const lerJSON = (t, padrao) => { try { return JSON.parse(t) ?? padrao; } catch { return padrao; } };
export function idadeEm(nasc, hoje = hojeBR()) {
  if (!nasc) return null;
  const a = Number(hoje.slice(0, 4)) - Number(nasc.slice(0, 4)) - (hoje.slice(5) < nasc.slice(5) ? 1 : 0);
  return a >= 0 && a < 130 ? a : null;
}

export function situacao(v, min, max, meta) {
  if (v == null) return null;
  if ((min != null && v < min) || (max != null && v > max)) return "alterado";
  if (meta && (meta.min != null || meta.max != null)) return (meta.min == null || v >= meta.min) && (meta.max == null || v <= meta.max) ? "otimo" : "subotimo";
  return min != null || max != null ? "faixa" : null;
}

// junta os registros de exames (linhas com data e conteudo) em uma linha por biomarcador, do mais novo ao mais antigo
export function juntarExames(registros, metas = {}) {
  const linhas = new Map();
  const ord = registros.map(r => ({ ...r, dia: r.conteudo?.coleta || r.data })).sort((a, b) => String(b.dia).localeCompare(String(a.dia)) || String(b.em || "").localeCompare(String(a.em || "")));
  for (const r of ord) for (const it of r.conteudo?.itens || []) {
    const v = numero(it?.valor); if (!it?.exame || v == null) continue;
    const k = chaveExame(it.exame);
    if (!linhas.has(k)) linhas.set(k, { chave: k, exame: String(it.exame).trim(), unidade: it.unidade || "", valores: [] });
    const L = linhas.get(k);
    if (!L.unidade && it.unidade) L.unidade = it.unidade;
    if (!L.valores.some(x => x.data === r.dia)) L.valores.push({ data: r.dia, valor: v, min: numero(it.min), max: numero(it.max) });
  }
  return [...linhas.values()].map(L => {
    const [atual, anterior] = L.valores, m = metas[L.chave] || {}, meta = { min: numero(m.min), max: numero(m.max) };
    // laudo sem faixa: usa a última faixa informada para o mesmo exame
    const ref = L.valores.find(x => x.min != null || x.max != null) || atual;
    const min = atual.min ?? (atual.max == null ? ref.min : null), max = atual.max ?? (atual.min == null ? ref.max : null);
    const lado = min != null && atual.valor < min ? "abaixo" : max != null && atual.valor > max ? "acima" : "";
    return { chave: L.chave, exame: L.exame, unidade: L.unidade, valor: atual.valor, data: atual.data, min, max, lado, status: situacao(atual.valor, min, max, meta),
      metaMin: meta.min, metaMax: meta.max, anterior: anterior ? { valor: anterior.valor, data: anterior.data } : null };
  });
}
export function examesDoPaciente(db, profId, pac) {
  const linhas = db.q("SELECT kind, data, date, updated_at FROM nutrition_items WHERE professional_id=? AND patient_id=? AND kind IN ('exames','biomarcadores') AND removed_at IS NULL ORDER BY updated_at DESC", profId, pac);
  const metas = lerJSON(linhas.find(l => l.kind === "biomarcadores")?.data, {})?.metas || {};
  return juntarExames(linhas.filter(l => l.kind === "exames").map(l => ({ data: l.date, em: l.updated_at, conteudo: lerJSON(l.data, {}) })), metas);
}
