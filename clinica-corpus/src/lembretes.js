// ============================================================================
// CORPUS CONNECT · Lembretes de refeição e de água (notificações no celular do paciente)
//
// Web Push padrão (RFC 8030/8291/8292): funciona no Android, no computador e no iPhone com o portal
// adicionado à Tela de Início (iOS 16.4 ou mais novo). Sem serviço pago: as chaves VAPID nascem no
// próprio banco na primeira vez e o envio sai do alarme do Durable Object.
// Privacidade: a notificação mostra só o nome da refeição ou "beber água", nunca dados de saúde.
// O paciente liga, desliga e escolhe os horários; cada aparelho inscrito pode ser removido.
// ============================================================================

const enc = new TextEncoder();
const hojeBR = (desloc = 0, base = Date.now()) => new Date(base - 3 * 3600e3 + desloc * 864e5).toISOString().slice(0, 10);
// Brasília (UTC-3, sem horário de verão desde 2019): data + hora locais → instante
const instanteBR = (data, hora) => new Date(`${data}T${hora}:00-03:00`).getTime();
const horaOk = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const uid = () => crypto.randomUUID();
const agora = () => new Date().toISOString();
const b64url = buf => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const deB64url = s => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const junta = (...partes) => { const t = partes.reduce((n, p) => n + p.length, 0), o = new Uint8Array(t); let i = 0; for (const p of partes) { o.set(p, i); i += p.length; } return o; };

const AGUA_PADRAO = { ativo: false, de: "08:00", ate: "20:00", intervalo: 120, metaMl: 2000 };
const JANELA_MS = 15 * 60e3;          // atraso máximo para ainda enviar um lembrete (alarme atrasado)
const MAX_APARELHOS = 5;

export function migrarLembretes(db) {
  db.run(`CREATE TABLE IF NOT EXISTS push_subs(
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL, auth TEXT NOT NULL, device TEXT, created_at TEXT NOT NULL, last_ok TEXT, fails INTEGER NOT NULL DEFAULT 0)`);
  db.run("CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id)");
  db.run("CREATE TABLE IF NOT EXISTS reminder_prefs(user_id TEXT PRIMARY KEY REFERENCES users(id), config TEXT NOT NULL, updated_at TEXT NOT NULL)");
  db.run("CREATE TABLE IF NOT EXISTS reminder_sent(key TEXT PRIMARY KEY, at INTEGER NOT NULL)");
}

// ---------------------------------------------------------------- chaves VAPID (geradas uma vez, guardadas no banco)
async function vapid(db) {
  const r = db.um("SELECT value FROM settings WHERE key='vapid_v1'");
  if (r) { const v = JSON.parse(r.value); return { publica: v.publica, privada: await crypto.subtle.importKey("jwk", v.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]) }; }
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publica = b64url(await crypto.subtle.exportKey("raw", par.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", par.privateKey);
  db.run("INSERT OR IGNORE INTO settings VALUES('vapid_v1', ?)", JSON.stringify({ publica, jwk }));
  return vapid(db);
}
async function jwtVapid(db, endpoint, contato) {
  const { publica, privada } = await vapid(db);
  const aud = new URL(endpoint).origin;
  const cab = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contato })));
  const ass = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privada, enc.encode(`${cab}.${corpo}`));
  return { jwt: `${cab}.${corpo}.${b64url(ass)}`, publica };
}

// ---------------------------------------------------------------- criptografia do conteúdo (RFC 8291, aes128gcm)
const hkdf = async (salt, ikm, info, bytes) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info },
  await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), bytes * 8));
export async function cifrar(texto, p256dh, auth, { salt = crypto.getRandomValues(new Uint8Array(16)), par } = {}) {
  const uaPub = deB64url(p256dh), segredo = deB64url(auth);
  par ||= await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, par.privateKey, 256));
  const ikm = await hkdf(segredo, ecdh, junta(enc.encode("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const chave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, chave, junta(enc.encode(texto), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return junta(salt, rs, new Uint8Array([asPub.length]), asPub, cifrado);
}

// envia para um aparelho; apaga a inscrição que o serviço diz não existir mais (404/410)
export async function enviarPush(db, env, sub, dados, fetcher = fetch) {
  const contato = env.PUSH_CONTATO || "https://sitebreno.matheusalexandre616.workers.dev/clinica/";
  const { jwt, publica } = await jwtVapid(db, sub.endpoint, contato);
  const corpo = await cifrar(JSON.stringify(dados), sub.p256dh, sub.auth);
  const r = await fetcher(sub.endpoint, { method: "POST", body: corpo,
    headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "1800", urgency: "normal", authorization: `vapid t=${jwt}, k=${publica}` } });
  if (r.status === 404 || r.status === 410) { db.run("DELETE FROM push_subs WHERE id=?", sub.id); return "removido"; }
  if (!r.ok) { db.run("UPDATE push_subs SET fails=fails+1 WHERE id=?", sub.id); if ((sub.fails || 0) >= 9) db.run("DELETE FROM push_subs WHERE id=?", sub.id); return "falhou:" + r.status; }
  db.run("UPDATE push_subs SET last_ok=?, fails=0 WHERE id=?", agora(), sub.id);
  return "ok";
}

// ---------------------------------------------------------------- configuração do paciente
function refeicoesDoPlano(db, pac) {
  const p = db.um("SELECT data FROM nutrition_items WHERE patient_id=? AND kind='plano' AND released=1 AND removed_at IS NULL ORDER BY date DESC, updated_at DESC LIMIT 1", pac);
  if (!p) return [];
  try { return (JSON.parse(p.data).refeicoes || []).filter(r => horaOk(r.hora || "")).map(r => ({ nome: String(r.nome || "Refeição").slice(0, 60), hora: r.hora })).slice(0, 10); } catch { return []; }
}
export function configLembretes(db, pac) {
  const r = db.um("SELECT config FROM reminder_prefs WHERE user_id=?", pac);
  const c = r ? JSON.parse(r.config) : null;
  const plano = refeicoesDoPlano(db, pac);
  return {
    refeicoes: c?.refeicoes ?? plano.map(x => ({ ...x, ativo: false })),
    agua: { ...AGUA_PADRAO, ...(c?.agua || {}) },
    plano
  };
}
function validar(b) {
  const refeicoes = (Array.isArray(b.refeicoes) ? b.refeicoes : []).slice(0, 10).map(r => ({ nome: String(r?.nome || "").replace(/[\u0000-\u001F]/g, "").trim().slice(0, 60) || "Refeição", hora: String(r?.hora || ""), ativo: Boolean(r?.ativo) }))
    .filter(r => horaOk(r.hora));
  const a = b.agua || {};
  const agua = { ativo: Boolean(a.ativo), de: horaOk(a.de) ? a.de : AGUA_PADRAO.de, ate: horaOk(a.ate) ? a.ate : AGUA_PADRAO.ate,
    intervalo: [30, 45, 60, 90, 120, 150, 180].includes(Number(a.intervalo)) ? Number(a.intervalo) : AGUA_PADRAO.intervalo,
    metaMl: Math.min(6000, Math.max(500, Math.round(Number(a.metaMl) / 50) * 50 || AGUA_PADRAO.metaMl)) };
  if (agua.ate <= agua.de) return null;
  return { refeicoes, agua };
}

// ---------------------------------------------------------------- rotas do paciente
export async function lembretesApi(db, env, u, rota, met, b, falha) {
  const pac = u.id;
  if (rota === "/paciente/lembretes" && met === "GET") {
    const { publica } = await vapid(db);
    const aparelhos = db.q("SELECT id, device, created_at, last_ok FROM push_subs WHERE user_id=? ORDER BY created_at", pac)
      .map(s => ({ id: s.id, aparelho: s.device || "Aparelho", desde: s.created_at, ultimoEnvio: s.last_ok }));
    const aguaHoje = db.um("SELECT COALESCE(SUM(water_ml),0) t FROM food_diary WHERE patient_id=? AND date=?", pac, hojeBR())?.t || 0;
    return { ...configLembretes(db, pac), chavePublica: publica, aparelhos, aguaHoje };
  }
  if (rota === "/paciente/lembretes" && met === "PUT") {
    const v = validar(b); if (!v) falha("dados_invalidos", 400, "O horário final da água precisa ser depois do inicial.");
    db.run("INSERT OR REPLACE INTO reminder_prefs VALUES(?,?,?)", pac, JSON.stringify(v), agora());
    db.audit(u, "lembretes_configurados", { tipo: "user", id: pac, paciente: pac });
    db._fila = true;
    return { ok: true };
  }
  if (rota === "/paciente/push/inscrever" && met === "POST") {
    const ep = String(b.endpoint || ""), p = String(b.keys?.p256dh || ""), a = String(b.keys?.auth || "");
    let host = ""; try { const x = new URL(ep); if (x.protocol === "https:") host = x.hostname; } catch {}
    if (!host || ep.length > 1000 || !/^[A-Za-z0-9_-]{80,100}$/.test(p) || !/^[A-Za-z0-9_-]{16,32}$/.test(a)) falha("dados_invalidos", 400, "Inscrição de notificação inválida.");
    db.limite("push:" + pac, 20, 24 * 3600e3);
    const ja = db.um("SELECT id, user_id FROM push_subs WHERE endpoint=?", ep);
    if (ja) db.run("UPDATE push_subs SET user_id=?, p256dh=?, auth=?, fails=0 WHERE id=?", pac, p, a, ja.id); // aparelho trocou de conta
    else {
      const n = db.um("SELECT COUNT(*) n FROM push_subs WHERE user_id=?", pac).n;
      if (n >= MAX_APARELHOS) db.run("DELETE FROM push_subs WHERE id=(SELECT id FROM push_subs WHERE user_id=? ORDER BY created_at LIMIT 1)", pac);
      db.run("INSERT INTO push_subs(id,user_id,endpoint,p256dh,auth,device,created_at) VALUES(?,?,?,?,?,?,?)", uid(), pac, ep, p, a, String(b.aparelho || "").slice(0, 60) || null, agora());
    }
    db.audit(u, "notificacoes_ativadas", { tipo: "user", id: pac, paciente: pac });
    db._fila = true;
    return { ok: true };
  }
  if (rota === "/paciente/push/remover" && met === "POST") {
    if (b.id) db.run("DELETE FROM push_subs WHERE id=? AND user_id=?", String(b.id), pac);
    if (b.endpoint) db.run("DELETE FROM push_subs WHERE endpoint=? AND user_id=?", String(b.endpoint), pac);
    db.audit(u, "notificacoes_removidas", { tipo: "user", id: pac, paciente: pac });
    return { ok: true };
  }
  if (rota === "/paciente/push/teste" && met === "POST") {
    db.limite("pushteste:" + pac, 10, 3600e3);
    const subs = db.q("SELECT * FROM push_subs WHERE user_id=?", pac);
    if (!subs.length) falha("dados_invalidos", 400, "Ative as notificações neste aparelho primeiro.");
    const res = [];
    for (const s of subs) res.push(await enviarPush(db, env, s, { titulo: "Clínica Corpus", texto: "Tudo certo! Seus lembretes vão chegar assim.", tag: "teste", url: "/clinica/paciente/dashboard/#lembretes" }).catch(() => "falhou"));
    return { enviados: res.filter(r => r === "ok").length, total: subs.length };
  }
  return null;
}
// exclusão de conta: some com os aparelhos e preferências
export function apagarLembretes(db, pac) { db.run("DELETE FROM push_subs WHERE user_id=?", pac); db.run("DELETE FROM reminder_prefs WHERE user_id=?", pac); }

// ---------------------------------------------------------------- agenda dos lembretes
const mais = (hora, min) => { const [h, m] = hora.split(":").map(Number), t = h * 60 + m + min; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
export function horariosDoDia(cfg) {
  const l = (cfg.refeicoes || []).filter(r => r.ativo).map(r => ({ hora: r.hora, tipo: "refeicao", nome: r.nome }));
  if (cfg.agua?.ativo) for (let h = cfg.agua.de, i = 0; h <= cfg.agua.ate && i < 40; h = mais(h, cfg.agua.intervalo), i++) { l.push({ hora: h, tipo: "agua" }); if (Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) + cfg.agua.intervalo >= 24 * 60) break; }
  return l.sort((a, b) => a.hora.localeCompare(b.hora));
}
const ativos = db => db.q("SELECT r.user_id, r.config FROM reminder_prefs r WHERE EXISTS (SELECT 1 FROM push_subs s WHERE s.user_id=r.user_id)")
  .map(r => ({ pac: r.user_id, cfg: JSON.parse(r.config) }));
export function proximoLembrete(db, agoraMs = Date.now()) {
  let prox = Infinity;
  for (const { cfg } of ativos(db)) for (const d of [hojeBR(0, agoraMs), hojeBR(1, agoraMs)]) for (const x of horariosDoDia(cfg)) { const t = instanteBR(d, x.hora); if (t > agoraMs && t < prox) prox = t; }
  return Number.isFinite(prox) ? prox : null;
}
export async function enviarLembretes(db, env, agoraMs = Date.now(), fetcher = fetch) {
  const enviados = [];
  for (const { pac, cfg } of ativos(db)) {
    for (const d of [hojeBR(-1, agoraMs), hojeBR(0, agoraMs)]) for (const x of horariosDoDia(cfg)) {
      const t = instanteBR(d, x.hora); if (t > agoraMs || t < agoraMs - JANELA_MS) continue;
      const key = `${pac}|${d}|${x.tipo}|${x.hora}`;
      if (db.um("SELECT 1 FROM reminder_sent WHERE key=?", key)) continue;
      db.run("INSERT INTO reminder_sent VALUES(?,?)", key, agoraMs);
      let msg;
      if (x.tipo === "agua") {
        const tot = db.um("SELECT COALESCE(SUM(water_ml),0) t FROM food_diary WHERE patient_id=? AND date=?", pac, d)?.t || 0;
        if (tot >= cfg.agua.metaMl) continue; // meta do dia já cumprida: não incomoda
        msg = { titulo: "Hora de beber água", texto: `Você registrou ${(tot / 1000).toFixed(1).replace(".", ",")} L de ${(cfg.agua.metaMl / 1000).toFixed(1).replace(".", ",")} L hoje. Toque para registrar.`, tag: "agua", url: "/clinica/paciente/dashboard/#diario" };
      } else msg = { titulo: `${x.nome} · ${x.hora}`, texto: "Hora da sua refeição. Toque para ver o seu plano.", tag: "refeicao", url: "/clinica/paciente/dashboard/#plano" };
      for (const s of db.q("SELECT * FROM push_subs WHERE user_id=?", pac)) enviados.push(await enviarPush(db, env, s, msg, fetcher).catch(() => "falhou"));
    }
  }
  db.run("DELETE FROM reminder_sent WHERE at<?", agoraMs - 3 * 864e5);
  return enviados;
}
