// ============================================================================
// CORPUS CONNECT · Painel clínico do profissional
//  - Alertas de exames: biomarcadores fora da faixa ou da meta, com o valor anterior e o sentido da mudança
//  - Adesão dos últimos 7 dias: quem registra, quem segue o plano e quem sumiu
//  - Indicadores anônimos: medianas do grupo de pacientes, com grupos pequenos escondidos, e a posição de
//    UM paciente do próprio profissional em relação ao grupo
// Só entram pacientes com vínculo ativo e registros do próprio profissional. A administração não acessa.
// ============================================================================
import { chaveExame, hojeBR, idadeEm, juntarExames, lerJSON, numero } from "./clinico-dados.js";

const MIN_GRUPO = 5; // abaixo disso um número poderia identificar alguém
const ABERTAS = "('agendada','aguardando_confirmacao','confirmada','reagendamento_solicitado')";
const arred = (v, c = 1) => v == null ? null : Math.round(v * 10 ** c) / 10 ** c;
const dias = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

const pacientesDo = (db, profId) => db.q(`SELECT r.patient_id id, p.full_name nome, p.birth_date nasc, p.sex sexo, p.phone tel FROM patient_professional_relationships r
  JOIN patient_profiles p ON p.user_id=r.patient_id WHERE r.professional_id=? AND r.status='ativo' ORDER BY p.full_name`, profId);
function agrupar(linhas, k) { const m = new Map(); for (const l of linhas) { if (!m.has(l[k])) m.set(l[k], []); m.get(l[k]).push(l); } return m; }
function itensDo(db, profId, tipos) {
  return agrupar(db.q(`SELECT id, patient_id, kind, title, data, date, released, updated_at FROM nutrition_items WHERE professional_id=? AND patient_id IS NOT NULL AND removed_at IS NULL
    AND kind IN (${tipos.map(() => "?").join(",")}) ORDER BY date DESC, updated_at DESC`, profId, ...tipos), "patient_id");
}
function examesDe(itens) {
  const metas = lerJSON(itens.filter(i => i.kind === "biomarcadores").sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]?.data, {})?.metas || {};
  return juntarExames(itens.filter(i => i.kind === "exames").map(i => ({ data: i.date, em: i.updated_at, conteudo: lerJSON(i.data, {}) })), metas);
}
// distância até a faixa (ou a meta, quando o problema é a meta): diz se o valor se aproximou ou se afastou
function sentido(e) {
  if (!e.anterior) return "novo";
  const [mi, ma] = e.status === "subotimo" ? [e.metaMin, e.metaMax] : [e.min, e.max];
  const d = v => mi != null && v < mi ? mi - v : ma != null && v > ma ? v - ma : 0;
  const a = d(e.anterior.valor), b = d(e.valor);
  if (Math.abs(e.valor - e.anterior.valor) <= Math.abs(e.anterior.valor) * 0.02) return "estavel";
  return b < a ? "melhora" : b > a ? "piora" : "estavel";
}

function adesaoDe(diario, itens, hoje) {
  const ini = hojeBR(-6), sem = diario.filter(d => d.date >= ini);
  const marcados = sem.filter(d => d.adherence || d.plan_ref);
  const peso = d => d.adherence === "parcial" ? .5 : d.adherence === "fora" ? 0 : 1;
  const metas = itens.filter(i => i.kind === "metas" && i.released)[0], c = lerJSON(metas?.data, {}), nMetas = (c.itens || []).filter(x => x?.texto).length;
  let feitas = 0; for (let i = 0; i < 7; i++) feitas += Object.values(c.checkins?.[hojeBR(-i)] || {}).filter(Boolean).length;
  const plano = itens.filter(i => i.kind === "plano" && i.released)[0], alvoAgua = numero(lerJSON(plano?.data, {})?.metasDia?.agua);
  const agua = {}; for (const d of sem) if (d.water_ml) agua[d.date] = (agua[d.date] || 0) + d.water_ml;
  const vAgua = Object.values(agua), ultimo = diario[0]?.date || null;
  const r = { dias: new Set(sem.map(d => d.date)).size, refeicoes: marcados.length, seguiu: marcados.length ? Math.round(marcados.reduce((t, d) => t + peso(d), 0) / marcados.length * 100) : null,
    metas: nMetas ? Math.min(100, Math.round(feitas / (nMetas * 7) * 100)) : null, aguaMedia: vAgua.length ? Math.round(vAgua.reduce((a, b) => a + b, 0) / vAgua.length) : null, aguaMeta: alvoAgua,
    ultimoRegistro: ultimo, diasSemRegistro: ultimo ? dias(hoje, ultimo) : null, temPlano: Boolean(plano) };
  r.nivel = !r.dias && !feitas ? "sem" : r.dias >= 4 && (r.seguiu == null || r.seguiu >= 70) ? "boa" : "atencao";
  return r;
}

function painel(db, u) {
  const hoje = hojeBR(), pacs = pacientesDo(db, u.id), itens = itensDo(db, u.id, ["exames", "biomarcadores", "plano", "metas"]);
  const alertas = [], adesao = [], semRetorno = [];
  for (const p of pacs) {
    const l = itens.get(p.id) || [];
    const fora = examesDe(l).filter(e => e.status === "alterado" || e.status === "subotimo").map(e => ({ ...e, sentido: sentido(e) }));
    if (fora.length) alertas.push({ id: p.id, nome: p.nome, alterados: fora.filter(e => e.status === "alterado").length, exames: fora.sort((a, b) => (a.status === "alterado" ? 0 : 1) - (b.status === "alterado" ? 0 : 1) || (a.sentido === "piora" ? -1 : 0) - (b.sentido === "piora" ? -1 : 0)) });
    const diario = db.q("SELECT date, meal, water_ml, adherence, plan_ref FROM food_diary WHERE patient_id=? AND date>=? ORDER BY date DESC", p.id, hojeBR(-60));
    const a = adesaoDe(diario, l, hoje);
    if (a.temPlano || a.dias || a.metas != null) adesao.push({ id: p.id, nome: p.nome, telefone: p.tel || "", ...a });
    const ultimo = db.um("SELECT MAX(date) d FROM encounters WHERE patient_id=? AND professional_id=?", p.id, u.id)?.d;
    if (ultimo && dias(hoje, ultimo) > 30 && !db.um(`SELECT 1 FROM appointments WHERE patient_id=? AND professional_id=? AND date>=? AND status IN ${ABERTAS}`, p.id, u.id, hoje))
      semRetorno.push({ id: p.id, nome: p.nome, telefone: p.tel || "", ultimo, dias: dias(hoje, ultimo) });
  }
  const ordem = { sem: 0, atencao: 1, boa: 2 };
  adesao.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || (a.seguiu ?? 101) - (b.seguiu ?? 101) || a.nome.localeCompare(b.nome));
  alertas.sort((a, b) => b.alterados - a.alterados || a.nome.localeCompare(b.nome));
  semRetorno.sort((a, b) => b.dias - a.dias);
  db.audit(u, "painel_clinico_visualizado", { tipo: "painel" });
  return { hoje, pacientes: pacs.length, alertas, adesao, semRetorno: semRetorno.slice(0, 60) };
}

// ---------------------------------------------------------------- indicadores anônimos
export function quartis(vs) {
  const s = [...vs].sort((a, b) => a - b), q = p => { const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
  return s.length ? { p25: q(.25), mediana: q(.5), p75: q(.75) } : null;
}
const METRICAS = [["imc", "IMC", "kg/m²", 1], ["gordura", "Gordura corporal", "%", 1], ["varPeso", "Variação de peso desde a primeira avaliação", "%", 1], ["varGordura", "Variação da gordura corporal", "p.p.", 1],
  ["diasDiario", "Dias com registro no diário (últimos 7)", "dias", 1], ["seguiu", "Refeições dentro do plano (últimos 7 dias)", "%", 0], ["examesFora", "Exames fora da faixa por paciente", "", 1]];
const FAIXAS = { "0-17": [0, 17], "18-39": [18, 39], "40-59": [40, 59], "60+": [60, 200] };

function medidasDe(db, profId, p, itens, hoje) {
  const av = itens.filter(i => i.kind === "avaliacao").map(i => { const c = lerJSON(i.data, {}); return { data: i.date, peso: numero(c.medidas?.peso), altura: numero(c.medidas?.altura), gordura: numero(c.resultados?.gordura) ?? numero(c.medidas?.bio_gordura) }; });
  const enc = db.q("SELECT date data, weight peso, height altura, body_fat gordura FROM measurements WHERE patient_id=? AND professional_id=?", p.id, profId);
  const l = [...av, ...enc].sort((a, b) => a.data.localeCompare(b.data));
  const serie = k => l.filter(x => x[k] != null).map(x => x[k]), pe = serie("peso"), al = serie("altura"), go = serie("gordura"), ult = a => a[a.length - 1];
  const diario = db.q("SELECT date, meal, water_ml, adherence, plan_ref FROM food_diary WHERE patient_id=? AND date>=? ORDER BY date DESC", p.id, hojeBR(-6));
  const ad = adesaoDe(diario, itens, hoje), ex = examesDe(itens).filter(e => e.status);
  return { imc: pe.length && al.length ? ult(pe) / (ult(al) / 100) ** 2 : null, gordura: go.length ? ult(go) : null,
    varPeso: pe.length > 1 ? (ult(pe) / pe[0] - 1) * 100 : null, varGordura: go.length > 1 ? ult(go) - go[0] : null,
    diasDiario: ad.temPlano || ad.dias ? ad.dias : null, seguiu: ad.seguiu, examesFora: ex.length ? ex.filter(e => e.status === "alterado").length : null, exames: ex };
}
function indicadores(db, u, url, falha) {
  const sexo = url.searchParams.get("sexo") || "", faixa = url.searchParams.get("faixa") || "", alvo = url.searchParams.get("paciente") || "";
  if ((sexo && !["F", "M"].includes(sexo)) || (faixa && !FAIXAS[faixa])) falha("dados_invalidos");
  if (alvo && !db.vinculado(u.id, alvo)) db.acessoPaciente(u, alvo);
  const hoje = hojeBR(), itens = itensDo(db, u.id, ["avaliacao", "exames", "biomarcadores", "plano", "metas"]);
  const todos = pacientesDo(db, u.id);
  const grupo = todos.filter(p => { const i = idadeEm(p.nasc, hoje); return (!sexo || p.sexo === sexo) && (!faixa || (i != null && i >= FAIXAS[faixa][0] && i <= FAIXAS[faixa][1])); });
  const m = new Map(grupo.map(p => [p.id, medidasDe(db, u.id, p, itens.get(p.id) || [], hoje)]));
  const pa = alvo ? todos.find(p => p.id === alvo) : null, dele = pa ? m.get(alvo) || medidasDe(db, u.id, pa, itens.get(alvo) || [], hoje) : null;
  const metricas = METRICAS.map(([k, rotulo, un, casas]) => {
    const vs = [...m.values()].map(x => x[k]).filter(v => v != null), q = vs.length >= MIN_GRUPO ? quartis(vs) : null;
    return { id: k, rotulo, un, n: q ? vs.length : null, p25: arred(q?.p25, casas), mediana: arred(q?.mediana, casas), p75: arred(q?.p75, casas), paciente: arred(dele?.[k], casas) };
  });
  const porExame = new Map();
  for (const x of m.values()) for (const e of x.exames) { const k = chaveExame(e.exame), r = porExame.get(k) || { exame: e.exame, avaliados: 0, fora: 0 }; r.avaliados++; if (e.status === "alterado") r.fora++; porExame.set(k, r); }
  // "poucos" esconde quantos são quando 1 a 4 pacientes estão alterados
  const exames = [...porExame.values()].filter(r => r.avaliados >= MIN_GRUPO).map(r => ({ exame: r.exame, avaliados: r.avaliados, fora: r.fora === 0 || r.fora >= MIN_GRUPO ? r.fora : null, pct: r.fora === 0 || r.fora >= MIN_GRUPO ? Math.round(r.fora / r.avaliados * 100) : null }))
    .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0) || a.exame.localeCompare(b.exame)).slice(0, 15);
  db.audit(u, "indicadores_visualizados", { tipo: "painel", paciente: alvo || null });
  return { minimo: MIN_GRUPO, grupo: grupo.length >= MIN_GRUPO ? grupo.length : null, metricas, exames };
}

export function painelNutriApi(db, u, rota, met, url, falha) {
  if (met !== "GET") return undefined;
  if (rota === "/prof/painel-clinico") return painel(db, u);
  if (rota === "/prof/painel-clinico/indicadores") return indicadores(db, u, url, falha);
  return undefined;
}
