// ============================================================================
// CORPUS CONNECT · App do paciente (abas Hoje, Diário & Compras, Evolução e Chat)
// Servidor de duas peças novas:
//  - Chat direto paciente ↔ profissional, com foto e status de leitura. Cada conversa pertence a
//    UM profissional e UM paciente: ninguém mais lê (nem a administração, nem outro profissional).
//    O sigilo da psicanálise fica preservado porque a conversa com a Viviane só é lida por ela.
//  - Estado da lista de compras do paciente (itens marcados e itens extras).
// Regras: só conversa quem tem vínculo (atendimento) ou consulta marcada; envio, leitura pelo
// profissional e fotos ficam na auditoria (sem o conteúdo); limites de envio por dia.
// ============================================================================

const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const agora = () => new Date().toISOString();
const FOTO_MAX = 600 * 1024;
const TEXTO_MAX = 2000;
export const CATEGORIAS_COMPRA = ["hortifruti", "acougue", "laticinios", "mercearia"];

export function migrarPacienteApp(db) {
  for (const st of [
    `CREATE TABLE IF NOT EXISTS chat_messages(
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      professional_id TEXT NOT NULL REFERENCES users(id),
      sender TEXT NOT NULL CHECK(sender IN ('patient','professional')),
      text TEXT, photo_mime TEXT, photo BLOB,
      created_at TEXT NOT NULL, read_at TEXT)`,
    "CREATE INDEX IF NOT EXISTS ix_chat_conv ON chat_messages(patient_id, professional_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_chat_prof ON chat_messages(professional_id, read_at)",
    `CREATE TABLE IF NOT EXISTS patient_app_state(
      patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      k TEXT NOT NULL, v TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY(patient_id, k))`
  ]) db.run(st);
  // refeição do plano que o registro do diário cumpre ("<id do plano>:<índice>"), para o status Concluída
  if (!db.q("PRAGMA table_info(food_diary)").some(c => c.name === "plan_ref")) db.run("ALTER TABLE food_diary ADD COLUMN plan_ref TEXT");
  // pré-consulta ampliada (rotina, preferências, aversões, saciedade, dificuldade da semana)
  if (!db.q("PRAGMA table_info(pre_checkins)").some(c => c.name === "extra")) db.run("ALTER TABLE pre_checkins ADD COLUMN extra TEXT");
}

// profissionais com quem o paciente pode conversar: vínculo ativo ou consulta não cancelada
export function profsDoPaciente(db, pac) {
  return db.q(`SELECT DISTINCT professional_id id FROM (SELECT professional_id FROM patient_professional_relationships WHERE patient_id=? AND status='ativo'
    UNION SELECT professional_id FROM appointments WHERE patient_id=? AND status<>'cancelada')`, pac, pac).map(r => r.id);
}
const podeConversar = (db, prof, pac) => db.vinculado(prof, pac) || db.temAgendamento(prof, pac);

const msgPub = (m, eu) => ({ id: m.id, minha: m.sender === eu, texto: m.text || "", foto: Boolean(m.photo_mime), em: m.created_at, lida: m.read_at || null });

function conversa(db, pac, prof, eu) {
  return db.q("SELECT id, sender, text, photo_mime, created_at, read_at FROM chat_messages WHERE patient_id=? AND professional_id=? ORDER BY created_at DESC LIMIT 200", pac, prof)
    .reverse().map(m => msgPub(m, eu));
}
function enviar(db, u, pac, prof, b, falha) {
  const eu = u.role === "patient" ? "patient" : "professional";
  db.limite(`chat:${u.id}`, eu === "patient" ? 120 : 400, 24 * 3600e3);
  const texto = txt(b.texto, TEXTO_MAX);
  if (!texto && !b.temFoto) falha("dados_invalidos", 400, "Escreva uma mensagem ou anexe uma foto.");
  const id = crypto.randomUUID(), t = agora();
  // avisa o destinatário só na primeira mensagem não lida (evita uma notificação por mensagem)
  const jaAvisado = db.um("SELECT 1 FROM chat_messages WHERE patient_id=? AND professional_id=? AND sender=? AND read_at IS NULL", pac, prof, eu);
  db.run("INSERT INTO chat_messages(id,patient_id,professional_id,sender,text,created_at) VALUES(?,?,?,?,?,?)", id, pac, prof, eu, texto || null, t);
  if (!jaAvisado) {
    if (eu === "patient") db.notificar(prof, "Nova mensagem no chat", db.nomePaciente(pac), "chat");
    else db.notificar(pac, "Nova mensagem", `${db.prof(prof)?.nome || "Seu profissional"} respondeu no chat`, "chat");
  }
  db.audit(u, "chat_mensagem_enviada", { tipo: "chat", id, paciente: pac });
  return { ok: true, id, em: t };
}

// foto de uma mensagem: lê só quem participa da conversa
export function fotoChat(db, u, id, falha) {
  const m = isId(id) ? db.um("SELECT patient_id, professional_id, photo_mime, photo FROM chat_messages WHERE id=?", id) : null;
  if (!m || !m.photo_mime) return new Response("", { status: 404, headers: { "cache-control": "no-store" } });
  if (!(u.role === "patient" && m.patient_id === u.id) && !(u.role === "professional" && m.professional_id === u.id)) falha("proibido", 403);
  return new Response(new Uint8Array(m.photo), { headers: { "content-type": m.photo_mime, "cache-control": "private, max-age=600", "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "same-origin" } });
}
export async function salvarFotoChat(db, u, id, request, falha) {
  const m = isId(id) ? db.um("SELECT id, patient_id, professional_id, sender, photo_mime FROM chat_messages WHERE id=?", id) : null;
  const dono = m && ((u.role === "patient" && m.sender === "patient" && m.patient_id === u.id) || (u.role === "professional" && m.sender === "professional" && m.professional_id === u.id));
  if (!dono || m.photo_mime) falha("proibido", 403);
  db.limite("chatfoto:" + u.id, 40, 60 * 60e3);
  const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) falha("dados_invalidos", 415, "Envie uma imagem JPG, PNG ou WEBP.");
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length || buf.length > FOTO_MAX) falha("dados_invalidos", 413, "Imagem vazia ou grande demais.");
  if (!imagemValida(buf, mime)) falha("dados_invalidos", 415, "O arquivo não é uma imagem válida.");
  db.run("UPDATE chat_messages SET photo_mime=?, photo=? WHERE id=?", mime, buf, m.id);
  db.audit(u, "chat_foto_enviada", { tipo: "chat", id: m.id, paciente: m.patient_id });
  return { ok: true };
}
export function imagemValida(buf, mime) {
  const s = [...buf.slice(0, 12)], asc = (i, j) => String.fromCharCode(...s.slice(i, j));
  return Boolean({ "image/jpeg": s[0] === 0xFF && s[1] === 0xD8 && s[2] === 0xFF, "image/png": s[0] === 0x89 && asc(1, 4) === "PNG", "image/webp": asc(0, 4) === "RIFF" && asc(8, 12) === "WEBP" }[mime]);
}

// lista de compras: { plano, marcados: { chave: true }, extras: [{ id, nome, cat, feito }] }
function lerCompras(db, pac) {
  const r = db.um("SELECT v FROM patient_app_state WHERE patient_id=? AND k='compras'", pac);
  try { return r ? JSON.parse(r.v) : { plano: null, marcados: {}, extras: [] }; } catch { return { plano: null, marcados: {}, extras: [] }; }
}
function limparCompras(b) {
  const marcados = {};
  for (const [k, v] of Object.entries(b?.marcados || {}).slice(0, 300)) if (v === true && /^[\p{L}\p{N} .,/()%-]{1,80}$/u.test(k)) marcados[k] = true;
  const extras = (Array.isArray(b?.extras) ? b.extras : []).slice(0, 80).map(x => ({ id: /^[a-z0-9]{4,16}$/.test(x?.id) ? x.id : Math.random().toString(36).slice(2, 10),
    nome: txt(x?.nome, 80), cat: CATEGORIAS_COMPRA.includes(x?.cat) ? x.cat : "mercearia", feito: x?.feito === true })).filter(x => x.nome);
  return { plano: isId(b?.plano) ? b.plano : null, marcados, extras };
}

// ------------------------------------------------------------------ PACIENTE
export function appPaciente(db, u, rota, met, b, falha) {
  const pac = u.id;
  if (rota === "/paciente/chat" && met === "GET") {
    const conversas = profsDoPaciente(db, pac).map(pid => db.prof(pid)).filter(Boolean).map(p => {
      const ult = db.um("SELECT sender, text, photo_mime, created_at, read_at FROM chat_messages WHERE patient_id=? AND professional_id=? ORDER BY created_at DESC LIMIT 1", pac, p.id);
      const nao = db.um("SELECT COUNT(*) n FROM chat_messages WHERE patient_id=? AND professional_id=? AND sender='professional' AND read_at IS NULL", pac, p.id).n;
      return { id: p.id, nome: p.nome, especialidade: p.especialidade, foto: p.foto, naoLidas: nao,
        ultima: ult ? { minha: ult.sender === "patient", texto: ult.text || (ult.photo_mime ? "Foto" : ""), em: ult.created_at, lida: ult.read_at } : null };
    }).sort((a, b) => String(b.ultima?.em || "").localeCompare(String(a.ultima?.em || "")));
    return { conversas, naoLidas: conversas.reduce((t, c) => t + c.naoLidas, 0) };
  }
  const mc = rota.match(/^\/paciente\/chat\/([^/]+)$/);
  if (mc && (met === "GET" || met === "POST")) {
    const prof = mc[1];
    if (!isId(prof) || !db.prof(prof) || !profsDoPaciente(db, pac).includes(prof)) falha("proibido", 403, "Você pode conversar com os profissionais que atendem você.");
    if (met === "POST") return enviar(db, u, pac, prof, b, falha);
    db.run("UPDATE chat_messages SET read_at=? WHERE patient_id=? AND professional_id=? AND sender='professional' AND read_at IS NULL", agora(), pac, prof);
    const p = db.prof(prof);
    return { profissional: { id: p.id, nome: p.nome, especialidade: p.especialidade, foto: p.foto }, mensagens: conversa(db, pac, prof, "patient") };
  }
  if (rota === "/paciente/compras" && met === "GET") return { compras: lerCompras(db, pac) };
  if (rota === "/paciente/compras" && met === "PUT") {
    db.limite("compras:" + pac, 600, 24 * 3600e3);
    const c = limparCompras(b);
    const json = JSON.stringify(c); if (json.length > 20000) falha("dados_invalidos", 413);
    db.run("INSERT OR REPLACE INTO patient_app_state(patient_id,k,v,updated_at) VALUES(?,?,?,?)", pac, "compras", json, agora());
    return { ok: true, compras: c };
  }
  return undefined;
}

// ------------------------------------------------------------------ PROFISSIONAL
export function appProfissional(db, u, rota, met, b, falha) {
  if (rota === "/prof/chat" && met === "GET") {
    const conversas = db.q(`SELECT patient_id, MAX(created_at) em, SUM(CASE WHEN sender='patient' AND read_at IS NULL THEN 1 ELSE 0 END) nao
      FROM chat_messages WHERE professional_id=? GROUP BY patient_id ORDER BY em DESC LIMIT 200`, u.id).map(r => {
      const ult = db.um("SELECT sender, text, photo_mime, created_at, read_at FROM chat_messages WHERE patient_id=? AND professional_id=? ORDER BY created_at DESC LIMIT 1", r.patient_id, u.id);
      return { id: r.patient_id, nome: db.nomePaciente(r.patient_id), foto: db.temFoto ? db.temFoto(r.patient_id) : null, naoLidas: r.nao,
        ultima: { minha: ult.sender === "professional", texto: ult.text || (ult.photo_mime ? "Foto" : ""), em: ult.created_at, lida: ult.read_at } };
    });
    return { conversas, naoLidas: conversas.reduce((t, c) => t + c.naoLidas, 0) };
  }
  const mc = rota.match(/^\/prof\/chat\/([^/]+)$/);
  if (mc && (met === "GET" || met === "POST")) {
    const pac = mc[1];
    if (!isId(pac) || !db.um("SELECT 1 FROM patient_profiles WHERE user_id=?", pac) || !podeConversar(db, u.id, pac)) {
      db.audit(u, "chat_acesso_negado", { tipo: "chat", id: isId(pac) ? pac : null, resultado: "negado" });
      falha("proibido", 403, "O chat fica disponível com pacientes que você atende.");
    }
    if (met === "POST") return enviar(db, u, pac, u.id, b, falha);
    const lidas = db.um("SELECT COUNT(*) n FROM chat_messages WHERE patient_id=? AND professional_id=? AND sender='patient' AND read_at IS NULL", pac, u.id).n;
    if (lidas) db.run("UPDATE chat_messages SET read_at=? WHERE patient_id=? AND professional_id=? AND sender='patient' AND read_at IS NULL", agora(), pac, u.id);
    db.audit(u, "chat_visualizado", { tipo: "chat", id: pac, paciente: pac });
    return { paciente: { id: pac, nome: db.nomePaciente(pac) }, mensagens: conversa(db, pac, u.id, "professional") };
  }
  return undefined;
}

// exportação LGPD: as conversas do paciente, sem as fotos
export const chatParaExportar = (db, pac) => db.q("SELECT professional_id, sender, text, photo_mime, created_at, read_at FROM chat_messages WHERE patient_id=? ORDER BY created_at", pac)
  .map(m => ({ profissional: db.prof(m.professional_id)?.nome || "", de: m.sender === "patient" ? "paciente" : "profissional", texto: m.text || "", foto: Boolean(m.photo_mime), em: m.created_at, lida: m.read_at }));
