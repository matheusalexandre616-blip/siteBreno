// ============================================================================
// CORPUS CONNECT · Foto do prato analisada por IA (diário alimentar do paciente)
// O paciente tira a foto, pede a análise e recebe uma LISTA PARA CONFERIR (alimentos e gramas
// estimados). Nada vai para o diário sem ele confirmar. A IA não diagnostica nem prescreve: só
// descreve o que aparece no prato. Vem desligado: o administrador liga depois de confirmar a base
// legal (LGPD) e o contrato com o provedor de IA, e precisa do segredo ANTHROPIC_API_KEY.
// ============================================================================
import { MODELO_PADRAO } from "./assistente.js";
import { pedirJSON, obj, lista, texto } from "./ia-cliente.js";

const agora = () => new Date().toISOString();
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const POR_DIA = 15;

export const fotoIaCfg = db => ({ ativo: false, baseLegal: false, ...db.cfg("foto_ia_cfg", {}) });
export const fotoIaDisponivel = (db, env) => { const c = fotoIaCfg(db); return Boolean(c.ativo && c.baseLegal && env.ANTHROPIC_API_KEY); };

export function fotoIaAdmin(db, env, u, met, b, falha) {
  if (met === "GET") { const c = fotoIaCfg(db); return { ativo: c.ativo && c.baseLegal, baseLegal: c.baseLegal, faltando: env.ANTHROPIC_API_KEY ? [] : ["ANTHROPIC_API_KEY"], modelo: env.FOTO_IA_MODELO || MODELO_PADRAO }; }
  if (met !== "PUT") falha("nao_encontrado", 404);
  const ativo = b.ativo === true, baseLegal = b.baseLegal === true;
  if (ativo && !baseLegal) falha("dados_invalidos", 400, "Para ligar, confirme que a clínica avaliou a base legal (LGPD) e o contrato com o provedor de IA.");
  db.run("INSERT OR REPLACE INTO settings VALUES('foto_ia_cfg', ?)", JSON.stringify({ ativo, baseLegal }));
  db.audit(u, ativo ? "foto_ia_ligada" : "foto_ia_desligada", { tipo: "settings", id: "foto_ia_cfg" });
  return { ok: true };
}

const SISTEMA = `Você ajuda pacientes de uma clínica de nutrição a registrar o que comeram. Recebe a foto de um prato ou refeição.
Liste os alimentos visíveis com nomes simples em português do Brasil, como aparecem em tabelas de composição (ex.: "Arroz branco cozido", "Feijão carioca cozido", "Peito de frango grelhado", "Alface").
Estime a quantidade em gramas pelo tamanho aparente e diga a medida caseira aproximada (ex.: "2 colheres de servir").
Regras: não calcule calorias, não dê conselhos, não comente a saúde da pessoa, não diagnostique e não faça recomendações. Se a foto não mostrar comida, devolva a lista vazia e explique em observacao.`;
const ESQUEMA = obj({
  itens: lista(obj({
    nome: texto("Nome simples do alimento"),
    gramas: { type: "number", description: "Quantidade estimada em gramas" },
    medida: texto("Medida caseira aproximada"),
    confianca: { type: "string", enum: ["alta", "media", "baixa"] } })),
  observacao: texto("Comentário curto sobre a foto, sem conselhos. Vazio se não houver.")
});

function base64(buf) {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function analisarFotoDiario(db, env, u, id, falha) {
  if (!fotoIaDisponivel(db, env)) falha("indisponivel", 409, "A análise de foto por IA não está ligada na clínica.");
  const d = isId(id) ? db.um("SELECT id, patient_id, photo_mime, photo FROM food_diary WHERE id=?", id) : null;
  if (!d || d.patient_id !== u.id) falha("proibido", 403);
  if (!d.photo_mime) falha("dados_invalidos", 400, "Este registro não tem foto.");
  db.limite("fotoia:" + u.id, POR_DIA, 24 * 3600e3);
  let saida;
  try {
    saida = await pedirJSON(env, falha, { modelo: env.FOTO_IA_MODELO, sistema: SISTEMA, esquema: ESQUEMA, max: 4000, conteudo: [
      { type: "image", source: { type: "base64", media_type: d.photo_mime, data: base64(new Uint8Array(d.photo)) } },
      { type: "text", text: "Quais alimentos aparecem nesta foto e quanto de cada um?" }] });
  } catch (e) {
    db.audit(u, "foto_ia_falhou", { tipo: "food_diary", id: d.id, paciente: u.id, resultado: "erro" });
    falha("ia_indisponivel", 502, "Não foi possível analisar a foto agora. Tente de novo mais tarde ou descreva a refeição.");
  }
  const itens = (Array.isArray(saida?.itens) ? saida.itens : []).slice(0, 15).map(i => ({
    nome: String(i?.nome || "").trim().slice(0, 80), gramas: Math.round(Math.min(3000, Math.max(0, Number(i?.gramas) || 0))),
    medida: String(i?.medida || "").trim().slice(0, 60), confianca: ["alta", "media", "baixa"].includes(i?.confianca) ? i.confianca : "media" })).filter(i => i.nome && i.gramas > 0);
  db.audit(u, "foto_ia_analisada", { tipo: "food_diary", id: d.id, paciente: u.id });
  return { itens, observacao: String(saida?.observacao || "").slice(0, 300), em: agora() };
}
