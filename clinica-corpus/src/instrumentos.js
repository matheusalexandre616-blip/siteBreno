// ============================================================================
// CORPUS INTELLIGENCE · Instrumentos de acompanhamento por profissional
// Rotas /clinica/api/portal/prof/instrumentos/*. Só profissionais.
// Isolamento: cada registro pertence a quem o criou. Ninguém lê o registro de outro profissional.
// Psicanálise: registros confidenciais, só da analista que registrou. Para a nutrição vai apenas a
// Nota de Alinhamento Interdisciplinar, e só enquanto estiver marcada como autorizada pelo paciente.
// Tudo é registrado na auditoria (criação, alteração, remoção, leitura).
// ============================================================================

import { INSTRUMENTOS, instrumentosDe } from "../../public/clinica/portal/instrumentos.js";

const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const dataOk = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + "T12:00:00Z"));
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const agora = () => new Date().toISOString();
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const uid = () => crypto.randomUUID();

export function validarInstrumento(tipo, dados, falha) {
  const def = INSTRUMENTOS[tipo]; if (!def) falha("dados_invalidos", 400, "Instrumento desconhecido.");
  const out = {};
  for (const s of def.secoes) for (const c of s.campos) {
    const v = dados?.[c.id];
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
    if (c.tipo === "numero" || c.tipo === "escala") {
      const n = Number(String(v).replace(",", "."));
      if (!Number.isFinite(n) || n < c.min || n > c.max) falha("dados_invalidos", 400, `Valor fora da faixa em "${c.rotulo}" (${c.min} a ${c.max}).`);
      out[c.id] = Math.round(n * 100) / 100;
    } else if (c.tipo === "data") { if (!dataOk(String(v))) falha("dados_invalidos", 400, `Data inválida em "${c.rotulo}".`); out[c.id] = String(v); }
    else if (c.tipo === "opcao") { if (!c.opcoes.some(([k]) => k === v)) falha("dados_invalidos", 400, `Opção inválida em "${c.rotulo}".`); out[c.id] = v; }
    else if (c.tipo === "multi") {
      if (!Array.isArray(v) || v.some(x => !c.opcoes.some(([k]) => k === x))) falha("dados_invalidos", 400, `Opção inválida em "${c.rotulo}".`);
      out[c.id] = [...new Set(v)];
    } else out[c.id] = txt(v, c.tipo === "area" ? 8000 : 300);
  }
  return out;
}

const regPub = r => ({ id: r.id, tipo: r.kind, data: r.date, dados: JSON.parse(r.data), confidencial: Boolean(r.confidential), criadoEm: r.created_at, atualizadoEm: r.updated_at });
const notaPub = (db, n, minha) => ({ id: n.id, texto: n.text, autorizado: Boolean(n.authorized), autorizadoEm: n.authorized_at, em: n.created_at, atualizadoEm: n.updated_at,
  autor: db.prof(n.author_id)?.nome || "", minha });

// resumo de frequência das sessões de psicanálise (só para a própria analista)
function resumoSessoes(regs) {
  const s = regs.filter(r => r.tipo === "psi_sessao").sort((a, b) => a.data.localeCompare(b.data));
  if (!s.length) return null;
  const vieram = s.filter(r => (r.dados.presenca || "compareceu") === "compareceu");
  const datas = vieram.map(r => Date.parse(r.data + "T12:00:00Z"));
  const intervalos = datas.slice(1).map((d, i) => (d - datas[i]) / 864e5);
  return { registros: s.length, sessoes: vieram.length, faltas: s.filter(r => /^faltou/.test(r.dados.presenca || "")).length,
    presenca: Math.round(vieram.length / s.length * 100), primeira: s[0].data, ultima: s[s.length - 1].data,
    intervaloMedio: intervalos.length ? Math.round(intervalos.reduce((a, b) => a + b, 0) / intervalos.length) : null };
}

export async function instrumentosApi(db, u, rota, met, b, falha) {
  const eu = db.prof(u.id);
  const psi = eu.disciplina === "psicanalise";
  const permitidos = (() => { const x = instrumentosDe(eu); return [...x.meus, ...x.outros]; })();
  const meuReg = id => {
    const r = isId(id) ? db.um("SELECT * FROM clinical_instruments WHERE id=? AND removed_at IS NULL", id) : null;
    if (!r || r.professional_id !== u.id) { db.audit(u, "instrumento_acesso_negado", { tipo: "clinical_instrument", id: r ? r.id : null, paciente: r?.patient_id || null, resultado: "negado" }); falha(r ? "proibido" : "nao_encontrado", r ? 403 : 404); }
    return r;
  };
  const minhaNota = id => {
    const n = isId(id) ? db.um("SELECT * FROM interdisciplinary_notes WHERE id=?", id) : null;
    if (!n || n.author_id !== u.id) { db.audit(u, "alinhamento_acesso_negado", { tipo: "interdisciplinary_note", id: n ? n.id : null, paciente: n?.patient_id || null, resultado: "negado" }); falha(n ? "proibido" : "nao_encontrado", n ? 403 : 404); }
    return n;
  };

  // ------------------------------------------------ registro existente
  const mItem = rota.match(/^\/prof\/instrumentos\/item\/([^/]+)(?:\/(remover))?$/);
  if (mItem) {
    const r = meuReg(mItem[1]);
    if (met === "PUT" && !mItem[2]) {
      const data = dataOk(b.data) ? b.data : r.date;
      const dados = validarInstrumento(r.kind, b.dados || {}, falha);
      db.run("UPDATE clinical_instruments SET date=?, data=?, updated_at=? WHERE id=?", data, JSON.stringify(dados), agora(), r.id);
      db.audit(u, "instrumento_atualizado", { tipo: "clinical_instrument", id: r.id, paciente: r.patient_id });
      return { ok: true };
    }
    if (met === "POST" && mItem[2] === "remover") {
      db.run("UPDATE clinical_instruments SET removed_at=? WHERE id=?", agora(), r.id);
      db.audit(u, "instrumento_removido", { tipo: "clinical_instrument", id: r.id, paciente: r.patient_id });
      return { ok: true };
    }
    falha("nao_encontrado", 404);
  }

  // ------------------------------------------------ nota de alinhamento existente (só a autora)
  const mNota = rota.match(/^\/prof\/instrumentos\/alinhamento\/([^/]+)$/);
  if (mNota && met === "PUT") {
    const n = minhaNota(mNota[1]);
    const texto = b.texto == null ? n.text : txt(b.texto, 2000);
    if (texto.length < 5) falha("dados_invalidos", 400, "Escreva a nota de alinhamento.");
    const aut = b.autorizado === true;
    if (aut && b.confirmacao !== true) falha("dados_invalidos", 400, "Confirme que o paciente autorizou o compartilhamento com a nutrição.");
    db.run("UPDATE interdisciplinary_notes SET text=?, authorized=?, authorized_at=?, updated_at=? WHERE id=?", texto, aut ? 1 : 0, aut ? (n.authorized ? n.authorized_at : agora()) : null, agora(), n.id);
    db.audit(u, aut ? (n.authorized ? "alinhamento_atualizado" : "alinhamento_autorizado") : (n.authorized ? "alinhamento_revogado" : "alinhamento_atualizado"), { tipo: "interdisciplinary_note", id: n.id, paciente: n.patient_id });
    return { ok: true };
  }

  // ------------------------------------------------ por paciente
  const mPac = rota.match(/^\/prof\/instrumentos\/([^/]+)(?:\/(alinhamento))?$/);
  if (!mPac) falha("nao_encontrado", 404);
  const pac = mPac[1];
  db.acessoPaciente(u, pac);

  if (met === "GET" && !mPac[2]) {
    const regs = db.q("SELECT * FROM clinical_instruments WHERE patient_id=? AND professional_id=? AND removed_at IS NULL ORDER BY date DESC, created_at DESC", pac, u.id).map(regPub);
    // nutrição: só as notas autorizadas e não revogadas. Psicanálise: as próprias notas.
    const notas = psi
      ? db.q("SELECT * FROM interdisciplinary_notes WHERE patient_id=? AND author_id=? ORDER BY created_at DESC", pac, u.id).map(n => notaPub(db, n, true))
      : db.q("SELECT * FROM interdisciplinary_notes WHERE patient_id=? AND authorized=1 ORDER BY created_at DESC", pac).map(n => notaPub(db, n, false));
    db.audit(u, "instrumentos_visualizados", { tipo: "patient", id: pac, paciente: pac });
    if (!psi && notas.length) db.audit(u, "alinhamento_visualizado", { tipo: "interdisciplinary_note", id: notas[0].id, paciente: pac });
    return { disciplina: psi ? "psicanalise" : "nutricao", instrumentos: instrumentosDe(eu), registros: regs, alinhamentos: notas, sessoes: psi ? resumoSessoes(regs) : null };
  }
  if (met === "POST" && !mPac[2]) {
    const tipo = String(b.tipo || "");
    if (!permitidos.includes(tipo)) { db.audit(u, "instrumento_negado", { tipo: "clinical_instrument", id: null, paciente: pac, resultado: "negado" }); falha("proibido", 403, "Este instrumento não é da sua área."); }
    const dados = validarInstrumento(tipo, b.dados || {}, falha);
    if (!Object.keys(dados).length) falha("dados_invalidos", 400, "Preencha ao menos um campo.");
    const data = dataOk(b.data) ? b.data : hojeBR(), id = uid(), t = agora();
    db.run("INSERT INTO clinical_instruments(id,patient_id,professional_id,kind,date,data,confidential,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
      id, pac, u.id, tipo, data, JSON.stringify(dados), INSTRUMENTOS[tipo].confidencial ? 1 : 0, t, t);
    db.audit(u, "instrumento_criado", { tipo: "clinical_instrument", id, paciente: pac });
    return { ok: true, id };
  }
  if (met === "POST" && mPac[2] === "alinhamento") {
    if (!psi) { db.audit(u, "alinhamento_negado", { tipo: "interdisciplinary_note", id: null, paciente: pac, resultado: "negado" }); falha("proibido", 403, "A nota de alinhamento é escrita pela psicanálise."); }
    const texto = txt(b.texto, 2000); if (texto.length < 5) falha("dados_invalidos", 400, "Escreva a nota de alinhamento.");
    const aut = b.autorizado === true;
    if (aut && b.confirmacao !== true) falha("dados_invalidos", 400, "Confirme que o paciente autorizou o compartilhamento com a nutrição.");
    const id = uid(), t = agora();
    db.run("INSERT INTO interdisciplinary_notes(id,patient_id,author_id,text,authorized,authorized_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)", id, pac, u.id, texto, aut ? 1 : 0, aut ? t : null, t, t);
    db.audit(u, aut ? "alinhamento_autorizado" : "alinhamento_criado", { tipo: "interdisciplinary_note", id, paciente: pac });
    return { ok: true, id };
  }
  falha("nao_encontrado", 404);
}
