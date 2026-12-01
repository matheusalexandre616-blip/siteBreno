import * as horarios from "../functions/api/horarios.js";
import * as agendar from "../functions/api/agendar.js";
import * as mes from "../functions/api/mes.js";
import clinica from "../clinica-corpus/src/worker.js";

const routes = { "/api/horarios": horarios, "/api/agendar": agendar, "/api/mes": mes };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Site da Clínica Corpus: página em /clinica/, API em /clinica/api/*
    if (url.pathname.startsWith("/clinica/api/")) return clinica.fetch(request, env, ctx);
    const mod = routes[url.pathname.replace(/\/$/, "")];
    if (!mod) return env.ASSETS.fetch(request);
    const fn = { GET: mod.onRequestGet, POST: mod.onRequestPost }[request.method];
    if (!fn) return new Response("Método não permitido", { status: 405 });
    return fn({ request, env, waitUntil: ctx.waitUntil.bind(ctx) });
  },
};
