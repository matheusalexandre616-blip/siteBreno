// ============================================================================
// CORPUS CONNECT · Ferramentas clínicas de nutrição (servidor)
// Avaliação antropométrica, gasto energético, plano alimentar, recordatório, prescrição, pedido e
// resultados de exames, metas, orientações, biblioteca do profissional, diário alimentar do paciente
// e relatórios do consultório.
// Regras: cada item pertence a UM profissional (isolamento). Só lê quem tem acesso ao paciente; só
// grava quem tem vínculo (atendimento registrado) ou consulta marcada. O paciente só vê o que foi
// liberado a ele. Toda operação fica na auditoria.
// ============================================================================
import { fotoIaDisponivel } from "./foto-ia.js";
import { resultadosDoPedido, avaliacoesDoPaciente } from "./exames-fluxo.js";

// tipos por paciente e tipos de biblioteca (sem paciente)
export const TIPOS_PACIENTE = {
  avaliacao: "Avaliação antropométrica", gasto: "Gasto energético", plano: "Plano alimentar", recordatorio: "Recordatório alimentar",
  prescricao: "Prescrição de suplementos", manipulado: "Prescrição de manipulados", pedido_exames: "Pedido de exames", exames: "Resultados de exames", metas: "Metas", orientacao: "Orientações",
  anamnese: "Anamnese", questionario: "Questionário", gestante: "Avaliação de gestante", infantil: "Avaliação infantil",
  // painel de exames: metas clínicas e observações por biomarcador (só do profissional) e resumo em linguagem simples (liberável)
  biomarcadores: "Metas e observações de exames", resumo_exames: "Resumo dos exames"
};
export const TIPOS_BIBLIOTECA = { modelo_plano: "Modelo de plano alimentar", modelo_prescricao: "Modelo de prescrição", modelo_orientacao: "Material educativo", modelo_anamnese: "Modelo de anamnese", alimento: "Alimento próprio", medida: "Medida caseira", equivalentes: "Tabela de equivalentes" };
// o que pode ser liberado ao paciente
const LIBERAVEIS = ["avaliacao", "plano", "prescricao", "manipulado", "pedido_exames", "exames", "metas", "orientacao", "questionario", "gestante", "infantil", "resumo_exames"];
const DADOS_MAX = 50000;
const DIARIO_FOTO_MAX = 600 * 1024;
const REFEICOES = ["cafe", "lanche_manha", "almoco", "lanche_tarde", "jantar", "ceia", "outro"];

const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const dataOk = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + "T12:00:00Z"));
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const agora = () => new Date().toISOString();
const hojeBR = (desloc = 0) => new Date(Date.now() - 3 * 3600e3 + desloc * 864e5).toISOString().slice(0, 10);

// limpa recursivamente: só objetos, listas, textos curtos, números e booleanos
function limpar(v, prof = 0) {
  if (prof > 6) return null;
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return txt(v, 6000);
  if (Array.isArray(v)) return v.slice(0, 200).map(x => limpar(x, prof + 1));
  if (typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v).slice(0, 80)) if (/^[a-zA-Z0-9_]{1,40}$/.test(k)) o[k] = limpar(x, prof + 1); return o; }
  return null;
}
function validarItem(b, tipos, falha) {
  const kind = String(b.tipo || "");
  if (!tipos[kind]) falha("dados_invalidos", 400, "Tipo de registro inválido.");
  const titulo = txt(b.titulo, 120) || tipos[kind];
  const data = txt(b.data, 10) || hojeBR();
  if (!dataOk(data)) falha("dados_invalidos", 400, "Data inválida.");
  const conteudo = limpar(b.conteudo && typeof b.conteudo === "object" ? b.conteudo : {});
  const json = JSON.stringify(conteudo);
  if (json.length > DADOS_MAX) falha("dados_invalidos", 413, "Conteúdo grande demais. Divida em mais de um registro.");
  return { kind, titulo, data, json };
}
const itemPub = (r, extra = {}) => ({ id: r.id, tipo: r.kind, titulo: r.title, data: r.date, liberado: Boolean(r.released), conteudo: JSON.parse(r.data), criadoEm: r.created_at, atualizadoEm: r.updated_at, ...extra });

// ------------------------------------------------------------------ PROFISSIONAL
export async function nutriProfissional(db, u, rota, met, b, url, falha) {
  // itens de um paciente
  const mp = rota.match(/^\/prof\/nutri\/paciente\/([^/]+)$/);
  if (mp) {
    const pac = mp[1]; db.acessoPaciente(u, pac);
    if (met === "GET") {
      db.audit(u, "ferramentas_visualizadas", { tipo: "patient", id: pac, paciente: pac });
      return {
        itens: db.q("SELECT * FROM nutrition_items WHERE professional_id=? AND patient_id=? AND removed_at IS NULL ORDER BY date DESC, updated_at DESC", u.id, pac).map(r => itemPub(r)),
        diario: diarioDoPaciente(db, pac, 60),
        perfil: perfilClinico(db, u, pac)
      };
    }
    if (met === "POST") {
      if (!db.vinculado(u.id, pac) && !db.temAgendamento(u.id, pac)) falha("proibido", 403, "Registre um atendimento com este paciente antes.");
      const v = validarItem(b, TIPOS_PACIENTE, falha);
      const id = crypto.randomUUID(), libera = Boolean(b.liberar) && LIBERAVEIS.includes(v.kind);
      db.run("INSERT INTO nutrition_items(id,patient_id,professional_id,kind,title,data,date,released,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)", id, pac, u.id, v.kind, v.titulo, v.json, v.data, libera ? 1 : 0, agora(), agora());
      db.audit(u, "ferramenta_registrada", { tipo: v.kind, id, paciente: pac });
      if (v.kind === "exames") resultadosDoPedido(db, u, JSON.parse(v.json).pedidoId);
      if (["avaliacao", "recordatorio", "questionario", "anamnese", "pedido_exames"].includes(v.kind)) avaliacoesDoPaciente(db, u.id, pac);
      if (libera) avisarPaciente(db, u, pac, v.kind, v.titulo);
      return { ok: true, id };
    }
  }
  // um item (paciente ou biblioteca)
  const mi = rota.match(/^\/prof\/nutri\/item\/([^/]+)(?:\/(remover|liberar|duplicar))?$/);
  if (mi) {
    const r = isId(mi[1]) ? db.um("SELECT * FROM nutrition_items WHERE id=? AND removed_at IS NULL", mi[1]) : null;
    if (!r || r.professional_id !== u.id) { db.audit(u, "ferramenta_acesso_negado", { tipo: "nutrition_item", id: isId(mi[1]) ? mi[1] : null, resultado: "negado" }); falha("proibido", 403); }
    if (r.patient_id) db.acessoPaciente(u, r.patient_id);
    if (!mi[2] && met === "GET") return { item: itemPub(r) };
    if (!mi[2] && met === "PUT") {
      const v = validarItem({ ...b, tipo: r.kind }, r.patient_id ? TIPOS_PACIENTE : TIPOS_BIBLIOTECA, falha);
      // o que o paciente registrou (respostas, check-ins, reações) não é apagado pela edição do profissional
      const antes = JSON.parse(r.data), novo = JSON.parse(v.json);
      for (const k of ["respostas", "respondidoEm", "checkins", "reacoes"]) if (antes[k] !== undefined) novo[k] = antes[k];
      v.json = JSON.stringify(novo);
      const libera = r.patient_id && LIBERAVEIS.includes(r.kind) ? (b.liberar === undefined ? r.released : b.liberar ? 1 : 0) : 0;
      db.run("UPDATE nutrition_items SET title=?, date=?, data=?, released=?, updated_at=? WHERE id=?", v.titulo, v.data, v.json, libera, agora(), r.id);
      db.audit(u, "ferramenta_atualizada", { tipo: r.kind, id: r.id, paciente: r.patient_id });
      if (r.kind === "exames") resultadosDoPedido(db, u, novo.pedidoId);
      if (r.patient_id && ["avaliacao", "recordatorio", "questionario", "anamnese", "pedido_exames"].includes(r.kind)) avaliacoesDoPaciente(db, u.id, r.patient_id);
      if (libera && !r.released) avisarPaciente(db, u, r.patient_id, r.kind, v.titulo);
      return { ok: true };
    }
    if (mi[2] === "remover" && met === "POST") {
      db.run("UPDATE nutrition_items SET removed_at=?, released=0 WHERE id=?", agora(), r.id);
      db.audit(u, "ferramenta_removida", { tipo: r.kind, id: r.id, paciente: r.patient_id });
      return { ok: true };
    }
    if (mi[2] === "liberar" && met === "POST") {
      if (!r.patient_id || !LIBERAVEIS.includes(r.kind)) falha("dados_invalidos", 400, "Este registro não pode ser liberado ao paciente.");
      const libera = b.liberar ? 1 : 0;
      db.run("UPDATE nutrition_items SET released=?, updated_at=? WHERE id=?", libera, agora(), r.id);
      db.audit(u, libera ? "liberado_ao_paciente" : "liberacao_desfeita", { tipo: r.kind, id: r.id, paciente: r.patient_id });
      if (libera && !r.released) avisarPaciente(db, u, r.patient_id, r.kind, r.title);
      return { ok: true };
    }
    if (mi[2] === "duplicar" && met === "POST") {
      // copia para o mesmo paciente, para outro paciente seu ou para a biblioteca (modelo)
      const destino = b.paciente_id || null, kind = destino ? (r.kind.startsWith("modelo_") ? { modelo_plano: "plano", modelo_prescricao: "prescricao", modelo_orientacao: "orientacao", modelo_anamnese: "anamnese" }[r.kind] : r.kind) : ({ plano: "modelo_plano", prescricao: "modelo_prescricao", orientacao: "modelo_orientacao", anamnese: "modelo_anamnese" }[r.kind] || r.kind);
      if (!kind || (destino ? !TIPOS_PACIENTE[kind] : !TIPOS_BIBLIOTECA[kind])) falha("dados_invalidos", 400, "Este registro não pode ser copiado assim.");
      if (destino) { db.acessoPaciente(u, destino); if (!db.vinculado(u.id, destino) && !db.temAgendamento(u.id, destino)) falha("proibido", 403, "Registre um atendimento com este paciente antes."); }
      const id = crypto.randomUUID(), titulo = txt(b.titulo, 120) || r.title;
      db.run("INSERT INTO nutrition_items(id,patient_id,professional_id,kind,title,data,date,released,created_at,updated_at) VALUES(?,?,?,?,?,?,?,0,?,?)", id, destino, u.id, kind, titulo, r.data, hojeBR(), agora(), agora());
      db.audit(u, "ferramenta_copiada", { tipo: kind, id, paciente: destino });
      return { ok: true, id };
    }
  }
  // biblioteca do profissional (modelos, materiais e alimentos próprios)
  if (rota === "/prof/biblioteca" && met === "GET")
    return { itens: db.q("SELECT * FROM nutrition_items WHERE professional_id=? AND patient_id IS NULL AND removed_at IS NULL ORDER BY kind, title", u.id).map(r => itemPub(r)) };
  if (rota === "/prof/biblioteca" && met === "POST") {
    const v = validarItem(b, TIPOS_BIBLIOTECA, falha);
    if (db.um("SELECT COUNT(*) n FROM nutrition_items WHERE professional_id=? AND patient_id IS NULL AND removed_at IS NULL", u.id).n >= 6000) falha("dados_invalidos", 400, "Biblioteca cheia. Remova itens antigos.");
    const id = crypto.randomUUID();
    db.run("INSERT INTO nutrition_items(id,patient_id,professional_id,kind,title,data,date,released,created_at,updated_at) VALUES(?,NULL,?,?,?,?,?,0,?,?)", id, u.id, v.kind, v.titulo, v.json, v.data, agora(), agora());
    db.audit(u, "biblioteca_item_criado", { tipo: v.kind, id });
    return { ok: true, id };
  }
  // importação em lote de planilha (alimentos e medidas caseiras), até 400 por chamada
  if (rota === "/prof/biblioteca/lote" && met === "POST") {
    const itens = Array.isArray(b.itens) ? b.itens : [];
    if (!itens.length || itens.length > 400) falha("dados_invalidos", 400, "Envie de 1 a 400 itens por vez.");
    const vs = itens.map(it => { if (!["alimento", "medida"].includes(String(it?.tipo))) falha("dados_invalidos", 400, "Só alimentos e medidas podem ser importados em lote."); return validarItem(it, TIPOS_BIBLIOTECA, falha); });
    const n = db.um("SELECT COUNT(*) n FROM nutrition_items WHERE professional_id=? AND patient_id IS NULL AND removed_at IS NULL", u.id).n;
    if (n + vs.length > 6000) falha("dados_invalidos", 400, "Biblioteca cheia (limite de 6.000 itens). Remova itens antigos.");
    const t = agora();
    for (const v of vs) db.run("INSERT INTO nutrition_items(id,patient_id,professional_id,kind,title,data,date,released,created_at,updated_at) VALUES(?,NULL,?,?,?,?,?,0,?,?)", crypto.randomUUID(), u.id, v.kind, v.titulo, v.json, v.data, t, t);
    db.audit(u, "biblioteca_importada", { tipo: "lote", id: null });
    return { ok: true, criados: vs.length };
  }
  // diário alimentar: retorno do profissional
  const md = rota.match(/^\/prof\/diario\/([^/]+)\/comentario$/);
  if (md && met === "POST") {
    const d = isId(md[1]) ? db.um("SELECT * FROM food_diary WHERE id=?", md[1]) : null;
    if (!d) falha("nao_encontrado", 404);
    db.acessoPaciente(u, d.patient_id);
    if (!db.vinculado(u.id, d.patient_id)) falha("proibido", 403);
    const c = txt(b.comentario, 1000);
    db.run("UPDATE food_diary SET comment=?, comment_by=?, commented_at=? WHERE id=?", c || null, c ? u.id : null, c ? agora() : null, d.id);
    if (c) db.notificar(d.patient_id, "Retorno no seu diário alimentar", `${db.prof(u.id)?.nome || "Profissional"} comentou um registro`, "diario");
    db.audit(u, "diario_comentado", { tipo: "food_diary", id: d.id, paciente: d.patient_id });
    return { ok: true };
  }
  // diário alimentar: o profissional confere os alimentos (o registro do paciente fica como ele fez)
  const mc = rota.match(/^\/prof\/diario\/([^/]+)\/conferir$/);
  if (mc && met === "POST") {
    const d = isId(mc[1]) ? db.um("SELECT id, patient_id FROM food_diary WHERE id=?", mc[1]) : null;
    if (!d) falha("nao_encontrado", 404);
    db.acessoPaciente(u, d.patient_id);
    if (!db.vinculado(u.id, d.patient_id)) falha("proibido", 403);
    const desfazer = b.desfazer === true, itens = desfazer ? [] : limparItensDiario(b.itens, falha);
    if (!desfazer && !itens.length) falha("dados_invalidos", 400, "Inclua pelo menos um alimento.");
    db.run("UPDATE food_diary SET review=? WHERE id=?", desfazer ? null : JSON.stringify({ por: u.id, em: agora(), itens }), d.id);
    db.audit(u, desfazer ? "diario_conferencia_desfeita" : "diario_conferido", { tipo: "food_diary", id: d.id, paciente: d.patient_id });
    return { ok: true };
  }
  // financeiro do consultório (só do próprio profissional; valores em centavos, uso interno)
  if (rota === "/prof/financeiro" && met === "GET") {
    const de = url.searchParams.get("de"), ate = url.searchParams.get("ate");
    if (!dataOk(de) || !dataOk(ate) || ate < de) falha("dados_invalidos");
    return { lancamentos: db.q("SELECT * FROM finance_entries WHERE professional_id=? AND removed_at IS NULL AND date BETWEEN ? AND ? ORDER BY date DESC, created_at DESC", u.id, de, ate).map(finPub(db)) };
  }
  if (rota === "/prof/financeiro" && met === "POST") {
    const f = validarFin(db, u, b, falha), id = crypto.randomUUID();
    db.run("INSERT INTO finance_entries(id,professional_id,patient_id,kind,date,description,amount_cents,method,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)", id, u.id, f.pac, f.tipo, f.data, f.desc, f.valor, f.forma, f.status, agora(), agora());
    db.audit(u, "financeiro_lancado", { tipo: "finance", id, paciente: f.pac });
    return { ok: true, id };
  }
  const mf = rota.match(/^\/prof\/financeiro\/([^/]+)(\/remover)?$/);
  if (mf && met !== "GET") {
    const e = isId(mf[1]) ? db.um("SELECT * FROM finance_entries WHERE id=? AND professional_id=? AND removed_at IS NULL", mf[1], u.id) : null;
    if (!e) falha("nao_encontrado", 404);
    if (mf[2] && met === "POST") { db.run("UPDATE finance_entries SET removed_at=? WHERE id=?", agora(), e.id); db.audit(u, "financeiro_removido", { tipo: "finance", id: e.id }); return { ok: true }; }
    if (!mf[2] && met === "PUT") {
      const f = validarFin(db, u, b, falha);
      db.run("UPDATE finance_entries SET patient_id=?, kind=?, date=?, description=?, amount_cents=?, method=?, status=?, updated_at=? WHERE id=?", f.pac, f.tipo, f.data, f.desc, f.valor, f.forma, f.status, agora(), e.id);
      db.audit(u, "financeiro_atualizado", { tipo: "finance", id: e.id, paciente: f.pac });
      return { ok: true };
    }
  }
  // agenda no Google: link privado de assinatura (iCal), só leitura
  if (rota === "/prof/agenda/ical" && met === "POST") {
    const tok = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tok)))].map(x => x.toString(16).padStart(2, "0")).join("");
    db.run("INSERT OR REPLACE INTO settings VALUES(?, ?)", "ical_" + u.id, JSON.stringify(hash));
    db.audit(u, "agenda_ical_gerada", { tipo: "ical" });
    return { token: tok };
  }
  if (rota === "/prof/agenda/ical/revogar" && met === "POST") { db.run("DELETE FROM settings WHERE key=?", "ical_" + u.id); db.audit(u, "agenda_ical_revogada", { tipo: "ical" }); return { ok: true }; }
  if (rota === "/prof/agenda/ical" && met === "GET") return { ativo: Boolean(db.um("SELECT 1 FROM settings WHERE key=?", "ical_" + u.id)) };

  // relatórios do consultório (só dados do próprio profissional)
  if (rota === "/prof/relatorios" && met === "GET") {
    const de = url.searchParams.get("de"), ate = url.searchParams.get("ate");
    if (!dataOk(de) || !dataOk(ate) || ate < de) falha("dados_invalidos");
    const cons = db.q("SELECT status, service, date FROM appointments WHERE professional_id=? AND date BETWEEN ? AND ?", u.id, de, ate);
    const encs = db.q("SELECT patient_id, date, service, status FROM encounters WHERE professional_id=? AND date BETWEEN ? AND ?", u.id, de, ate);
    const primeiros = db.q("SELECT patient_id, MIN(date) d FROM encounters WHERE professional_id=? GROUP BY patient_id", u.id);
    const novos = primeiros.filter(p => p.d >= de && p.d <= ate).length;
    const porMes = {};
    for (const e of encs) { const m = e.date.slice(0, 7); porMes[m] = (porMes[m] || 0) + 1; }
    const porServico = {};
    for (const e of encs) porServico[e.service] = (porServico[e.service] || 0) + 1;
    const porStatus = {};
    for (const c of cons) porStatus[c.status] = (porStatus[c.status] || 0) + 1;
    // pacientes sem retorno marcado: último atendimento há mais de 30 dias e nenhuma consulta futura
    const limite = hojeBR(-30);
    const semRetorno = db.q(`SELECT r.patient_id, (SELECT MAX(date) FROM encounters e WHERE e.patient_id=r.patient_id AND e.professional_id=r.professional_id) ultimo
        FROM patient_professional_relationships r WHERE r.professional_id=? AND r.status='ativo'`, u.id)
      .filter(r => r.ultimo && r.ultimo <= limite && !db.um("SELECT 1 FROM appointments WHERE patient_id=? AND professional_id=? AND date>=? AND status IN ('agendada','confirmada','reagendamento_solicitado')", r.patient_id, u.id, hojeBR()))
      .map(r => { const p = db.um("SELECT full_name, phone FROM patient_profiles WHERE user_id=?", r.patient_id); return { id: r.patient_id, nome: p?.full_name || "", telefone: p?.phone || "", ultimo: r.ultimo }; })
      .sort((a, b2) => a.ultimo.localeCompare(b2.ultimo)).slice(0, 50);
    const ferramentas = db.q("SELECT kind, COUNT(*) n FROM nutrition_items WHERE professional_id=? AND patient_id IS NOT NULL AND removed_at IS NULL AND date BETWEEN ? AND ? GROUP BY kind", u.id, de, ate);
    const aniversariantes = db.q(`SELECT r.patient_id, p.full_name, p.birth_date, p.phone FROM patient_professional_relationships r JOIN patient_profiles p ON p.user_id=r.patient_id WHERE r.professional_id=? AND p.birth_date IS NOT NULL`, u.id)
      .filter(r => r.birth_date.slice(5, 7) === hojeBR().slice(5, 7)).map(r => ({ id: r.patient_id, nome: r.full_name, dia: r.birth_date.slice(8, 10), telefone: r.phone }))
      .sort((a, b2) => a.dia.localeCompare(b2.dia));
    db.audit(u, "relatorio_visualizado", { tipo: "relatorio" });
    return { de, ate, consultas: cons.length, porStatus, atendimentos: encs.length, finalizados: encs.filter(e => e.status === "finalizado").length,
      pacientesAtendidos: new Set(encs.map(e => e.patient_id)).size, novos, porMes, porServico, semRetorno, aniversariantes,
      ferramentas: Object.fromEntries(ferramentas.map(f => [f.kind, f.n])) };
  }
  return undefined;
}

const FORMAS = ["dinheiro", "pix", "credito", "debito", "plano", "outro"];
function validarFin(db, u, b, falha) {
  const tipo = b.tipo === "despesa" ? "despesa" : "receita";
  const data = txt(b.data, 10); if (!dataOk(data)) falha("dados_invalidos", 400, "Data inválida.");
  const desc = txt(b.descricao, 200); if (desc.length < 2) falha("dados_invalidos", 400, "Descreva o lançamento.");
  const valor = Math.round(Number(String(b.valor ?? "").replace(/\./g, "").replace(",", ".")) * 100);
  if (!Number.isFinite(valor) || valor <= 0 || valor > 100000000) falha("dados_invalidos", 400, "Valor inválido.");
  const forma = FORMAS.includes(b.forma) ? b.forma : "outro", status = b.status === "pendente" ? "pendente" : "pago";
  let pac = null;
  if (b.paciente_id) { db.acessoPaciente(u, b.paciente_id); pac = b.paciente_id; }
  return { tipo, data, desc, valor, forma, status, pac };
}
const finPub = db => e => ({ id: e.id, tipo: e.kind, data: e.date, descricao: e.description, valor: e.amount_cents / 100, forma: e.method, status: e.status,
  paciente_id: e.patient_id, paciente: e.patient_id ? db.nomePaciente(e.patient_id) : "" });

// iCal público por token (Google Agenda assina este link)
export async function icalAgenda(db, tok) {
  if (!/^[a-f0-9]{64}$/.test(tok)) return new Response("", { status: 404 });
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tok)))].map(x => x.toString(16).padStart(2, "0")).join("");
  const r = db.q("SELECT key FROM settings WHERE key LIKE 'ical_%' AND value=?", JSON.stringify(hash))[0];
  if (!r) return new Response("", { status: 404 });
  const pid = r.key.slice(5);
  const SERV = { consulta: "Consulta nutricional", retorno: "Retorno", bioimpedancia: "Bioimpedância", calorimetria: "Calorimetria", rastreio: "Rastreio metabólico", psicanalise: "Sessão" };
  const esc = t => String(t || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const fmt = (d, h, min = 0) => { const t = new Date(Date.parse(`${d}T${h}:00-03:00`) + min * 60e3); return t.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z"; };
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clinica Corpus//Corpus Connect//PT", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Corpus Connect", "X-WR-TIMEZONE:America/Sao_Paulo"];
  for (const a of db.q("SELECT * FROM appointments WHERE professional_id=? AND date>=? AND date<=? AND status<>'cancelada' ORDER BY date, time", pid, hojeBR(-30), hojeBR(120))) {
    const nome = a.patient_id ? db.nomePaciente(a.patient_id) : a.guest_name || "Paciente";
    const curto = String(nome).trim().split(/\s+/)[0];
    linhas.push("BEGIN:VEVENT", `UID:${a.id}@corpus`, `DTSTAMP:${fmt(a.date, a.time)}`, `DTSTART:${fmt(a.date, a.time)}`, `DTEND:${fmt(a.date, a.time, a.duration_min)}`,
      `SUMMARY:${esc(`${SERV[a.service] || "Consulta"} · ${curto}`)}`, "LOCATION:Clínica Corpus\\, Rua Doutor Chassim\\, 395 - Sete Lagoas", `STATUS:${a.status === "confirmada" ? "CONFIRMED" : "TENTATIVE"}`, "END:VEVENT");
  }
  linhas.push("END:VCALENDAR");
  return new Response(linhas.join("\r\n"), { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=300" } });
}

function perfilClinico(db, u, pac) {
  const p = db.um("SELECT full_name, birth_date, sex, phone FROM patient_profiles WHERE user_id=?", pac), s = db.um("SELECT * FROM patient_health WHERE user_id=?", pac) || {};
  return { id: pac, nome: p?.full_name || "", nascimento: p?.birth_date || "", sexo: p?.sex || "", telefone: p?.phone || "", vinculado: db.vinculado(u.id, pac) || db.temAgendamento(u.id, pac),
    objetivo: s.objective || "", alergias: s.allergies || "", medicamentos: s.medications || "", condicoes: s.conditions || "" };
}
function avisarPaciente(db, u, pac, kind, titulo) {
  const u2 = db.um("SELECT status FROM users WHERE id=?", pac);
  if (u2?.status !== "active") return;
  db.notificar(pac, `Novo: ${TIPOS_PACIENTE[kind] || "material"}`, `${titulo} · ${db.prof(u.id)?.nome || ""}`, "plano");
}
function diarioDoPaciente(db, pac, dias) {
  return db.q("SELECT id, date, time, meal, text, water_ml, feeling, adherence, photo_mime, items, steps, comment, comment_by, commented_at, created_at, plan_ref, review FROM food_diary WHERE patient_id=? AND date>=? ORDER BY date DESC, time DESC, created_at DESC LIMIT 300", pac, hojeBR(-dias))
    .map(d => ({ id: d.id, data: d.date, hora: d.time, refeicao: d.meal, texto: d.text || "", agua: d.water_ml, sensacao: d.feeling || "", adesao: d.adherence || "", foto: Boolean(d.photo_mime), itens: lerItensDiario(d.items), passos: d.steps ?? null,
      comentario: d.comment || "", comentadoPor: d.comment_by ? db.prof(d.comment_by)?.nome || "" : "", comentadoEm: d.commented_at, em: d.created_at, planoRef: d.plan_ref || null, conferido: lerConferencia(db, d.review) }));
}

// alimentos do diário (vindos da tabela, do plano ou da foto analisada): só números e textos curtos
const NUTRI_DIARIO = ["kcal", "cho", "ptn", "lip", "fib"];
function lerConferencia(db, j) { if (!j) return null; try { const r = JSON.parse(j); return { por: db.prof(r.por)?.nome || "Profissional", em: r.em, itens: Array.isArray(r.itens) ? r.itens : [] }; } catch { return null; } }
function lerItensDiario(j) { try { const l = JSON.parse(j || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } }
export function limparItensDiario(lista, falha) {
  if (lista == null) return [];
  if (!Array.isArray(lista) || lista.length > 30) falha("dados_invalidos", 400, "Lista de alimentos inválida (máximo 30).");
  return lista.map(i => {
    const g = Number(i?.g);
    if (!txt(i?.nome, 80) || !(g > 0 && g <= 3000)) falha("dados_invalidos", 400, "Cada alimento precisa de nome e quantidade em gramas (até 3 kg).");
    const o = { nome: txt(i.nome, 80), g: Math.round(g * 10) / 10 };
    if (i.aid) o.aid = txt(i.aid, 60);
    if (i.med) o.med = txt(i.med, 60);
    if (["tabela", "plano", "foto"].includes(i.origem)) o.origem = i.origem;
    for (const k of NUTRI_DIARIO) { const v = Number(i[k]); if (i[k] != null && i[k] !== "" && Number.isFinite(v) && v >= 0 && v <= 10000) o[k] = Math.round(v * 10) / 10; }
    return o;
  });
}

// foto do diário: o próprio paciente ou profissional com acesso a ele
export function fotoDiario(db, u, id, falha) {
  const d = isId(id) ? db.um("SELECT patient_id, photo_mime, photo FROM food_diary WHERE id=?", id) : null;
  if (!d || !d.photo_mime) return new Response("", { status: 404, headers: { "cache-control": "no-store" } });
  if (u.role === "patient") { if (d.patient_id !== u.id) falha("proibido", 403); }
  else if (u.role === "professional") db.acessoPaciente(u, d.patient_id);
  else falha("proibido", 403);
  return new Response(new Uint8Array(d.photo), { headers: { "content-type": d.photo_mime, "cache-control": "private, max-age=600", "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "same-origin" } });
}
export async function salvarFotoDiario(db, u, id, request, falha) {
  const d = isId(id) ? db.um("SELECT id, patient_id FROM food_diary WHERE id=?", id) : null;
  if (!d || d.patient_id !== u.id) falha("proibido", 403);
  db.limite("diariofoto:" + u.id, 40, 60 * 60e3);
  const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) falha("dados_invalidos", 415, "Envie uma imagem JPG, PNG ou WEBP.");
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length || buf.length > DIARIO_FOTO_MAX) falha("dados_invalidos", 413, "Imagem vazia ou grande demais.");
  const s = [...buf.slice(0, 12)], asc = (i, j) => String.fromCharCode(...s.slice(i, j));
  const ok = { "image/jpeg": s[0] === 0xFF && s[1] === 0xD8 && s[2] === 0xFF, "image/png": s[0] === 0x89 && asc(1, 4) === "PNG", "image/webp": asc(0, 4) === "RIFF" && asc(8, 12) === "WEBP" }[mime];
  if (!ok) falha("dados_invalidos", 415, "O arquivo não é uma imagem válida.");
  db.run("UPDATE food_diary SET photo_mime=?, photo=? WHERE id=?", mime, buf, d.id);
  db.audit(u, "diario_foto", { tipo: "food_diary", id: d.id, paciente: u.id });
  return { ok: true };
}

// ------------------------------------------------------------------ PACIENTE
export function nutriPaciente(db, u, rota, met, b, falha) {
  const id = u.id;
  if (rota === "/paciente/plano" && met === "GET") {
    const itens = db.q("SELECT * FROM nutrition_items WHERE patient_id=? AND released=1 AND removed_at IS NULL ORDER BY date DESC, updated_at DESC", id)
      .map(r => { const p = db.prof(r.professional_id); return itemPub(r, { profissional: p?.nome || "", registro: p?.registro || "", especialidade: p?.especialidade || "" }); });
    return { itens };
  }
  if (rota === "/paciente/diario" && met === "GET") return { diario: diarioDoPaciente(db, id, 120), fotoIA: fotoIaDisponivel(db, db.env || {}) };
  // interações do paciente em itens liberados: responder questionário, check-in de meta, reação a refeição
  const mx = rota.match(/^\/paciente\/plano\/([^/]+)\/(responder|checkin|reagir)$/);
  if (mx && met === "POST") {
    const r = isId(mx[1]) ? db.um("SELECT * FROM nutrition_items WHERE id=? AND patient_id=? AND released=1 AND removed_at IS NULL", mx[1], id) : null;
    if (!r) falha("nao_encontrado", 404);
    db.limite("interacao:" + id, 300, 24 * 3600e3);
    const c = JSON.parse(r.data);
    if (mx[2] === "responder") {
      if (r.kind !== "questionario") falha("dados_invalidos", 400);
      const resp = {};
      for (const [k, v] of Object.entries(b.respostas || {}).slice(0, 200)) if (/^[a-z0-9_]{1,40}$/.test(k)) resp[k] = typeof v === "number" ? Math.max(-1, Math.min(100, Math.round(v))) : txt(v, 1000);
      c.respostas = resp; c.respondidoEm = agora();
      db.notificar(r.professional_id, "Questionário respondido", `${db.nomePaciente(id)} · ${r.title}`, "pacientes");
    }
    if (mx[2] === "checkin") {
      if (r.kind !== "metas" && r.kind !== "prescricao") falha("dados_invalidos", 400);
      const dia = txt(b.data, 10), idx = Number(b.indice);
      if (!dataOk(dia) || dia > hojeBR() || dia < hojeBR(-14) || !Number.isInteger(idx) || idx < 0 || idx >= (c.itens || []).length) falha("dados_invalidos", 400);
      c.checkins ||= {}; c.checkins[dia] ||= {};
      if (b.feito) c.checkins[dia][idx] = true; else delete c.checkins[dia][idx];
      const dias = Object.keys(c.checkins).sort(); if (dias.length > 120) delete c.checkins[dias[0]];
    }
    if (mx[2] === "reagir") {
      if (r.kind !== "plano") falha("dados_invalidos", 400);
      const idx = Number(b.refeicao), reacao = String(b.reacao || "");
      if (!Number.isInteger(idx) || idx < 0 || idx >= (c.refeicoes || []).length || !["", "gostei", "dificil", "trocaria"].includes(reacao)) falha("dados_invalidos", 400);
      c.reacoes ||= {}; if (reacao) c.reacoes[idx] = reacao; else delete c.reacoes[idx];
    }
    const json = JSON.stringify(c); if (json.length > 60000) falha("dados_invalidos", 413);
    db.run("UPDATE nutrition_items SET data=?, updated_at=? WHERE id=?", json, agora(), r.id);
    db.audit(u, "paciente_" + mx[2], { tipo: r.kind, id: r.id, paciente: id });
    if (mx[2] === "responder") avaliacoesDoPaciente(db, r.professional_id, id, "paciente");
    return { ok: true };
  }
  if (rota === "/paciente/diario" && met === "POST") {
    db.limite("diario:" + id, 80, 24 * 3600e3);
    const data = txt(b.data, 10), hora = txt(b.hora, 5) || null, ref = String(b.refeicao || "");
    if (!dataOk(data) || data > hojeBR() || data < hojeBR(-30)) falha("dados_invalidos", 400, "Escolha uma data dos últimos 30 dias.");
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) falha("dados_invalidos", 400, "Horário inválido.");
    if (!REFEICOES.includes(ref)) falha("dados_invalidos", 400, "Escolha a refeição.");
    const texto = txt(b.texto, 1500), agua = b.agua === "" || b.agua == null ? null : Math.round(Number(b.agua));
    if (agua != null && !(agua >= 0 && agua <= 8000)) falha("dados_invalidos", 400, "Quantidade de água inválida.");
    // refeição do plano que este registro cumpre (check rápido da aba Hoje): só de plano liberado ao próprio paciente
    let planoRef = null;
    if (b.planoRef != null && b.planoRef !== "") {
      const m = String(b.planoRef).match(/^([0-9a-z-]{8,40}):(\d{1,2})$/);
      const pl = m ? db.um("SELECT data FROM nutrition_items WHERE id=? AND patient_id=? AND kind='plano' AND released=1 AND removed_at IS NULL", m[1], id) : null;
      if (!pl || Number(m[2]) >= (JSON.parse(pl.data).refeicoes || []).length) falha("dados_invalidos", 400, "Refeição do plano não encontrada.");
      planoRef = `${m[1]}:${Number(m[2])}`;
    }
    const itens = limparItensDiario(b.itens, falha);
    const passos = b.passos === "" || b.passos == null ? null : Math.round(Number(b.passos));
    if (passos != null && !(passos >= 0 && passos <= 100000)) falha("dados_invalidos", 400, "Número de passos inválido.");
    if (!texto && !agua && !b.temFoto && !itens.length && passos == null && !planoRef) falha("dados_invalidos", 400, "Descreva o que comeu, adicione uma foto ou registre a água.");
    const adesao = ["total", "parcial", "fora"].includes(b.adesao) ? b.adesao : null;
    const did = crypto.randomUUID();
    db.run("INSERT INTO food_diary(id,patient_id,date,time,meal,text,water_ml,feeling,items,steps,plan_ref,created_at,adherence) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", did, id, data, hora, ref, texto || null, agua, txt(b.sensacao, 40) || null, itens.length ? JSON.stringify(itens) : null, passos, planoRef, agora(), adesao);
    db.audit(u, "diario_registrado", { tipo: "food_diary", id: did, paciente: id });
    return { ok: true, id: did };
  }
  // alimentos de um registro já salvo (ex.: depois de conferir a análise da foto)
  const mi = rota.match(/^\/paciente\/diario\/([^/]+)\/itens$/);
  if (mi && met === "POST") {
    const d = isId(mi[1]) ? db.um("SELECT id FROM food_diary WHERE id=? AND patient_id=?", mi[1], id) : null;
    if (!d) falha("nao_encontrado", 404);
    db.limite("diario:" + id, 80, 24 * 3600e3);
    const itens = limparItensDiario(b.itens, falha);
    db.run("UPDATE food_diary SET items=?, review=NULL WHERE id=?", itens.length ? JSON.stringify(itens) : null, d.id);
    db.audit(u, "diario_itens", { tipo: "food_diary", id: d.id, paciente: id });
    return { ok: true };
  }
  const mr = rota.match(/^\/paciente\/diario\/([^/]+)\/remover$/);
  if (mr && met === "POST") {
    const d = isId(mr[1]) ? db.um("SELECT id FROM food_diary WHERE id=? AND patient_id=?", mr[1], id) : null;
    if (!d) falha("nao_encontrado", 404);
    db.run("DELETE FROM food_diary WHERE id=?", d.id);
    db.audit(u, "diario_removido", { tipo: "food_diary", id: d.id, paciente: id });
    return { ok: true };
  }
  return undefined;
}
