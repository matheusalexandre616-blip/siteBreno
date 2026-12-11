// ============================================================================
// CORPUS CONNECT · Pedido de exames emitido: assinatura do profissional e código de verificação
// Ao imprimir ou salvar o pedido em PDF, o sistema registra uma emissão com um código aleatório
// (10 caracteres). Qualquer pessoa com o documento em mãos (laboratório, paciente) confere em
// /clinica/validar/ se o pedido foi mesmo emitido pela clínica, por quem e com quais exames.
// A página pública mostra só as iniciais do paciente. Não é assinatura digital ICP-Brasil: é uma
// conferência de autenticidade do documento emitido pelo sistema.
// A imagem da assinatura fica no banco, só o próprio profissional troca, e só sai em pedidos dele.
// ============================================================================

export const SCHEMA_EMISSAO = `
CREATE TABLE IF NOT EXISTS prof_signatures(
  user_id TEXT PRIMARY KEY REFERENCES users(id), mime TEXT NOT NULL, data BLOB NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS doc_emissions(
  code TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES nutrition_items(id), professional_id TEXT NOT NULL,
  patient_id TEXT NOT NULL, hash TEXT NOT NULL, snapshot TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT);
CREATE INDEX IF NOT EXISTS ix_doc_emissions_item ON doc_emissions(item_id)`;

const AVS = { antropometria: "Antropometria", bioimpedancia: "Bioimpedância", recordatorio: "Recordatório alimentar", questionario: "Questionário", fotos: "Fotos de acompanhamento" };
const agora = () => new Date().toISOString();
const ALFA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // sem 0, 1, I, L, O (evita confusão na digitação)
const ASS_TIPOS = { "image/png": "png", "image/jpeg": "jpg" }, ASS_MAX = 300 * 1024;
const novoCodigo = () => { const b = crypto.getRandomValues(new Uint8Array(10)); return [...b].map(x => ALFA[x % ALFA.length]).join(""); };
export const formatarCodigo = c => `${c.slice(0, 5)}-${c.slice(5)}`;
const limparCodigo = s => String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 10);
const iniciais = nome => String(nome || "").split(/\s+/).filter(p => p.length > 2 || /^[A-ZÀ-Ú]/.test(p)).filter(p => !/^(da|de|do|das|dos|e)$/i.test(p)).map(p => p[0].toUpperCase() + ".").join(" ");
async function sha256(s) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, "0")).join(""); }

// o que vai no documento (e no registro da emissão): só o conteúdo do pedido, sem andamento
function retrato(r) {
  const c = JSON.parse(r.data || "{}");
  return { titulo: r.title, data: r.date, exames: (c.exames || []).slice(0, 80), outros: String(c.outros || "").split("\n").map(x => x.trim()).filter(Boolean).slice(0, 40),
    avaliacoes: (c.avaliacoes || []).slice(0, 10), justificativa: String(c.justificativa || "").slice(0, 2000), jejum: c.jejum || "", prazo: c.prazo || "" };
}

// emite (ou reaproveita, se o conteúdo não mudou) o código do pedido
export async function emitirPedido(db, u, r) {
  const snap = retrato(r), hash = await sha256(JSON.stringify(snap) + "|" + r.patient_id + "|" + r.professional_id);
  let e = db.um("SELECT * FROM doc_emissions WHERE item_id=? AND hash=? AND revoked_at IS NULL", r.id, hash);
  if (!e) {
    let code; do code = novoCodigo(); while (db.um("SELECT 1 FROM doc_emissions WHERE code=?", code));
    db.run("INSERT INTO doc_emissions(code,item_id,professional_id,patient_id,hash,snapshot,created_by,created_at,revoked_at) VALUES(?,?,?,?,?,?,?,?,NULL)",
      code, r.id, r.professional_id, r.patient_id, hash, JSON.stringify(snap), u.id, agora());
    e = db.um("SELECT * FROM doc_emissions WHERE code=?", code);
    db.audit(u, "pedido_emitido", { tipo: "pedido_exames", id: r.id, paciente: r.patient_id });
  }
  const pac = db.um("SELECT full_name, birth_date FROM patient_profiles WHERE user_id=?", r.patient_id) || {};
  const p = db.prof(r.professional_id) || {};
  return { codigo: formatarCodigo(e.code), emitidoEm: e.created_at, paciente: { nome: pac.full_name || "", nascimento: pac.birth_date || "" },
    profissional: { nome: p.nome || "", registro: p.registro || "", especialidade: p.especialidade || "" },
    assinatura: Boolean(db.um("SELECT 1 FROM prof_signatures WHERE user_id=?", r.professional_id)) };
}

// conferência pública pelo código
export function validarCodigo(db, codigo) {
  const code = limparCodigo(codigo);
  const e = code.length === 10 ? db.um("SELECT * FROM doc_emissions WHERE code=?", code) : null;
  if (!e) return { valido: false };
  const item = db.um("SELECT removed_at FROM nutrition_items WHERE id=?", e.item_id), s = JSON.parse(e.snapshot), p = db.prof(e.professional_id) || {};
  const novo = db.um("SELECT created_at FROM doc_emissions WHERE item_id=? AND created_at>? AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1", e.item_id, e.created_at);
  return { valido: true, codigo: formatarCodigo(e.code), documento: "Pedido de exames", emitidoEm: e.created_at, dataPedido: s.data,
    situacao: e.revoked_at || item?.removed_at ? "cancelado" : novo ? "substituido" : "vigente",
    profissional: p.nome || "", registro: p.registro || "", especialidade: p.especialidade || "",
    paciente: iniciais(db.nomePaciente(e.patient_id)), exames: [...s.exames, ...s.outros], avaliacoes: (s.avaliacoes || []).map(a => AVS[a] || a) };
}

// imagem da assinatura: o profissional envia a dele; o paciente só recebe a do autor de um pedido liberado a ele
function imagem(a) {
  return new Response(a.data, { headers: { "content-type": a.mime, "cache-control": "private, no-store", "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "same-origin", "x-content-type-options": "nosniff" } });
}
export async function assinaturaApi(db, u, met, request, falha) {
  if (u.role !== "professional") falha("proibido", 403);
  if (met === "GET") { const a = db.um("SELECT mime, data FROM prof_signatures WHERE user_id=?", u.id); if (!a) falha("nao_encontrado", 404); return imagem(a); }
  if (met === "DELETE") { db.run("DELETE FROM prof_signatures WHERE user_id=?", u.id); db.audit(u, "assinatura_removida", { tipo: "user", id: u.id }); return { ok: true }; }
  if (met === "PUT") {
    db.limite("assinatura:" + u.id, 20, 24 * 3600e3);
    const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ASS_TIPOS[mime]) falha("dados_invalidos", 415, "Envie a assinatura em PNG ou JPG.");
    const buf = new Uint8Array(await request.arrayBuffer());
    if (!buf.length || buf.length > ASS_MAX) falha("dados_invalidos", 413, "Imagem acima de 300 KB.");
    const ok = mime === "image/png" ? buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 : buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
    if (!ok) falha("dados_invalidos", 415, "O conteúdo do arquivo não corresponde ao tipo informado.");
    db.run("INSERT OR REPLACE INTO prof_signatures VALUES(?,?,?,?)", u.id, mime, buf, agora());
    db.audit(u, "assinatura_atualizada", { tipo: "user", id: u.id });
    return { ok: true };
  }
  falha("nao_encontrado", 404);
}
export function assinaturaDoPedido(db, r) {
  const a = db.um("SELECT mime, data FROM prof_signatures WHERE user_id=?", r.professional_id);
  return a ? imagem(a) : null;
}
