// Clínica Corpus · Worker do Cloudflare
// Serve o site (pasta public/) e a API de agendamento com Google Agenda por profissional.
//
// Variáveis (Cloudflare > Worker > Settings > Variables and Secrets):
//   GOOGLE_SERVICE_ACCOUNT_JSON  (secret) JSON completo da conta de serviço do Google
//   AGENDA_BRENO, AGENDA_VALERIA, AGENDA_ROBERTA, AGENDA_VIVIANE
//                                ID da Google Agenda de cada profissional (ex.: nome@gmail.com)
//   Opcional, aviso automático no WhatsApp do profissional (CallMeBot, gratuito):
//     CALLMEBOT_BRENO="5531999999999:APIKEY"  (idem _VALERIA, _ROBERTA, _VIVIANE)
//
// Sem as variáveis do Google o site funciona em MODO DEMONSTRAÇÃO (nada é gravado).

import { CLINICA, SERVICOS, PROFISSIONAIS, REGRAS_AGENDA } from "../../public/clinica/js/clinica.js";
import { mesDisponivel, candidatos, semConflito, instante, diasDoMes } from "../../public/clinica/js/slots.js";
import { portalStub } from "./portal.js";

// Agenda interna do Corpus Connect (banco). Sem o binding PORTAL (Worker antigo), segue só com o Google.
const agendaInterna = env => env.PORTAL ? portalStub(env) : null;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

const profPorId = id => PROFISSIONAIS.find(p => p.id === id);
const agendaDe = (p, env) => env[p.agendaEnv] || "";
const googleOk = (p, env) => Boolean(env.GOOGLE_SERVICE_ACCOUNT_JSON && agendaDe(p, env));

// ---------- Google: token da conta de serviço (JWT RS256 via WebCrypto) ----------
const b64url = buf => {
  const bytes = typeof buf === "string" ? new TextEncoder().encode(buf) : new Uint8Array(buf);
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let tokenCache = null;
async function googleToken(env) {
  if (tokenCache && tokenCache.exp > Date.now() + 60e3) return tokenCache.token;
  const sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const iat = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/calendar", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64url(sig)}` })
  });
  if (!r.ok) throw new Error("google_token " + r.status + " " + await r.text());
  const d = await r.json();
  tokenCache = { token: d.access_token, exp: Date.now() + d.expires_in * 1000 };
  return d.access_token;
}

async function ocupados(calId, de, ate, env) {
  const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: { authorization: `Bearer ${await googleToken(env)}`, "content-type": "application/json" },
    body: JSON.stringify({ timeMin: `${de}T00:00:00${CLINICA.utcOffset}`, timeMax: `${ate}T23:59:59${CLINICA.utcOffset}`, timeZone: CLINICA.tz, items: [{ id: calId }] })
  });
  if (!r.ok) throw new Error("freebusy " + r.status + " " + await r.text());
  const cal = (await r.json()).calendars?.[calId];
  if (!cal || cal.errors?.length) throw new Error("freebusy_cal " + JSON.stringify(cal?.errors));
  return cal.busy || [];
}

async function criarEvento(calId, evento, env) {
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`, {
    method: "POST",
    headers: { authorization: `Bearer ${await googleToken(env)}`, "content-type": "application/json" },
    body: JSON.stringify(evento)
  });
  if (!r.ok) throw new Error("insert " + r.status + " " + await r.text());
  return r.json();
}

async function avisarProfissional(p, texto, env) {
  const cfg = env["CALLMEBOT_" + p.id.toUpperCase()];
  if (!cfg || !cfg.includes(":")) return;
  const [phone, apikey] = cfg.split(":");
  const u = new URL("https://api.callmebot.com/whatsapp.php");
  u.searchParams.set("phone", phone); u.searchParams.set("text", texto); u.searchParams.set("apikey", apikey);
  await fetch(u).catch(() => {});
}

// ---------- Avaliações do Google (Places API New) ----------
// Secrets: GOOGLE_PLACES_KEY e GOOGLE_PLACE_ID. Sem eles, o site mostra só fatos da clínica.
// A API devolve no máximo 5 avaliações (as mais relevantes); o resultado fica 6 horas em cache.
async function getAvaliacoes(env) {
  const key = env.GOOGLE_PLACES_KEY, id = env.GOOGLE_PLACE_ID;
  if (!key || !id) return json({ ativo: false });
  const cache = caches.default, ck = new Request("https://cache.clinica-corpus.local/avaliacoes/" + encodeURIComponent(id));
  const hit = await cache.match(ck); if (hit) return hit;
  try {
    const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?languageCode=pt-BR`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri,googleMapsLinks" }
    });
    if (!r.ok) throw new Error("places " + r.status + " " + await r.text());
    const d = await r.json();
    const out = {
      ativo: true, nota: d.rating || null, total: d.userRatingCount || 0, uri: d.googleMapsUri || "",
      avaliar: d.googleMapsLinks?.writeAReviewUri || "",
      reviews: (d.reviews || []).map(x => ({
        texto: (x.originalText?.text || x.text?.text || "").slice(0, 600), nota: x.rating || 0,
        autor: x.authorAttribution?.displayName || "Paciente", link: x.authorAttribution?.uri || "",
        foto: x.authorAttribution?.photoUri || "", quando: x.relativePublishTimeDescription || ""
      }))
    };
    const resp = new Response(JSON.stringify(out), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=21600" } });
    await cache.put(ck, resp.clone());
    return resp;
  } catch (e) { console.error(e); return json({ ativo: false, erro: "google" }); }
}

// ---------- Rotas ----------
function validar(url) {
  const p = profPorId(url.searchParams.get("profissional"));
  const s = url.searchParams.get("servico");
  if (!p) return { erro: "profissional_invalido" };
  if (!p.servicos.includes(s)) return { erro: "servico_invalido" };
  return { p, s };
}

async function getMes(url, env) {
  const v = validar(url); if (v.erro) return json(v, 400);
  const mes = url.searchParams.get("mes") || "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return json({ erro: "mes_invalido" }, 400);
  const dias = diasDoMes(mes);
  let busy = [];
  if (googleOk(v.p, env)) {
    try { busy = await ocupados(agendaDe(v.p, env), dias[0], dias[dias.length - 1], env); }
    catch (e) { console.error(e); return json({ erro: "agenda_indisponivel" }, 502); }
  }
  const db = agendaInterna(env);
  // Com o banco do Corpus Connect, o horário de atendimento, os bloqueios, as durações e os intervalos vêm de lá
  if (db) {
    try {
      const livresDb = await db.mesLivre(v.p.id, v.s, dias);
      const dur = SERVICOS[v.s].min;
      const out = {};
      for (const [d, hs] of Object.entries(livresDb)) { const l = busy.length ? semConflito(d, hs, dur, busy) : hs; if (l.length) out[d] = l; }
      return json({ mes, dias: out, demo: false });
    } catch (e) { console.error("agenda_interna", e?.name); return json({ erro: "agenda_indisponivel" }, 502); }
  }
  return json({ mes, dias: mesDisponivel(v.p, v.s, mes, busy), demo: !googleOk(v.p, env) });
}

async function postAgendar(request, env, ctx) {
  let b; try { b = await request.json(); } catch { return json({ erro: "json_invalido" }, 400); }
  const p = profPorId(b.profissional), s = SERVICOS[b.servico];
  const nome = String(b.nome || "").trim().slice(0, 80);
  const tel = String(b.telefone || "").replace(/\D/g, "").slice(0, 13);
  const email = String(b.email || "").trim().slice(0, 120);
  const obs = String(b.observacoes || "").trim().slice(0, 500);
  if (!p || !s || !p.servicos.includes(b.servico)) return json({ erro: "dados_invalidos" }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.data || "") || !/^\d{2}:\d{2}$/.test(b.hora || "")) return json({ erro: "data_invalida" }, 400);
  if (nome.length < 3 || tel.length < 10) return json({ erro: "contato_invalido" }, 400);
  if (!b.consentimento) return json({ erro: "consentimento" }, 400);
  if (b.site) return json({ ok: true }); // armadilha anti-robô

  const db = agendaInterna(env);
  if (!db && !candidatos(p, b.servico, b.data).includes(b.hora)) return json({ erro: "horario_indisponivel" }, 409);

  // 1) grava na agenda interna do Corpus Connect (vê conflitos com a agenda dos profissionais e
  //    liga ao paciente se ele estiver logado na Área do Paciente)
  let interno = null;
  if (db) {
    try { interno = await db.agendamentoDoSite(request.headers.get("cookie") || "", { profissional: p.id, servico: b.servico, data: b.data, hora: b.hora, nome, telefone: tel, email, obs }); }
    catch (e) { console.error("agenda_interna", e?.name); return json({ erro: "agenda_indisponivel" }, 502); }
    if (interno?.erro) return json({ erro: interno.erro }, interno.erro === "horario_indisponivel" ? 409 : 400);
  }
  const checkin = interno?.checkin || undefined;
  if (!googleOk(p, env)) return json({ ok: true, demo: !db, checkin });

  const cal = agendaDe(p, env);
  try {
    const busy = await ocupados(cal, b.data, b.data, env);
    if (!semConflito(b.data, [b.hora], s.min, busy).length) { if (interno?.id) await db.cancelarDoSite(interno.id); return json({ erro: "horario_indisponivel" }, 409); }
    const ini = instante(b.data, b.hora), fim = new Date(ini.getTime() + s.min * 60e3);
    const desc = [
      `Paciente: ${nome}`, `WhatsApp: ${tel}`, email && `E-mail: ${email}`,
      `Serviço: ${s.nome}`, b.emprecard ? "Beneficiário Emprecard: sim" : "", b.plano ? "Plano de saúde: sim (desconto de 50%)" : "",
      b.paciente ? "Já é paciente da clínica" : (b.primeira ? "Primeira vez na clínica: sim" : ""), obs && `Observações: ${obs}`,
      "", "Agendado pelo site da Clínica Corpus. Confirmar pelo WhatsApp."
    ].filter(Boolean).join("\n");
    await criarEvento(cal, {
      summary: `${s.nome} · ${nome}`,
      description: desc,
      location: `${CLINICA.nome}, ${CLINICA.endereco}, ${CLINICA.cidade}`,
      start: { dateTime: ini.toISOString(), timeZone: CLINICA.tz },
      end: { dateTime: fim.toISOString(), timeZone: CLINICA.tz },
      colorId: "9"
    }, env);
    const [y, m, d] = b.data.split("-");
    ctx.waitUntil(avisarProfissional(p, `Novo agendamento pelo site: ${s.nome} em ${d}/${m}/${y} às ${b.hora}. Paciente: ${nome}, WhatsApp ${tel}.`, env));
    return json({ ok: true, checkin });
  } catch (e) {
    console.error(e);
    if (interno?.id) await db.cancelarDoSite(interno.id).catch(() => {});
    return json({ erro: "agenda_indisponivel" }, 502);
  }
}

// pré-consulta opcional enviada depois do agendamento, com o link devolvido em /api/agendar
async function postPreConsulta(request, env) {
  const db = agendaInterna(env); if (!db) return json({ erro: "indisponivel" }, 503);
  if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ erro: "json_invalido" }, 400);
  let b; try { b = await request.json(); } catch { return json({ erro: "json_invalido" }, 400); }
  const r = await db.preConsultaDoSite(String(b.checkin || ""), b);
  if (r.erro) return json({ erro: r.erro }, r.erro === "limite" ? 429 : r.erro === "link_invalido" ? 403 : 400);
  return json({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // aceita tanto /api/... (Worker próprio) quanto /clinica/api/... (dentro do Worker do Breno)
    const rota = url.pathname.replace(/\/$/, "").replace(/^\/clinica(?=\/api\/)/, "");
    if (rota === "/api/mes" && request.method === "GET") return getMes(url, env);
    if (rota === "/api/agendar" && request.method === "POST") return postAgendar(request, env, ctx);
    if (rota === "/api/avaliacoes" && request.method === "GET") return getAvaliacoes(env);
    if (rota === "/api/pre-consulta" && request.method === "POST") return postPreConsulta(request, env);
    if (rota.startsWith("/api/")) return json({ erro: "nao_encontrado" }, 404);
    return env.ASSETS.fetch(request);
  }
};
