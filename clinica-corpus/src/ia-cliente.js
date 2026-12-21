// ============================================================================
// CORPUS CONNECT · Chamada única à API da Anthropic com resposta em JSON garantido por esquema
// Usada pela foto do diário e pelas ferramentas de IA do profissional. A resposta só é aceita quando
// termina normalmente: recusa, corte por tamanho ou erro viram uma mensagem clara, nunca dado parcial.
// ============================================================================
import { MODELO_PADRAO } from "./assistente.js";

const ext = (env, url) => env.PORTAL_DEV === "1" && env.TESTE_API_BASE ? env.TESTE_API_BASE + "/" + url.replace(/^https:\/\//, "") : url;

// monta um objeto de esquema em que todos os campos são obrigatórios (exigência da saída estruturada)
export const obj = properties => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
export const lista = items => ({ type: "array", items });
export const texto = description => ({ type: "string", ...(description ? { description } : {}) });

export async function pedirJSON(env, falha, { modelo, sistema, conteudo, esquema, max = 8000, esforco = "low" }) {
  const r = await fetch(ext(env, "https://api.anthropic.com/v1/messages"), {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21", "anthropic-beta": "server-side-fallback-2026-07-01" },
    body: JSON.stringify({ model: modelo || MODELO_PADRAO, max_tokens: max, system: sistema, messages: [{ role: "user", content: conteudo }],
      output_config: { effort: esforco, format: { type: "json_schema", schema: esquema } }, fallbacks: "default" })
  }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (!r || !r.ok) {
    // só o tipo do erro vai para o log: nunca o conteúdo enviado
    console.error("ia_erro", r?.status || 0, String(j?.error?.type || "").replace(/[^\w]/g, "").slice(0, 60));
    falha("ia_indisponivel", 502, "A IA não respondeu agora. Tente de novo em alguns minutos.");
  }
  if (j.stop_reason === "refusal") falha("ia_recusou", 422, "A IA não quis responder a este pedido. Reescreva o texto ou faça manualmente.");
  if (j.stop_reason === "max_tokens") falha("ia_incompleta", 422, "A resposta ficou longa demais. Peça algo menor e tente de novo.");
  if (j.stop_reason !== "end_turn") falha("ia_indisponivel", 502, "A IA devolveu uma resposta incompleta. Tente de novo.");
  try { return JSON.parse((j.content || []).filter(b => b.type === "text").map(b => b.text).join("")); }
  catch { falha("ia_indisponivel", 502, "A IA devolveu uma resposta que não pôde ser lida. Tente de novo."); }
}
