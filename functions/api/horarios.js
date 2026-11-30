// GET /api/horarios?data=AAAA-MM-DD&modalidade=presencial|online
import { getConfig, json, isDate, candidateSlots, removeBusy, busyFor, googleConfigured } from "../_lib/agenda.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const data = url.searchParams.get("data");
  const modalidade = url.searchParams.get("modalidade") === "online" ? "online" : "presencial";
  if (!isDate(data)) return json({ erro: "data_invalida" }, 400);

  const cfg = getConfig(env);
  const candidatos = candidateSlots(data, modalidade, cfg);
  if (!googleConfigured(env)) return json({ data, horarios: candidatos, demo: true });
  if (!candidatos.length) return json({ data, horarios: [] });

  try {
    const busy = await busyFor(data, env, cfg);
    return json({ data, horarios: removeBusy(data, candidatos, busy, cfg) });
  } catch (e) {
    console.error(e);
    return json({ erro: "agenda_indisponivel" }, 502);
  }
}
