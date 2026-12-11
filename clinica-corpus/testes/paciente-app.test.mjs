// Corpus Connect · app do paciente: chat com status de leitura, lista de compras, check de refeição do plano
// e pré-consulta ampliada. LOCAL. Rode depois de portal.test.mjs (mesmo TESTE_R), com o wrangler dev ligado.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, headers = {}, corpo } = {}) {
  const h = { ...headers };
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET") h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch(API + caminho, { method: metodo, headers: h, body: dados !== undefined ? JSON.stringify(dados) : corpo, redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc) { const m = sc.match(/(__Host-corpus_[a-z])=([^;]*)/); if (m) sess[quem] = m[2] ? `${m[1]}=${m[2]}` : undefined; }
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, body: tipo.includes("json") ? await r.json() : await r.arrayBuffer(), tipo };
}
const diaUtil = n => { let d = new Date(Date.now() - 3 * 3600e3 + n * 864e5); while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 864e5); return d.toISOString().slice(0, 10); };
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const ctx = {};
// JPEG mínimo (cabeçalho válido)
const JPG = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]);

test("A01 · logins e paciente com consulta marcada com o Breno", async () => {
  let r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200, "rode antes portal.test.mjs com o mesmo TESTE_R");
  for (const s of ["breno", "valeria", "viviane"]) {
    r = await call(s, "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `${s}${R}@corpus.invalid`, senha: `Senha${s}2026x` } }); assert.equal(r.status, 200, s);
  }
  const email = `app${R}${Date.now()}@teste.invalid`;
  r = await call("pac", "/auth/cadastro", { metodo: "POST", dados: { nome: "Paciente Teste App", telefone: "31990000071", nascimento: "1992-02-02", senha: "senhaPac1", aceite: true, email } });
  assert.equal(r.status, 201);
  r = await call("pac", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email, senha: "senhaPac1" } }); assert.equal(r.status, 200);
  ctx.pac = (await call("pac", "/auth/eu")).body.id;
  const dia = diaUtil(20);
  r = await call("pac", `/paciente/horarios?profissional=breno&servico=consulta&data=${dia}`);
  r = await call("pac", "/paciente/consultas", { metodo: "POST", dados: { profissional: "breno", servico: "consulta", data: dia, hora: r.body.horarios[0], chave: crypto.randomUUID() } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.ap = r.body.id;
  ctx.breno = (await call("breno", "/auth/eu")).body.profissional.id;
  ctx.viviane = (await call("viviane", "/auth/eu")).body.profissional.id;
});

test("A02 · chat: só com quem atende, status de leitura e notificação", async () => {
  let r = await call("pac", "/paciente/chat");
  assert.equal(r.status, 200); assert.deepEqual(r.body.conversas.map(c => c.id), [ctx.breno], "só o profissional com consulta marcada");
  r = await call("pac", `/paciente/chat/${ctx.viviane}`, { metodo: "POST", dados: { texto: "oi" } });
  assert.equal(r.status, 403, "sem consulta com a Viviane, não há chat");
  r = await call("pac", `/paciente/chat/${ctx.breno}`, { metodo: "POST", dados: { texto: "" } }); assert.equal(r.status, 400, "mensagem vazia");
  r = await call("pac", `/paciente/chat/${ctx.breno}`, { metodo: "POST", dados: { texto: "Posso trocar o arroz por batata?" } }); assert.equal(r.status, 200); ctx.m1 = r.body.id;
  r = await call("pac", `/paciente/chat/${ctx.breno}`, { metodo: "POST", dados: { texto: "Foto do prato", temFoto: true } }); ctx.m2 = r.body.id;
  r = await call("pac", `/paciente/chat/foto/${ctx.m2}`, { metodo: "PUT", corpo: JPG, headers: { "content-type": "image/jpeg" } }); assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call("pac", `/paciente/chat/foto/${ctx.m2}`, { metodo: "PUT", corpo: JPG, headers: { "content-type": "image/jpeg" } }); assert.equal(r.status, 403, "foto não é trocada depois de enviada");
  r = await call("pac", `/paciente/chat/${ctx.breno}`);
  assert.equal(r.body.mensagens.length, 2); assert.ok(r.body.mensagens.every(m => m.minha && !m.lida), "enviadas, ainda não lidas");
  // profissional: uma notificação só (não uma por mensagem), lista com 2 não lidas
  r = await call("breno", "/notificacoes"); assert.equal(r.body.notificacoes.filter(n => n.titulo === "Nova mensagem no chat").length, 1);
  r = await call("breno", "/prof/chat"); const c = r.body.conversas.find(x => x.id === ctx.pac); assert.equal(c.naoLidas, 2); assert.equal(c.nome, "Paciente Teste App");
  r = await call("breno", `/prof/chat/foto/${ctx.m2}`); assert.equal(r.status, 200); assert.equal(r.tipo, "image/jpeg");
  r = await call("breno", `/prof/chat/${ctx.pac}`); assert.equal(r.body.mensagens.length, 2);
  r = await call("pac", `/paciente/chat/${ctx.breno}`); assert.ok(r.body.mensagens.every(m => m.lida), "lidas depois que o profissional abriu");
  r = await call("breno", `/prof/chat/${ctx.pac}`, { metodo: "POST", dados: { texto: "Pode sim, na mesma medida da lista de substituições." } }); assert.equal(r.status, 200);
  r = await call("pac", "/paciente/chat"); assert.equal(r.body.naoLidas, 1);
  r = await call("pac", `/paciente/chat/${ctx.breno}`); assert.equal(r.body.mensagens.at(-1).minha, false);
  r = await call("pac", "/paciente/chat"); assert.equal(r.body.naoLidas, 0, "abrir a conversa marca como lida");
  r = await call("breno", `/prof/chat/${ctx.pac}`); assert.ok(r.body.mensagens.at(-1).lida, "o profissional vê que o paciente leu");
});

test("A03 · chat: isolamento entre profissionais, admin sem acesso e auditoria sem conteúdo", async () => {
  let r = await call("valeria", `/prof/chat/${ctx.pac}`); assert.equal(r.status, 403, "outro profissional não lê a conversa");
  r = await call("valeria", `/prof/chat/foto/${ctx.m2}`); assert.equal(r.status, 403);
  r = await call("valeria", "/prof/chat"); assert.ok(!r.body.conversas.some(c => c.id === ctx.pac));
  r = await call("admin", `/prof/chat/${ctx.pac}`); assert.equal(r.status, 403, "administração não lê o chat");
  r = await call("admin", `/paciente/chat/${ctx.breno}`); assert.equal(r.status, 403);
  r = await call("admin", "/admin/auditoria?acao=chat_mensagem_enviada");
  assert.ok(r.body.registros.length >= 3);
  assert.ok(!JSON.stringify(r.body).includes("arroz"), "a auditoria não guarda o texto da mensagem");
  r = await call("admin", "/admin/auditoria?acao=chat_visualizado"); assert.ok(r.body.registros.length >= 1);
  r = await call("pac", "/paciente/exportar"); assert.equal(r.body.mensagens.length, 3, "conversas entram na exportação LGPD");
});

test("A04 · check de refeição do plano e lista de compras", async () => {
  // plano liberado com duas refeições
  let r = await call("breno", `/prof/nutri/paciente/${ctx.pac}`, { metodo: "POST", dados: { tipo: "plano", titulo: "Plano", liberar: true, conteudo: { modo: "calculado", refeicoes: [
    { tipo: "cafe", nome: "Café da manhã", hora: "07:00", itens: [{ nome: "Pão francês", g: 50, gr: "cereais", b: { kcal: 300 } }, { nome: "Ovo cozido", g: 50, gr: "carnes", b: { kcal: 146 } }] },
    { tipo: "almoco", nome: "Almoço", hora: "12:30", itens: [{ nome: "Arroz branco cozido", g: 100, gr: "cereais", b: { kcal: 128 } }, { nome: "Peito de frango grelhado", g: 120, gr: "carnes", b: { kcal: 159 } }, { nome: "Alface", g: 30, gr: "hortalicas", b: { kcal: 11 } }] }] } } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.plano = r.body.id;
  r = await call("pac", "/paciente/diario", { metodo: "POST", dados: { data: hojeBR(), hora: "07:10", refeicao: "cafe", planoRef: `${ctx.plano}:0` } });
  assert.equal(r.status, 200, "check sem texto nem foto vale quando aponta para a refeição do plano"); ctx.ck = r.body.id;
  r = await call("pac", "/paciente/diario", { metodo: "POST", dados: { data: hojeBR(), refeicao: "cafe", planoRef: `${ctx.plano}:9` } }); assert.equal(r.status, 400, "refeição inexistente");
  r = await call("pac", "/paciente/diario", { metodo: "POST", dados: { data: hojeBR(), refeicao: "cafe", planoRef: `${crypto.randomUUID()}:0` } }); assert.equal(r.status, 400, "plano de outra pessoa ou inexistente");
  r = await call("pac", "/paciente/diario"); assert.equal(r.body.diario.find(x => x.id === ctx.ck).planoRef, `${ctx.plano}:0`);
  r = await call("breno", `/prof/nutri/paciente/${ctx.pac}`); assert.equal(r.body.diario.find(x => x.id === ctx.ck).planoRef, `${ctx.plano}:0`, "o profissional vê o check");
  // compras
  r = await call("pac", "/paciente/compras"); assert.deepEqual(r.body.compras, { plano: null, marcados: {}, extras: [] });
  r = await call("pac", "/paciente/compras", { metodo: "PUT", dados: { plano: ctx.plano, marcados: { "pao frances": true, "<script>": true, "x": "sim" }, extras: [{ nome: "Temperos", cat: "mercearia" }, { nome: "", cat: "x" }, { nome: "Papel", cat: "invalida" }] } });
  assert.equal(r.status, 200);
  r = await call("pac", "/paciente/compras");
  assert.deepEqual(Object.keys(r.body.compras.marcados), ["pao frances"], "só chaves válidas e marcadas");
  assert.deepEqual(r.body.compras.extras.map(x => [x.nome, x.cat]), [["Temperos", "mercearia"], ["Papel", "mercearia"]]);
  r = await call("breno", "/paciente/compras"); assert.equal(r.status, 403, "rota só do paciente");
});

test("A05 · pré-consulta ampliada vai só para o profissional da consulta", async () => {
  let r = await call("pac", `/paciente/consultas/${ctx.ap}/pre-consulta`, { metodo: "PUT", dados: { acorda: "06:30", dorme: "23:00", rotina: "Trabalho das 8h às 17h", preferencias: "Frutas", aversoes: "Fígado", saciedade: 2, dificuldade: 4, dificuldadeTexto: "Lanche da tarde", objetivo: "Mais disposição", saciedadeInvalida: 9 } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call("pac", `/paciente/consultas/${ctx.ap}/pre-consulta`, { metodo: "PUT", dados: { saciedade: 9 } }); assert.equal(r.status, 400, "nota fora da escala não conta como resposta");
  r = await call("pac", "/paciente/consultas"); assert.equal(r.body.consultas.find(c => c.id === ctx.ap).preConsulta, true);
  r = await call("breno", `/agenda/consultas/${ctx.ap}`);
  const p = r.body.preConsulta || r.body.consulta?.preConsulta;
  assert.ok(p, JSON.stringify(r.body).slice(0, 300));
  assert.equal(p.complemento.aversoes, "Fígado"); assert.equal(p.complemento.dificuldadeNivel, "Difícil"); assert.equal(p.complemento.saciedadeTexto, "Fome frequente");
  r = await call("pac", `/paciente/consultas/${ctx.ap}/pre-consulta`, { metodo: "PUT", dados: { objetivo: "Mais disposição e sono" } });
  r = await call("pac", `/paciente/consultas/${ctx.ap}/pre-consulta`); assert.equal(r.body.preConsulta.complemento.aversoes, "Fígado", "atualizar só o básico mantém o complemento");
});
