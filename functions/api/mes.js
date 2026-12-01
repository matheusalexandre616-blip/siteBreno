// GET /api/mes?mes=AAAA-MM&modalidade=presencial|online
// Disponibilidade do mês inteiro: { mes, dias: { "AAAA-MM-DD": [horários livres] }, limite }
import { getConfig, json, candidateSlots, removeBusy, busyRange, googleConfigured, monthDays } from "../_lib/agenda.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const mes = url.searchParams.get("mes") || "";
  const modalidade = url.searchParams.get("modalidade") === "online" ? "online" : "presencial";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return json({ erro: "mes_invalido" }, 400);

  const cfg = getConfig(env);
  const now = new Date();
  const limite = new Date(now.getTime() + cfg.diasAFrente * 86400e3 + 3600e3 * Number(cfg.utcOffset.slice(0, 3))).toISOString().slice(0, 10);
  const dias = {};
  for (const d of monthDays(mes)) {
    const c = candidateSlots(d, modalidade, cfg, now);
    if (c.length) dias[d] = c;
  }
  const base = { mes, limite, duracaoMin: cfg.duracaoMin };
  const keys = Object.keys(dias);
  if (!googleConfigured(env)) return json({ ...base, dias, demo: true });
  if (!keys.length) return json({ ...base, dias });

  try {
    const busy = await busyRange(keys[0], keys[keys.length - 1], env, cfg);
    for (const d of keys) {
      const livres = removeBusy(d, dias[d], busy, cfg);
      if (livres.length) dias[d] = livres; else delete dias[d];
    }
    return json({ ...base, dias });
  } catch (e) {
    console.error(e);
    return json({ erro: "agenda_indisponivel" }, 502);
  }
}
