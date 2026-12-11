// Corpus Connect · Central de exames: pedido → coleta → laudo do paciente → análise → resultados → concluído.
// LOCAL. Rode depois de portal.test.mjs (mesmo TESTE_R), com o wrangler dev ligado.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, corpo, tipo } = {}) {
  const h = {};
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET") h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  if (tipo) h["content-type"] = tipo;
  const r = await fetch(API + caminho, { method: metodo, headers: h, body: corpo ?? (dados !== undefined ? JSON.stringify(dados) : undefined), redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc) { const m = sc.match(/(__Host-corpus_[a-z])=([^;]*)/); if (m) sess[quem] = m[2] ? `${m[1]}=${m[2]}` : undefined; }
  return { status: r.status, body: (r.headers.get("content-type") || "").includes("json") ? await r.json() : await r.text() };
}
const ctx = {};
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("E01 · logins e paciente", async () => {
  for (const s of ["breno", "valeria"]) assert.equal((await call(s, "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `${s}${R}@corpus.invalid`, senha: `Senha${s}2026x` } })).status, 200, s);
  assert.equal((await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "novaSenha2" } })).status, 200);
  const p = await call("breno", "/prof/pacientes");
  ctx.alfa = p.body.pacientes.find(x => /alfa/i.test(x.nome))?.id; assert.ok(ctx.alfa);
});

test("E02 · pedido liberado chega ao paciente com preparo e etapas", async () => {
  let r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "pedido_exames", titulo: "Check-up nutricional", data: hoje, liberar: true,
    conteudo: { exames: ["Hemograma completo", "Ferritina"], avaliacoes: ["bioimpedancia"], jejum: "Jejum de 8 horas.", preparo: "Venha com roupa leve.", prazo: "" } } });
  assert.equal(r.status, 200); ctx.ped = r.body.id;
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "pedido_exames", titulo: "Rascunho", data: hoje, conteudo: { exames: ["TSH"] } } });
  ctx.rascunho = r.body.id;
  r = await call("alfa", "/paciente/exames");
  assert.equal(r.status, 200);
  const p = r.body.pedidos.find(x => x.id === ctx.ped);
  assert.ok(p); assert.equal(p.fluxo.status, "solicitado"); assert.deepEqual(p.conteudo.avaliacoes, ["bioimpedancia"]);
  assert.ok(!r.body.pedidos.some(x => x.id === ctx.rascunho), "rascunho não liberado não aparece");
  r = await call("alfa", `/paciente/exames/${ctx.rascunho}/etapa`, { metodo: "POST", dados: { acao: "agendar", data: hoje } });
  assert.equal(r.status, 404);
});

test("E03 · paciente marca a coleta e envia o laudo; profissional recebe", async () => {
  let r = await call("alfa", `/paciente/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { acao: "agendar", data: hoje, laboratorio: "Lab Centro" } });
  assert.equal(r.status, 200);
  r = await call("alfa", `/paciente/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { acao: "coletei", data: "2099-01-01" } });
  assert.equal(r.status, 400, "coleta no futuro é recusada");
  r = await call("alfa", `/paciente/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { acao: "coletei", data: hoje } });
  assert.equal(r.status, 200);
  r = await call("alfa", `/paciente/exames/${ctx.ped}/laudo`, { metodo: "PUT", corpo: Buffer.from("não é pdf"), tipo: "application/pdf" });
  assert.equal(r.status, 415);
  r = await call("alfa", `/paciente/exames/${ctx.ped}/laudo`, { metodo: "PUT", corpo: PDF, tipo: "application/pdf" });
  assert.equal(r.status, 200); ctx.doc = r.body.id;
  r = await call("breno", "/prof/exames/central");
  const p = r.body.pedidos.find(x => x.id === ctx.ped);
  assert.equal(p.fluxo.status, "laudo"); assert.equal(p.fluxo.laboratorio, "Lab Centro"); assert.equal(p.laudos.length, 1);
  assert.ok(p.fluxo.eventos.some(e => e.quem === "paciente" && e.acao === "coletei"));
  // o profissional do pedido abre o laudo; outro profissional não
  r = await call("breno", `/documentos/${ctx.doc}/link`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  r = await call("valeria", `/documentos/${ctx.doc}/link`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 403);
  r = await call("valeria", "/prof/exames/central");
  assert.ok(!r.body.pedidos.some(x => x.id === ctx.ped));
  r = await call("valeria", `/prof/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { status: "concluido" } });
  assert.equal(r.status, 403);
  // o paciente vê o próprio laudo
  r = await call("alfa", `/documentos/${ctx.doc}/link`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
});

test("E04 · análise, resultados ligados ao pedido e conclusão", async () => {
  let r = await call("breno", `/prof/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { status: "analise" } });
  assert.equal(r.status, 200);
  r = await call("alfa", `/paciente/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { acao: "coletei", data: hoje } });
  assert.equal(r.status, 400, "com o profissional, o paciente não muda a etapa");
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "exames", titulo: "Resultados", data: hoje, conteudo: { coleta: hoje, pedidoId: ctx.ped, itens: [{ exame: "Ferritina", valor: "80", unidade: "ng/mL" }] } } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/exames/paciente/${ctx.alfa}`);
  assert.equal(r.body.pedidos.find(x => x.id === ctx.ped).fluxo.status, "resultados");
  // editar o pedido não apaga o andamento
  r = await call("breno", `/prof/nutri/item/${ctx.ped}`, { metodo: "PUT", dados: { titulo: "Check-up nutricional", data: hoje, conteudo: { exames: ["Hemograma completo"] } } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { status: "concluido" } });
  assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/exames");
  const p = r.body.pedidos.find(x => x.id === ctx.ped);
  assert.equal(p.fluxo.status, "concluido"); assert.equal(p.laudos.length, 1);
  r = await call("breno", `/prof/exames/${ctx.ped}/etapa`, { metodo: "POST", dados: { status: "inventado" } });
  assert.equal(r.status, 400);
});

test("E05 · avaliações do consultório no pedido: baixa automática, manual e dispensa", async () => {
  let r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "pedido_exames", titulo: "Avaliação de retorno", data: hoje, liberar: true,
    conteudo: { exames: [], outros: "", avaliacoes: ["recordatorio", "fotos", "questionario"] } } });
  assert.equal(r.status, 200); const ped = r.body.id;
  const ver = async () => (await call("breno", `/prof/exames/paciente/${ctx.alfa}`)).body.pedidos.find(x => x.id === ped);
  let p = await ver();
  const rec = p.avaliacoes.find(a => a.chave === "recordatorio");
  assert.equal(rec.status, "pendente"); assert.equal(rec.ferramenta, "recordatorio");
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "recordatorio", titulo: "Recordatório 24 h", data: hoje, conteudo: { refeicoes: [], obs: "teste" } } });
  assert.equal(r.status, 200);
  p = await ver();
  assert.equal(p.avaliacoes.find(a => a.chave === "recordatorio").status, "feito");
  assert.equal(p.avaliacoes.find(a => a.chave === "recordatorio").itemId, r.body.id);
  assert.ok(p.fluxo.eventos.some(e => e.acao === "aval_ok" && e.chave === "recordatorio"));
  assert.equal((await call("valeria", `/prof/exames/${ped}/avaliacao`, { metodo: "POST", dados: { chave: "fotos", valor: "feito" } })).status, 403, "outro profissional não mexe");
  assert.equal((await call("breno", `/prof/exames/${ped}/avaliacao`, { metodo: "POST", dados: { chave: "antropometria", valor: "feito" } })).status, 400, "avaliação fora do pedido");
  assert.equal((await call("breno", `/prof/exames/${ped}/avaliacao`, { metodo: "POST", dados: { chave: "fotos", valor: "talvez" } })).status, 400);
  for (const [chave, valor] of [["fotos", "feito"], ["questionario", "dispensado"]]) assert.equal((await call("breno", `/prof/exames/${ped}/avaliacao`, { metodo: "POST", dados: { chave, valor } })).status, 200);
  p = await ver();
  assert.ok(p.avaliacoes.every(a => a.status !== "pendente"));
  assert.equal(p.fluxo.status, "resultados", "pedido só de avaliações avança sozinho");
  r = await call("alfa", "/paciente/exames");
  const pp = r.body.pedidos.find(x => x.id === ped);
  assert.equal(pp.avaliacoes.length, 3); assert.ok(pp.avaliacoes.every(a => a.itemId === undefined), "paciente não recebe ids internos");
  // desfazer volta a pendente, mas não rebaixa a etapa
  assert.equal((await call("breno", `/prof/exames/${ped}/avaliacao`, { metodo: "POST", dados: { chave: "fotos", valor: "pendente" } })).status, 200);
  p = await ver();
  assert.equal(p.avaliacoes.find(a => a.chave === "fotos").status, "pendente"); assert.equal(p.fluxo.status, "resultados");
});

test("E06 · pedido emitido: assinatura, código de verificação e conferência pública", async () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]);
  assert.equal((await call("breno", "/prof/assinatura", { metodo: "PUT", corpo: Buffer.from("texto"), tipo: "image/png" })).status, 415);
  assert.equal((await call("breno", "/prof/assinatura", { metodo: "PUT", corpo: PNG, tipo: "image/png" })).status, 200);
  assert.equal((await call("alfa", "/prof/assinatura", { metodo: "PUT", corpo: PNG, tipo: "image/png" })).status, 403, "paciente não envia assinatura");
  let r = await call("breno", `/prof/exames/${ctx.ped}/emitir`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200); assert.match(r.body.codigo, /^[2-9A-HJKMNP-Z]{5}-[2-9A-HJKMNP-Z]{5}$/); assert.equal(r.body.assinatura, true);
  const cod = r.body.codigo;
  assert.equal((await call("breno", `/prof/exames/${ctx.ped}/emitir`, { metodo: "POST", dados: {} })).body.codigo, cod, "mesmo conteúdo, mesmo código");
  assert.equal((await call("valeria", `/prof/exames/${ctx.ped}/emitir`, { metodo: "POST", dados: {} })).status, 403, "outro profissional não emite");
  r = await call("alfa", `/paciente/exames/${ctx.ped}/emitir`, { metodo: "POST", dados: {} });
  assert.equal(r.body.codigo, cod);
  r = await fetch(`${API}/paciente/exames/${ctx.ped}/assinatura`, { headers: { cookie: sess.alfa } });
  assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/png");
  assert.equal((await call("alfa", `/paciente/exames/${ctx.rascunho}/emitir`, { metodo: "POST", dados: {} })).status, 404, "pedido não liberado");
  // conferência pública, sem login
  r = await call("anon", `/validar/${cod}`);
  assert.equal(r.status, 200); assert.equal(r.body.valido, true); assert.equal(r.body.situacao, "vigente");
  assert.ok(r.body.exames.length >= 1); assert.ok(!/alfa/i.test(r.body.paciente), "só iniciais"); assert.ok(r.body.profissional);
  assert.equal((await call("anon", "/validar/ZZZZZ-ZZZZZ")).body.valido, false);
  // nova versão do pedido gera outro código e a anterior aparece como substituída
  const it = (await call("breno", `/prof/nutri/item/${ctx.ped}`)).body.item;
  assert.equal((await call("breno", `/prof/nutri/item/${ctx.ped}`, { metodo: "PUT", dados: { titulo: it.titulo, data: it.data, conteudo: { ...it.conteudo, exames: [...it.conteudo.exames, "TSH"] } } })).status, 200);
  const novo = (await call("breno", `/prof/exames/${ctx.ped}/emitir`, { metodo: "POST", dados: {} })).body.codigo;
  assert.notEqual(novo, cod);
  assert.equal((await call("anon", `/validar/${cod}`)).body.situacao, "substituido");
  r = await call("anon", `/validar/${novo.replace("-", "")}`);
  assert.equal(r.body.situacao, "vigente"); assert.ok(r.body.exames.includes("TSH"));
  assert.equal((await call("breno", "/prof/assinatura", { metodo: "DELETE" })).status, 200);
  assert.equal((await fetch(`${API}/paciente/exames/${ctx.ped}/assinatura`, { headers: { cookie: sess.alfa } })).status, 404);
});
