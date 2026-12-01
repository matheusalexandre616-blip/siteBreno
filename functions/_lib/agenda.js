// Lógica compartilhada do agendamento (Cloudflare Pages Functions).
// Variáveis de ambiente (Cloudflare Pages > Settings > Variables and Secrets):
//   GOOGLE_SERVICE_ACCOUNT_JSON  (secret) conteúdo completo do JSON da conta de serviço
//   GOOGLE_CALENDAR_ID           e-mail da agenda do Breno (ex.: breno@gmail.com)
//   AGENDA_CONFIG                (opcional) JSON que substitui DEFAULT_CONFIG abaixo
//   ENDERECO_CONSULTORIO         (opcional) vai no campo "local" das consultas presenciais
//   Aviso no telefone do Breno (escolha um ou mais):
//     CALLMEBOT_PHONE + CALLMEBOT_APIKEY                         -> WhatsApp via CallMeBot
//     TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_FROM + BRENO_PHONE -> SMS via Twilio

export const DEFAULT_CONFIG = {
  tz: "America/Sao_Paulo",
  utcOffset: "-03:00",          // Brasil sem horário de verão desde 2019
  duracaoMin: 60,               // duração de cada consulta
  intervaloMin: 0,              // folga entre consultas
  antecedenciaMinHoras: 12,     // não aceitar marcação com menos de X horas
  diasAFrente: 30,              // até quantos dias à frente aceitar
  // 0=domingo ... 6=sábado. Cada dia: lista de janelas [início, fim]
  horarios: {
    1: [["08:00", "12:00"], ["14:00", "19:00"]],
    2: [["08:00", "12:00"], ["14:00", "19:00"]],
    3: [["08:00", "12:00"], ["14:00", "19:00"]],
    4: [["08:00", "12:00"], ["14:00", "19:00"]],
    5: [["08:00", "12:00"], ["14:00", "18:00"]],
    6: [["08:00", "12:00"]]
  },
  // por modalidade, opcional: { online: { horarios: {...} } }
  modalidades: {}
};

export function getConfig(env) {
  let cfg = DEFAULT_CONFIG;
  if (env.AGENDA_CONFIG) {
    try { cfg = { ...DEFAULT_CONFIG, ...JSON.parse(env.AGENDA_CONFIG) }; } catch { /* mantém padrão */ }
  }
  return cfg;
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

const pad = n => String(n).padStart(2, "0");
const toMin = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(Date.parse(s + "T12:00:00Z")); }
export function isTime(s) { return /^\d{2}:\d{2}$/.test(s || ""); }

export function slotInstant(date, time, cfg) { return new Date(`${date}T${time}:00${cfg.utcOffset}`); }

// horários candidatos do dia, antes de olhar a agenda
export function candidateSlots(date, modalidade, cfg, now = new Date()) {
  const weekday = new Date(`${date}T12:00:00${cfg.utcOffset}`).getUTCDay();
  const horarios = (cfg.modalidades[modalidade] && cfg.modalidades[modalidade].horarios) || cfg.horarios;
  const janelas = horarios[weekday] || [];
  const step = cfg.duracaoMin + cfg.intervaloMin;
  const minStart = now.getTime() + cfg.antecedenciaMinHoras * 3600e3;
  const maxStart = now.getTime() + cfg.diasAFrente * 86400e3;
  const out = [];
  for (const [ini, fim] of janelas) {
    for (let m = toMin(ini); m + cfg.duracaoMin <= toMin(fim); m += step) {
      const t = fromMin(m);
      const start = slotInstant(date, t, cfg).getTime();
      if (start >= minStart && start <= maxStart) out.push(t);
    }
  }
  return out;
}

export function removeBusy(date, slots, busy, cfg) {
  return slots.filter(t => {
    const s = slotInstant(date, t, cfg).getTime();
    const e = s + cfg.duracaoMin * 60e3;
    return !busy.some(b => s < Date.parse(b.end) && e > Date.parse(b.start));
  });
}

// ---------- Google: token via conta de serviço (JWT RS256 com WebCrypto) ----------
const b64url = buf => {
  const bytes = typeof buf === "string" ? new TextEncoder().encode(buf) : new Uint8Array(buf);
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let cachedToken = null;

export async function googleToken(env) {
  if (cachedToken && cachedToken.exp > Date.now() + 60e3) return cachedToken.token;
  const sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const iat = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/calendar",
    aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claim}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claim}.${b64url(sig)}` })
  });
  if (!res.ok) throw new Error("google_token " + res.status + " " + (await res.text()));
  const data = await res.json();
  cachedToken = { token: data.access_token, exp: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

export async function busyFor(date, env, cfg) {
  return busyRange(date, date, env, cfg);
}

// períodos ocupados entre duas datas (inclusive), numa única consulta ao Google
export async function busyRange(from, to, env, cfg) {
  const token = await googleToken(env);
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      timeMin: `${from}T00:00:00${cfg.utcOffset}`, timeMax: `${to}T23:59:59${cfg.utcOffset}`,
      timeZone: cfg.tz, items: [{ id: env.GOOGLE_CALENDAR_ID }]
    })
  });
  if (!res.ok) throw new Error("freebusy " + res.status + " " + (await res.text()));
  const data = await res.json();
  const cal = data.calendars && data.calendars[env.GOOGLE_CALENDAR_ID];
  if (!cal || (cal.errors && cal.errors.length)) throw new Error("freebusy_calendar " + JSON.stringify(cal && cal.errors));
  return cal.busy || [];
}

// todos os dias de um mês ("AAAA-MM") no formato AAAA-MM-DD
export function monthDays(mes) {
  const [y, m] = mes.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${pad(i + 1)}`);
}

export async function createEvent(event, env) {
  const token = await googleToken(env);
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(env.GOOGLE_CALENDAR_ID)}/events`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(event)
  });
  if (!res.ok) throw new Error("insert " + res.status + " " + (await res.text()));
  return res.json();
}

export function googleConfigured(env) { return Boolean(env.GOOGLE_SERVICE_ACCOUNT_JSON && env.GOOGLE_CALENDAR_ID); }

// ---------- Aviso no telefone do Breno ----------
export async function notifyBreno(text, env) {
  const tasks = [];
  if (env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY) {
    const u = new URL("https://api.callmebot.com/whatsapp.php");
    u.searchParams.set("phone", env.CALLMEBOT_PHONE);
    u.searchParams.set("text", text);
    u.searchParams.set("apikey", env.CALLMEBOT_APIKEY);
    tasks.push(fetch(u).then(r => ({ canal: "whatsapp", ok: r.ok })));
  }
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM && env.BRENO_PHONE) {
    tasks.push(fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: "POST",
      headers: {
        authorization: "Basic " + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`),
        "content-type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({ From: env.TWILIO_FROM, To: env.BRENO_PHONE, Body: text })
    }).then(r => ({ canal: "sms", ok: r.ok })));
  }
  const results = await Promise.allSettled(tasks);
  return results.map(r => (r.status === "fulfilled" ? r.value : { ok: false }));
}
