import * as horarios from "../functions/api/horarios.js";
import * as agendar from "../functions/api/agendar.js";
import * as mes from "../functions/api/mes.js";
import clinica from "../clinica-corpus/src/worker.js";
import { portalFetch } from "../clinica-corpus/src/portal.js";
// Banco do Corpus Connect (SQLite em Durable Object). Precisa ser exportado pelo Worker principal.
export { PortalDB } from "../clinica-corpus/src/portal.js";

const routes = { "/api/horarios": horarios, "/api/agendar": agendar, "/api/mes": mes };

// Telas do Corpus Connect (portais do paciente, do profissional e da administração)
const AREAS = /^\/clinica\/(paciente|profissional|admin|portal|validar)(\/|$)/;
const SEGURANCA = {
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' blob:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow",
  "permissions-policy": "camera=(self), microphone=(self), geolocation=(), payment=()",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "cross-origin-opener-policy": "same-origin",
  "cache-control": "no-store"
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // HTTPS obrigatório nas áreas com dados de saúde
    if ((AREAS.test(url.pathname) || url.pathname.startsWith("/clinica/api/portal/")) && url.protocol === "http:" && !/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) {
      url.protocol = "https:"; return Response.redirect(url.toString(), 301);
    }
    if (url.pathname.startsWith("/clinica/api/portal/")) return portalFetch(request, env);
    if (AREAS.test(url.pathname)) {
      const r = await env.ASSETS.fetch(request);
      const h = new Headers(r.headers);
      for (const [k, v] of Object.entries(SEGURANCA)) h.set(k, v);
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
    }
    // Site da Clínica Corpus: página em /clinica/, API em /clinica/api/*
    if (url.pathname.startsWith("/clinica/api/")) return clinica.fetch(request, env, ctx);
    const mod = routes[url.pathname.replace(/\/$/, "")];
    if (!mod) return env.ASSETS.fetch(request);
    const fn = { GET: mod.onRequestGet, POST: mod.onRequestPost }[request.method];
    if (!fn) return new Response("Método não permitido", { status: 405 });
    return fn({ request, env, waitUntil: ctx.waitUntil.bind(ctx) });
  },
};
