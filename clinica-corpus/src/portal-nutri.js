// ============================================================================
// CORPUS CONNECT · Ferramentas clínicas de nutrição (servidor)
// Avaliação antropométrica, gasto energético, plano alimentar, recordatório, prescrição, pedido e
// resultados de exames, metas, orientações, biblioteca do profissional, diário alimentar do paciente
// e relatórios do consultório.
// Regras: cada item pertence a UM profissional (isolamento). Só lê quem tem acesso ao paciente; só
// grava quem tem vínculo (atendimento registrado) ou consulta marcada. O paciente só vê o que foi
// liberado a ele. Toda operação fica na auditoria.
// ============================================================================

// tipos por paciente e tipos de biblioteca (sem paciente)
export const TIPOS_PACIENTE = {
  avaliacao: "Avaliação antropométrica", gasto: "Gasto energético", plano: "Plano alimentar", recordatorio: "Recordatório alimentar",
  prescricao: "Prescrição de suplementos", pedido_exames: "Pedido de exames", exames: "Resultados de exames", metas: "Metas", orientacao: "Orientações"
};
export const TIPOS_BIBLIOTECA = { modelo_plano: "Modelo de plano alimentar", modelo_prescricao: "Modelo de prescrição", modelo_orientacao: "Material educativo", alimento: "Alimento próprio" };
// o que pode ser liberado ao paciente
const LIBERAVEIS = ["avaliacao", "plano", "prescricao", "pedido_exames", "exames", "metas", "orientacao"];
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
      const libera = r.patient_id && LIBERAVEIS.includes(r.kind) ? (b.liberar === undefined ? r.released : b.liberar ? 1 : 0) : 0;
      db.run("UPDATE nutrition_items SET title=?, date=?, data=?, released=?, updated_at=? WHERE id=?", v.titulo, v.data, v.json, libera, agora(), r.id);
      db.audit(u, "ferramenta_atualizada", { tipo: r.kind, id: r.id, paciente: r.patient_id });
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
      const destino = b.paciente_id || null, kind = destino ? (r.kind.startsWith("modelo_") ? { modelo_plano: "plano", modelo_prescricao: "prescricao", modelo_orientacao: "orientacao" }[r.kind] : r.kind) : ({ plano: "modelo_plano", prescricao: "modelo_prescricao", orientacao: "modelo_orientacao" }[r.kind] || r.kind);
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
    if (db.um("SELECT COUNT(*) n FROM nutrition_items WHERE professional_id=? AND patient_id IS NULL AND removed_at IS NULL", u.id).n >= 1500) falha("dados_invalidos", 400, "Biblioteca cheia. Remova itens antigos.");
    const id = crypto.randomUUID();
    db.run("INSERT INTO nutrition_items(id,patient_id,professional_id,kind,title,data,date,released,created_at,updated_at) VALUES(?,NULL,?,?,?,?,?,0,?,?)", id, u.id, v.kind, v.titulo, v.json, v.data, agora(), agora());
    db.audit(u, "biblioteca_item_criado", { tipo: v.kind, id });
    return { ok: true, id };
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

function perfilClinico(db, u, pac) {
  const p = db.um("SELECT full_name, birth_date, sex, phone FROM patient_profiles WHERE user_id=?", pac);
  return { id: pac, nome: p?.full_name || "", nascimento: p?.birth_date || "", sexo: p?.sex || "", telefone: p?.phone || "", vinculado: db.vinculado(u.id, pac) || db.temAgendamento(u.id, pac) };
}
function avisarPaciente(db, u, pac, kind, titulo) {
  const u2 = db.um("SELECT status FROM users WHERE id=?", pac);
  if (u2?.status !== "active") return;
  db.notificar(pac, `Novo: ${TIPOS_PACIENTE[kind] || "material"}`, `${titulo} · ${db.prof(u.id)?.nome || ""}`, "plano");
}
function diarioDoPaciente(db, pac, dias) {
  return db.q("SELECT id, date, time, meal, text, water_ml, feeling, photo_mime, comment, comment_by, commented_at, created_at FROM food_diary WHERE patient_id=? AND date>=? ORDER BY date DESC, time DESC, created_at DESC LIMIT 300", pac, hojeBR(-dias))
    .map(d => ({ id: d.id, data: d.date, hora: d.time, refeicao: d.meal, texto: d.text || "", agua: d.water_ml, sensacao: d.feeling || "", foto: Boolean(d.photo_mime),
      comentario: d.comment || "", comentadoPor: d.comment_by ? db.prof(d.comment_by)?.nome || "" : "", comentadoEm: d.commented_at, em: d.created_at }));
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
  if (rota === "/paciente/diario" && met === "GET") return { diario: diarioDoPaciente(db, id, 120) };
  if (rota === "/paciente/diario" && met === "POST") {
    db.limite("diario:" + id, 80, 24 * 3600e3);
    const data = txt(b.data, 10), hora = txt(b.hora, 5) || null, ref = String(b.refeicao || "");
    if (!dataOk(data) || data > hojeBR() || data < hojeBR(-30)) falha("dados_invalidos", 400, "Escolha uma data dos últimos 30 dias.");
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) falha("dados_invalidos", 400, "Horário inválido.");
    if (!REFEICOES.includes(ref)) falha("dados_invalidos", 400, "Escolha a refeição.");
    const texto = txt(b.texto, 1500), agua = b.agua === "" || b.agua == null ? null : Math.round(Number(b.agua));
    if (agua != null && !(agua >= 0 && agua <= 8000)) falha("dados_invalidos", 400, "Quantidade de água inválida.");
    if (!texto && !agua && !b.temFoto) falha("dados_invalidos", 400, "Descreva o que comeu, adicione uma foto ou registre a água.");
    const did = crypto.randomUUID();
    db.run("INSERT INTO food_diary(id,patient_id,date,time,meal,text,water_ml,feeling,created_at) VALUES(?,?,?,?,?,?,?,?,?)", did, id, data, hora, ref, texto || null, agua, txt(b.sensacao, 40) || null, agora());
    db.audit(u, "diario_registrado", { tipo: "food_diary", id: did, paciente: id });
    return { ok: true, id: did };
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
