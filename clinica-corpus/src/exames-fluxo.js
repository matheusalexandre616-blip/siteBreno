// ============================================================================
// CORPUS CONNECT · Central de exames: o caminho de cada pedido de exames
// solicitado → coleta agendada → coletado → laudo enviado → em análise → resultados lançados → concluído
// O pedido continua sendo o item "pedido_exames" do profissional (nutrition_items). Aqui fica só o
// andamento (tabela exam_flow) e os laudos que o PACIENTE envia (documents + exam_uploads), para que a
// edição do pedido pelo profissional nunca apague o que o paciente informou, e vice-versa.
// Isolamento: o paciente só mexe em pedidos LIBERADOS a ele; o profissional só vê os pedidos dele e os
// laudos enviados para esses pedidos.
// ============================================================================

import { emitirPedido, assinaturaDoPedido } from "./documento-emitido.js";

export const SCHEMA_EXAMES = `
CREATE TABLE IF NOT EXISTS exam_flow(
  item_id TEXT PRIMARY KEY REFERENCES nutrition_items(id) ON DELETE CASCADE,
  status TEXT NOT NULL, collect_date TEXT, lab TEXT, events TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS exam_uploads(
  document_id TEXT PRIMARY KEY REFERENCES documents(id),
  item_id TEXT NOT NULL REFERENCES nutrition_items(id), patient_id TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_exam_uploads_item ON exam_uploads(item_id)`;

export const ETAPAS = [
  ["solicitado", "Solicitado"], ["agendado", "Coleta agendada"], ["coletado", "Coletado"], ["laudo", "Laudo enviado"],
  ["analise", "Em análise"], ["resultados", "Resultados lançados"], ["concluido", "Concluído"]
];
const ORDEM = Object.fromEntries(ETAPAS.map(([k], i) => [k, i]));
const ROT = Object.fromEntries(ETAPAS);
const agora = () => new Date().toISOString();
const hojeBR = (d = 0) => new Date(Date.now() - 3 * 3600e3 + d * 864e5).toISOString().slice(0, 10);
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const dataOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !Number.isNaN(Date.parse(s + "T12:00:00Z"));
const LAUDO_TIPOS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const LAUDO_MAX = 8 * 1024 * 1024, CHUNK = 1024 * 1024;

function fluxo(db, item) {
  const f = db.um("SELECT * FROM exam_flow WHERE item_id=?", item.id);
  if (f) return { status: f.status, coleta: f.collect_date || "", laboratorio: f.lab || "", eventos: JSON.parse(f.events || "[]"), em: f.updated_at };
  return { status: "solicitado", coleta: "", laboratorio: "", eventos: [], em: item.updated_at };
}
function gravar(db, itemId, f, evento, quando = agora()) {
  db._fila = true; // agenda o alarme dos lembretes
  const ev = [...(f.eventos || []), ...[].concat(evento).map(e => ({ ...e, em: quando }))].slice(-60);
  db.run("INSERT INTO exam_flow(item_id,status,collect_date,lab,events,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(item_id) DO UPDATE SET status=excluded.status, collect_date=excluded.collect_date, lab=excluded.lab, events=excluded.events, updated_at=excluded.updated_at",
    itemId, f.status, f.coleta || null, f.laboratorio || null, JSON.stringify(ev), quando);
}
function laudos(db, itemId) {
  return db.q("SELECT d.id, d.title, d.mime, d.size, d.created_at FROM exam_uploads e JOIN documents d ON d.id=e.document_id WHERE e.item_id=? AND d.removed_at IS NULL ORDER BY d.created_at", itemId)
    .map(d => ({ id: d.id, titulo: d.title, tipo: LAUDO_TIPOS[d.mime], tamanho: d.size, data: d.created_at }));
}
// ------------------------------------------------------------ avaliações do consultório
// O pedido pode incluir avaliações feitas no consultório. Cada uma conta como feita quando o
// profissional registra a ferramenta correspondente na ficha (a partir da data do pedido), ou quando
// ele marca à mão (feita fora do sistema) ou dispensa. Nada aqui altera a ferramenta registrada.
export const AVALIACOES = { antropometria: "Antropometria", bioimpedancia: "Bioimpedância", recordatorio: "Recordatório alimentar", questionario: "Questionário", fotos: "Fotos de acompanhamento" };
const FERRAMENTA = { antropometria: "avaliacao", bioimpedancia: "avaliacao", fotos: "avaliacao", recordatorio: "recordatorio", questionario: "questionario" };
const preenchido = v => v !== null && v !== undefined && v !== "";
function atende(k, i, desde) {
  const d = i.c;
  if (k === "antropometria") return i.kind === "avaliacao" && Object.entries(d.medidas || {}).some(([m, v]) => !m.startsWith("bio_") && preenchido(v));
  if (k === "bioimpedancia") return i.kind === "avaliacao" && Object.entries(d.medidas || {}).some(([m, v]) => m.startsWith("bio_") && preenchido(v));
  if (k === "fotos") return i.kind === "avaliacao" && Object.values(d.fotos || {}).some(Boolean);
  if (k === "recordatorio") return i.kind === "recordatorio";
  if (k === "questionario") return i.kind === "anamnese" || (i.kind === "questionario" && String(d.respondidoEm || "").slice(0, 10) >= desde);
  return false;
}
function avaliacoes(db, r, c, f) {
  const pedidas = [...new Set((c.avaliacoes || []).filter(k => AVALIACOES[k]))];
  if (!pedidas.length || !r.patient_id) return [];
  const itens = db.q("SELECT id, kind, date, data FROM nutrition_items WHERE professional_id=? AND patient_id=? AND kind IN ('avaliacao','recordatorio','questionario','anamnese') AND removed_at IS NULL AND (date>=? OR kind='questionario') ORDER BY date DESC, updated_at DESC LIMIT 200",
    r.professional_id, r.patient_id, r.date || "").map(i => ({ ...i, c: JSON.parse(i.data || "{}") }));
  const manual = {};
  for (const e of f.eventos) if (e.acao === "aval" && AVALIACOES[e.chave]) manual[e.chave] = { valor: e.valor, em: e.em };
  return pedidas.map(k => {
    const it = itens.find(i => atende(k, i, r.date || ""));
    const m = manual[k];
    const status = it ? "feito" : m?.valor === "feito" ? "feito" : m?.valor === "dispensado" ? "dispensado" : "pendente";
    return { chave: k, rotulo: AVALIACOES[k], status, data: it ? (it.kind === "questionario" ? String(it.c.respondidoEm).slice(0, 10) : it.date) : status !== "pendente" ? String(m.em).slice(0, 10) : null,
      itemId: it?.id || null, ferramenta: it?.kind || FERRAMENTA[k], manual: !it && status !== "pendente" };
  });
}
const semExamesDeLab = c => !(c.exames || []).length && !String(c.outros || "").trim();

// chamado depois que o profissional registra uma ferramenta, ou que o paciente responde um questionário:
// anota no andamento a avaliação que ficou pronta e, se o pedido só tinha avaliações, avança para resultados
export function avaliacoesDoPaciente(db, profId, pacId, quem = "profissional") {
  if (!isId(profId) || !isId(pacId)) return;
  for (const r of db.q("SELECT * FROM nutrition_items WHERE professional_id=? AND patient_id=? AND kind='pedido_exames' AND removed_at IS NULL", profId, pacId)) {
    const c = JSON.parse(r.data || "{}"), f = fluxo(db, r);
    if (f.status === "concluido" || !(c.avaliacoes || []).length) continue;
    const avs = avaliacoes(db, r, c, f), ja = new Set(f.eventos.filter(e => e.acao === "aval_ok").map(e => e.chave));
    const novos = avs.filter(a => a.status === "feito" && !a.manual && !ja.has(a.chave))
      .map(a => ({ quem, acao: "aval_ok", chave: a.chave, texto: `${a.rotulo} registrada` }));
    const pronto = avs.every(a => a.status !== "pendente") && semExamesDeLab(c) && ORDEM[f.status] < ORDEM.resultados;
    if (!novos.length && !pronto) continue;
    if (pronto) novos.push({ quem: "sistema", acao: "resultados", texto: "Todas as avaliações do pedido foram registradas" });
    gravar(db, r.id, { ...f, status: pronto ? "resultados" : f.status }, novos);
  }
}

const pub = (db, r, extra = {}) => {
  const c = JSON.parse(r.data || "{}"), f = fluxo(db, r);
  return { id: r.id, titulo: r.title, data: r.date, liberado: Boolean(r.released), conteudo: c, fluxo: { ...f, rotulo: ROT[f.status] }, laudos: laudos(db, r.id), avaliacoes: avaliacoes(db, r, c, f), ...extra };
};

// o profissional pode abrir o laudo que o paciente enviou para um pedido dele
export function laudoDoProfissional(db, u, doc) {
  return Boolean(doc && u.role === "professional" && db.um("SELECT 1 FROM exam_uploads e JOIN nutrition_items n ON n.id=e.item_id WHERE e.document_id=? AND n.professional_id=?", doc.id, u.id));
}

// chamado quando o profissional salva "Resultados de exames" ligado a um pedido
export function resultadosDoPedido(db, u, pedidoId) {
  if (!isId(pedidoId)) return;
  const r = db.um("SELECT * FROM nutrition_items WHERE id=? AND professional_id=? AND kind='pedido_exames' AND removed_at IS NULL", pedidoId, u.id);
  if (!r) return;
  const f = fluxo(db, r);
  if (ORDEM[f.status] >= ORDEM.resultados) return;
  gravar(db, r.id, { ...f, status: "resultados" }, { quem: "profissional", acao: "resultados", texto: "Resultados lançados na ficha" });
  if (r.released) db.notificar(r.patient_id, "Seus exames foram analisados", `${db.prof(u.id)?.nome || "Profissional"} lançou os resultados.`, "exames");
}

export async function examesApi(db, u, rota, met, b, request, falha) {
  db._fila = true; // garante o alarme dos lembretes diários
  // ------------------------------------------------------------ paciente
  if (u.role === "patient") {
    const id = u.id;
    if (rota === "/paciente/exames" && met === "GET") {
      const pedidos = db.q("SELECT * FROM nutrition_items WHERE patient_id=? AND kind='pedido_exames' AND released=1 AND removed_at IS NULL ORDER BY date DESC, updated_at DESC", id)
        .map(r => { const p = db.prof(r.professional_id), x = pub(db, r, { profissional: p?.nome || "", registro: p?.registro || "" });
          x.avaliacoes = x.avaliacoes.map(({ chave, rotulo, status, data }) => ({ chave, rotulo, status, data }));
          x.fluxo.eventos = x.fluxo.eventos.filter(e => e.quem !== "sistema" || e.acao !== "lembrete"); return x; });
      const liberados = kind => db.q("SELECT * FROM nutrition_items WHERE patient_id=? AND kind=? AND released=1 AND removed_at IS NULL ORDER BY date DESC", id, kind)
        .map(r => ({ id: r.id, titulo: r.title, data: r.date, conteudo: JSON.parse(r.data || "{}"), profissional: db.prof(r.professional_id)?.nome || "" }));
      return { pedidos, resumos: liberados("resumo_exames"), resultados: liberados("exames") };
    }
    const m = rota.match(/^\/paciente\/exames\/([^/]+)\/(etapa|laudo|emitir|assinatura)$/);
    if (!m) return undefined;
    const r = isId(m[1]) ? db.um("SELECT * FROM nutrition_items WHERE id=? AND patient_id=? AND kind='pedido_exames' AND released=1 AND removed_at IS NULL", m[1], id) : null;
    if (!r) falha("nao_encontrado", 404);
    if (m[2] === "emitir" && met === "POST") { db.limite("emitir:" + id, 60, 24 * 3600e3); return emitirPedido(db, u, r); }
    if (m[2] === "assinatura" && met === "GET") return assinaturaDoPedido(db, r) || falha("nao_encontrado", 404);
    const f = fluxo(db, r);
    if (m[2] === "etapa" && met === "POST") {
      db.limite("exame_etapa:" + id, 60, 24 * 3600e3);
      if (ORDEM[f.status] >= ORDEM.analise) falha("dados_invalidos", 400, "Este pedido já está com o profissional.");
      const acao = String(b.acao || ""), data = txt(b.data, 10), lab = txt(b.laboratorio, 80);
      if (acao === "agendar") {
        if (!dataOk(data) || data < hojeBR(-1) || data > hojeBR(180)) falha("dados_invalidos", 400, "Escolha a data da coleta.");
        gravar(db, r.id, { ...f, status: ORDEM[f.status] > ORDEM.agendado ? f.status : "agendado", coleta: data, laboratorio: lab || f.laboratorio }, { quem: "paciente", acao, texto: `Coleta marcada para ${data}${lab ? " · " + lab : ""}` });
      } else if (acao === "coletei") {
        if (!dataOk(data) || data > hojeBR() || data < hojeBR(-120)) falha("dados_invalidos", 400, "Informe quando fez a coleta.");
        gravar(db, r.id, { ...f, status: ORDEM[f.status] > ORDEM.coletado ? f.status : "coletado", coleta: data, laboratorio: lab || f.laboratorio }, { quem: "paciente", acao, texto: `Coleta feita em ${data}${lab ? " · " + lab : ""}` });
        db.notificar(r.professional_id, "Exames coletados", `${db.nomePaciente(id)} fez a coleta de ${r.title}`, "exames");
      } else falha("dados_invalidos", 400);
      db.audit(u, "exame_" + acao, { tipo: "pedido_exames", id: r.id, paciente: id });
      return { ok: true };
    }
    if (m[2] === "laudo" && met === "PUT") {
      db.limite("exame_laudo:" + id, 20, 24 * 3600e3);
      if ((db.um("SELECT COUNT(*) n FROM exam_uploads WHERE item_id=?", r.id)?.n || 0) >= 10) falha("dados_invalidos", 400, "Limite de 10 arquivos por pedido.");
      const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!LAUDO_TIPOS[mime]) falha("dados_invalidos", 415, "Envie o laudo em PDF, JPG, PNG ou WEBP.");
      if (Number(request.headers.get("content-length") || 0) > LAUDO_MAX) falha("dados_invalidos", 413, "Arquivo acima de 8 MB.");
      const buf = new Uint8Array(await request.arrayBuffer());
      if (!buf.length || buf.length > LAUDO_MAX) falha("dados_invalidos", 413, "Arquivo vazio ou acima de 8 MB.");
      const s = [...buf.slice(0, 12)], asc = (i, j) => String.fromCharCode(...s.slice(i, j));
      const ok = { "application/pdf": asc(0, 5) === "%PDF-", "image/jpeg": s[0] === 0xFF && s[1] === 0xD8 && s[2] === 0xFF, "image/png": s[0] === 0x89 && asc(1, 4) === "PNG", "image/webp": asc(0, 4) === "RIFF" && asc(8, 12) === "WEBP" }[mime];
      if (!ok) { db.audit(u, "upload_rejeitado", { paciente: id, resultado: "negado" }); falha("dados_invalidos", 415, "O conteúdo do arquivo não corresponde ao tipo informado."); }
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(x => x.toString(16).padStart(2, "0")).join("");
      const doc = crypto.randomUUID(), titulo = `Laudo · ${r.title}`.slice(0, 120);
      db.run("INSERT INTO documents(id,patient_id,uploaded_by,encounter_id,title,filename,mime,size,sha256,visibility,created_at,removed_at,category) VALUES(?,?,?,NULL,?,?,?,?,?,'paciente',?,NULL,'exames')",
        doc, id, id, titulo, "laudo." + LAUDO_TIPOS[mime], mime, buf.length, hash, agora());
      for (let i = 0, k = 0; i < buf.length; i += CHUNK, k++) db.run("INSERT INTO document_chunks VALUES(?,?,?)", doc, k, buf.slice(i, i + CHUNK));
      db.run("INSERT INTO exam_uploads(document_id,item_id,patient_id,created_at) VALUES(?,?,?,?)", doc, r.id, id, agora());
      gravar(db, r.id, { ...f, status: ORDEM[f.status] > ORDEM.laudo ? f.status : "laudo" }, { quem: "paciente", acao: "laudo", texto: "Laudo enviado" });
      db.notificar(r.professional_id, "Laudo recebido", `${db.nomePaciente(id)} enviou o laudo de ${r.title}`, "exames");
      db.audit(u, "exame_laudo_enviado", { tipo: "document", id: doc, paciente: id });
      return { ok: true, id: doc };
    }
    return undefined;
  }
  // ------------------------------------------------------------ profissional
  if (u.role !== "professional") return undefined;
  if (rota === "/prof/exames/central" && met === "GET") {
    const lista = db.q("SELECT * FROM nutrition_items WHERE professional_id=? AND kind='pedido_exames' AND patient_id IS NOT NULL AND removed_at IS NULL ORDER BY updated_at DESC LIMIT 400", u.id)
      .map(r => pub(db, r, { paciente: db.nomePaciente(r.patient_id) || "", pacienteId: r.patient_id }));
    db.audit(u, "central_exames_visualizada", { tipo: "pedido_exames" });
    return { pedidos: lista, etapas: ETAPAS };
  }
  const mp = rota.match(/^\/prof\/exames\/paciente\/([^/]+)$/);
  if (mp && met === "GET") {
    db.acessoPaciente(u, mp[1]);
    return { pedidos: db.q("SELECT * FROM nutrition_items WHERE professional_id=? AND patient_id=? AND kind='pedido_exames' AND removed_at IS NULL ORDER BY date DESC", u.id, mp[1]).map(r => pub(db, r)), etapas: ETAPAS };
  }
  const me = rota.match(/^\/prof\/exames\/([^/]+)\/emitir$/);
  if (me && met === "POST") {
    const r = isId(me[1]) ? db.um("SELECT * FROM nutrition_items WHERE id=? AND professional_id=? AND kind='pedido_exames' AND patient_id IS NOT NULL AND removed_at IS NULL", me[1], u.id) : null;
    if (!r) falha("proibido", 403);
    db.acessoPaciente(u, r.patient_id);
    db.limite("emitir:" + u.id, 300, 24 * 3600e3);
    return emitirPedido(db, u, r);
  }
  const ma = rota.match(/^\/prof\/exames\/([^/]+)\/avaliacao$/);
  if (ma && met === "POST") {
    const r = isId(ma[1]) ? db.um("SELECT * FROM nutrition_items WHERE id=? AND professional_id=? AND kind='pedido_exames' AND removed_at IS NULL", ma[1], u.id) : null;
    if (!r) falha("proibido", 403);
    db.acessoPaciente(u, r.patient_id);
    const chave = String(b.chave || ""), valor = String(b.valor || ""), c = JSON.parse(r.data || "{}");
    if (!AVALIACOES[chave] || !(c.avaliacoes || []).includes(chave) || !["feito", "dispensado", "pendente"].includes(valor)) falha("dados_invalidos", 400);
    const f = fluxo(db, r), nota = txt(b.nota, 200);
    const texto = { feito: `${AVALIACOES[chave]} feita fora do sistema`, dispensado: `${AVALIACOES[chave]} dispensada`, pendente: `${AVALIACOES[chave]} volta a ficar pendente` }[valor] + (nota ? " · " + nota : "");
    gravar(db, r.id, f, { quem: "profissional", acao: "aval", chave, valor, texto });
    avaliacoesDoPaciente(db, u.id, r.patient_id);
    db.audit(u, "exame_avaliacao", { tipo: "pedido_exames", id: r.id, paciente: r.patient_id });
    return { ok: true };
  }
  const m = rota.match(/^\/prof\/exames\/([^/]+)\/etapa$/);
  if (m && met === "POST") {
    const r = isId(m[1]) ? db.um("SELECT * FROM nutrition_items WHERE id=? AND professional_id=? AND kind='pedido_exames' AND removed_at IS NULL", m[1], u.id) : null;
    if (!r) falha("proibido", 403);
    db.acessoPaciente(u, r.patient_id);
    const acao = String(b.status || "");
    if (!(acao in ORDEM)) falha("dados_invalidos", 400);
    const f = fluxo(db, r), nota = txt(b.nota, 300);
    gravar(db, r.id, { ...f, status: acao }, { quem: "profissional", acao, texto: `${ROT[acao]}${nota ? " · " + nota : ""}` });
    if (acao === "concluido" && r.released) db.notificar(r.patient_id, "Exames concluídos", `${db.prof(u.id)?.nome || "Profissional"} concluiu a análise de ${r.title}.`, "exames");
    db.audit(u, "exame_etapa", { tipo: "pedido_exames", id: r.id, paciente: r.patient_id });
    return { ok: true };
  }
  return undefined;
}

// ------------------------------------------------------------ lembretes (uma vez por dia, pelo alarme)
// Avisos dentro do portal, sem mensagem externa: exame parado há dias, coleta que passou, laudo pendente.
const DIA = 864e5;
const ABERTOS = "('solicitado','agendado','coletado','laudo')";
export function proximoLembreteExames(db) {
  if (!db.um(`SELECT 1 FROM nutrition_items n LEFT JOIN exam_flow f ON f.item_id=n.id WHERE n.kind='pedido_exames' AND n.released=1 AND n.removed_at IS NULL AND COALESCE(f.status,'solicitado') IN ${ABERTOS}`)) return null;
  return Number(db.cfg("exames_lembrete_ultima", 0)) + DIA;
}
export function lembretesExames(db, agoraMs = Date.now()) {
  const prox = proximoLembreteExames(db);
  if (prox == null || prox > agoraMs) return 0;
  db.run("INSERT OR REPLACE INTO settings VALUES('exames_lembrete_ultima', ?)", JSON.stringify(agoraMs));
  let n = 0;
  const hojeS = new Date(agoraMs - 3 * 3600e3).toISOString().slice(0, 10);
  for (const r of db.q(`SELECT n.* FROM nutrition_items n LEFT JOIN exam_flow f ON f.item_id=n.id WHERE n.kind='pedido_exames' AND n.released=1 AND n.removed_at IS NULL AND COALESCE(f.status,'solicitado') IN ${ABERTOS}`)) {
    const f = fluxo(db, r);
    const reais = f.eventos.filter(e => e.acao !== "lembrete"), ultLemb = f.eventos.filter(e => e.acao === "lembrete").pop();
    if (ultLemb && agoraMs - Date.parse(ultLemb.em) < 5 * DIA) continue;
    const desde = Date.parse(reais.length ? reais[reais.length - 1].em : r.updated_at), dias = (agoraMs - desde) / DIA;
    let aviso = null;
    if (f.status === "solicitado" && dias >= 7) aviso = [r.patient_id, "Seus exames estão esperando", `${r.title}: veja o preparo e marque a data da coleta em Meus exames.`, "Lembrete ao paciente: exames ainda não marcados"];
    else if (f.status === "agendado" && f.coleta && f.coleta < hojeS) aviso = [r.patient_id, "Já fez a coleta?", `${r.title}: marque a coleta em Meus exames e envie o laudo quando ficar pronto.`, "Lembrete ao paciente: data da coleta passou"];
    else if (f.status === "coletado" && dias >= 4) aviso = [r.patient_id, "Envie o laudo dos seus exames", `${r.title}: quando o laboratório liberar, envie o PDF ou uma foto em Meus exames.`, "Lembrete ao paciente: laudo ainda não enviado"];
    else if (f.status === "laudo" && dias >= 3) aviso = [r.professional_id, "Laudo aguardando análise", `${db.nomePaciente(r.patient_id) || "Paciente"} · ${r.title}`, "Lembrete a você: laudo aguardando análise"];
    if (!aviso) continue;
    db.notificar(aviso[0], aviso[1], aviso[2], "exames");
    gravar(db, r.id, f, { quem: "sistema", acao: "lembrete", texto: aviso[3] }, new Date(agoraMs).toISOString());
    n++;
  }
  return n;
}
