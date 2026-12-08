// Corpus Intelligence · testes das integrações (Google Agenda e WhatsApp Business), LOCAL.
// As APIs do Google e da Meta são substituídas por um servidor simulado nesta máquina (porta 8799):
// o Worker só aceita esse desvio com PORTAL_DEV=1 (nunca em produção). Isto testa o NOSSO lado
// (assinatura do webhook, idempotência, autorização do paciente, fila, cifra, conflitos), não a Meta/Google reais.
//
// Rode depois de portal.test.mjs e agenda.test.mjs, com o wrangler iniciado assim:
//   wrangler dev --port 8787 --var TESTE_API_BASE:http://127.0.0.1:8799 --var WHATSAPP_TOKEN:tk-teste \
//     --var WHATSAPP_PHONE_NUMBER_ID:555000 --var WHATSAPP_APP_SECRET:segredo-app-teste --var WHATSAPP_VERIFY_TOKEN:verifica-teste \
//     --var GOOGLE_OAUTH_CLIENT_ID:cliente-teste --var GOOGLE_OAUTH_CLIENT_SECRET:segredo-google-teste
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const APP_SECRET = "segredo-app-teste", VERIFY = "verifica-teste";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, headers = {}, corpo } = {}) {
  const h = { ...headers };
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET" && quem) h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch(caminho.startsWith("http") ? caminho : API + caminho, { method: metodo, headers: h, body: corpo ?? (dados !== undefined ? JSON.stringify(dados) : undefined), redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc && quem) { const m = sc.match(/__Host-corpus_s=([^;]*)/); if (m) sess[quem] = m[1] ? `__Host-corpus_s=${m[1]}` : undefined; }
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, body: tipo.includes("json") ? await r.json() : await r.text(), headers: r.headers };
}
const diaUtil = n => { let d = new Date(Date.now() - 3 * 3600e3 + n * 864e5); while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 864e5); return d.toISOString().slice(0, 10); };
const espera = ms => new Promise(r => setTimeout(r, ms));
async function ate(cond, ms = 8000) { const fim = Date.now() + ms; while (Date.now() < fim) { const v = await cond(); if (v) return v; await espera(250); } return cond(); }
const ctx = {};

// ---------------------------------------------------------------- servidor simulado (Meta + Google)
const sim = { wa: [], eventos: new Map(), externos: [], revogados: 0, tokens: 0 };
const b64u = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const servidor = http.createServer(async (req, res) => {
  let corpo = ""; for await (const c of req) corpo += c;
  const u = new URL(req.url, "http://x"), p = u.pathname;
  const j = (o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (p === "/graph.facebook.com/v22.0/555000/messages" && req.method === "POST") {
    if (req.headers.authorization !== "Bearer tk-teste") return j({ error: { code: 190, message: "token" } }, 401);
    const m = JSON.parse(corpo); sim.wa.push(m);
    if (m.template?.name === "modelo_inexistente") return j({ error: { code: 132001, message: "Template name does not exist in the translation" } }, 404);
    return j({ messaging_product: "whatsapp", messages: [{ id: "wamid.T" + sim.wa.length }] });
  }
  if (p === "/oauth2.googleapis.com/token") {
    const f = new URLSearchParams(corpo); sim.tokens++;
    if (f.get("client_secret") !== "segredo-google-teste") return j({ error: "invalid_client" }, 401);
    if (f.get("grant_type") === "authorization_code") {
      if (!f.get("code_verifier")) return j({ error: "invalid_grant" }, 400);
      return j({ access_token: "at-1", expires_in: 3600, refresh_token: "rt-secreto-1", scope: "https://www.googleapis.com/auth/calendar.events openid https://www.googleapis.com/auth/userinfo.email", id_token: `${b64u({ alg: "none" })}.${b64u({ email: "breno.teste@gmail.test" })}.x` });
    }
    return j({ access_token: "at-2", expires_in: 3600 });
  }
  if (p === "/oauth2.googleapis.com/revoke") { sim.revogados++; return j({}); }
  const mEv = p.match(/^\/www\.googleapis\.com\/calendar\/v3\/calendars\/primary\/events(?:\/([a-v0-9]+))?$/);
  if (mEv) {
    if (!/^Bearer at-/.test(req.headers.authorization || "")) return j({ error: { message: "auth" } }, 401);
    const id = mEv[1];
    if (req.method === "GET" && !id) return j({ items: [...sim.eventos.values(), ...sim.externos] });
    if (req.method === "PUT") { if (!sim.eventos.has(id)) return j({ error: { message: "Not Found" } }, 404); const e = { ...JSON.parse(corpo), id, etag: '"e' + Date.now() + '"' }; e.start = { dateTime: e.start.dateTime + "-03:00" }; e.end = { dateTime: e.end.dateTime + "-03:00" }; sim.eventos.set(id, e); return j(e); }
    if (req.method === "POST") { const e = JSON.parse(corpo); if (sim.eventos.has(e.id)) return j({ error: { message: "duplicate" } }, 409); e.etag = '"e1"'; e.start = { dateTime: e.start.dateTime + "-03:00" }; e.end = { dateTime: e.end.dateTime + "-03:00" }; sim.eventos.set(e.id, e); return j(e); }
    if (req.method === "DELETE") { if (!sim.eventos.delete(id)) return j({ error: { message: "gone" } }, 410); res.writeHead(204); return res.end(); }
  }
  j({ error: "rota simulada inexistente " + p }, 404);
});
await new Promise(r => servidor.listen(8799, "127.0.0.1", r));
after(() => servidor.close());

const assinar = corpo => "sha256=" + crypto.createHmac("sha256", APP_SECRET).update(corpo).digest("hex");
const webhook = (obj, sig) => { const corpo = JSON.stringify(obj); return call(null, "/whatsapp/webhook", { metodo: "POST", corpo, headers: { "content-type": "application/json", "x-hub-signature-256": sig ?? assinar(corpo) } }); };
const entrada = value => ({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "555000" }, ...value } }] }] });
const tarefas = async id => (await call("admin", `/agenda/consultas/${id}`)).body.tarefas;

test("I01 · logins e estado das integrações (só nomes dos segredos, nunca valores)", async () => {
  let r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200, "rode antes portal.test.mjs com o mesmo TESTE_R");
  r = await call("breno", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `breno${R}@corpus.invalid`, senha: "Senhabreno2026x" } }); assert.equal(r.status, 200);
  const email = `delta${R}${Date.now()}@teste.invalid`;
  r = await call("delta", "/auth/cadastro", { metodo: "POST", dados: { nome: "Paciente Teste Delta", telefone: "31990000031", nascimento: "1990-03-03", senha: "senhaPac1", aceite: true, email } });
  assert.equal(r.status, 201);
  r = await call("delta", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email, senha: "senhaPac1" } }); assert.equal(r.status, 200);
  r = await call("admin", "/integracoes/estado");
  assert.equal(r.status, 200);
  assert.equal(r.body.whatsapp.configurado, true); assert.deepEqual(r.body.whatsapp.faltando, []);
  assert.match(r.body.whatsapp.webhook, /\/clinica\/api\/portal\/whatsapp\/webhook$/);
  assert.equal(r.body.google.configurado, true);
  const txt = JSON.stringify(r.body);
  for (const s of ["tk-teste", APP_SECRET, VERIFY, "segredo-google-teste"]) assert.ok(!txt.includes(s), "segredo nunca sai do servidor: " + s);
  r = await call("breno", "/integracoes/estado"); assert.equal(r.status, 403);
  r = await call("delta", "/integracoes/estado"); assert.equal(r.status, 403);
  ctx.dia = diaUtil(20);
  r = await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}`);
  ctx.breno = r.body.profissionais.find(p => p.nome === "Breno Freitas").id;
});

test("I02 · webhook: verificação da Meta e assinatura obrigatória", async () => {
  let r = await call(null, `/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=12345`);
  assert.equal(r.status, 200); assert.equal(r.body, "12345");
  r = await call(null, `/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=12345`);
  assert.equal(r.status, 403);
  r = await webhook(entrada({ statuses: [] }), "sha256=" + "0".repeat(64)); assert.equal(r.status, 401, "assinatura errada recusada");
  r = await webhook(entrada({ statuses: [] }), ""); assert.equal(r.status, 401, "sem assinatura recusado");
  r = await webhook(entrada({ statuses: [] })); assert.equal(r.status, 200);
});

test("I03 · automações: modelos da Meta configuráveis, nomes validados", async () => {
  let r = await call("admin", "/integracoes/whatsapp");
  assert.equal(r.body.automacoes.length, 6);
  assert.ok(r.body.automacoes.every(a => a.sugestao && a.variaveis.length));
  r = await call("admin", "/integracoes/whatsapp", { metodo: "PUT", dados: { automacoes: { confirmacao: { template: "Modelo Com Espaço" } } } });
  assert.equal(r.status, 400);
  r = await call("admin", "/integracoes/whatsapp", { metodo: "PUT", dados: { automacoes: {
    confirmacao: { template: "corpus_confirmacao", botoes: true }, lembrete_24h: { template: "corpus_lembrete_24h" }, lembrete_dia: { template: "corpus_lembrete_dia" },
    reagendamento: { template: "corpus_remarcacao" }, cancelamento: { template: "corpus_cancelamento" } } } });
  assert.equal(r.status, 200);
  r = await call("breno", "/integracoes/whatsapp", { metodo: "PUT", dados: { automacoes: {} } }); assert.equal(r.status, 403);
});

test("I04 · confirmação enviada só com autorização; consulta passa a aguardar resposta; lembretes seguem valendo", async () => {
  const antes = sim.wa.length;
  let r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Convidada Whats", telefone: "31990000020", data: ctx.dia, hora: "08:00", servico: "consulta", confirmada: false, whatsapp: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.cw = r.body.id;
  const msg = await ate(() => sim.wa.slice(antes).find(m => m.template?.name === "corpus_confirmacao"));
  assert.ok(msg, "modelo enviado para a API");
  assert.equal(msg.to, "5531990000020");
  assert.equal(msg.template.language.code, "pt_BR");
  const corpo = msg.template.components.find(c => c.type === "body").parameters.map(p => p.text);
  assert.equal(corpo[0], "Convidada"); assert.equal(corpo[2], "Breno Freitas"); assert.equal(corpo[3], ctx.dia.split("-").reverse().join("/")); assert.equal(corpo[4], "08:00");
  assert.ok(msg.template.components.some(c => c.type === "button" && c.parameters[0].payload === `CONFIRMAR:${ctx.cw}`));
  const c = await ate(async () => { const x = (await call("admin", `/agenda/consultas/${ctx.cw}`)).body.consulta; return x.status === "aguardando_confirmacao" && x; });
  assert.ok(c, "agendada → aguardando confirmação");
  const t = await tarefas(ctx.cw);
  assert.equal(t.find(x => x.tipo === "lembrete_24h" || x.kind === "lembrete_24h")?.situacao ?? t.find(x => (x.tipo || x.kind) === "lembrete_24h")?.status, "pendente", "lembrete continua programado");
  // sem autorização: nada é enviado, e o motivo fica registrado
  const n = sim.wa.length;
  const livre = (await call("admin", `/agenda/livres?profissional=${ctx.breno}&servico=consulta&data=${ctx.dia}`)).body.horarios.find(h => !["11:00", "14:00", "16:00"].includes(h));
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Sem Autorizacao", telefone: "31990000021", data: ctx.dia, hora: livre, servico: "consulta", confirmada: false } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.sem = r.body.id;
  const tf = await ate(async () => (await tarefas(ctx.sem)).find(x => (x.tipo || x.kind) === "confirmacao" && (x.situacao || x.status) === "ignorado"));
  assert.ok(tf, "tarefa ignorada");
  assert.match(JSON.stringify(tf), /autoriza/);
  assert.equal(sim.wa.length, n, "nenhuma mensagem sem autorização");
});

test("I05 · webhook: status de entrega e botão Confirmar (mesmo número, com ou sem o nono dígito)", async () => {
  // o simulador devolve o id wamid.T<posição>
  const pos = sim.wa.findIndex(m => m.template?.name === "corpus_confirmacao" && m.to === "5531990000020") + 1;
  let r = await webhook(entrada({ statuses: [{ id: "wamid.T" + pos, status: "delivered" }] }));
  r = await webhook(entrada({ statuses: [{ id: "wamid.T" + pos, status: "read" }] }));
  r = await webhook(entrada({ statuses: [{ id: "wamid.T" + pos, status: "delivered" }] }));
  r = await call("admin", "/integracoes/mensagens?filtro=enviadas");
  assert.equal(r.body.mensagens.find(m => m.consulta?.id === ctx.cw && m.modelo === "corpus_confirmacao").situacao, "lida", "status não volta atrás");
  // botão vindo de outro número: ignorado
  r = await webhook(entrada({ contacts: [{ wa_id: "5531988887777", profile: { name: "Outro" } }], messages: [{ from: "5531988887777", id: "wamid.IN1", type: "button", button: { payload: `CONFIRMAR:${ctx.cw}`, text: "Confirmar" } }] }));
  assert.equal(r.status, 200);
  assert.equal((await call("admin", `/agenda/consultas/${ctx.cw}`)).body.consulta.status, "aguardando_confirmacao", "outro número não confirma");
  // botão do próprio paciente, número sem o nono dígito (formato antigo do WhatsApp)
  const antes = sim.wa.length;
  const ev = entrada({ contacts: [{ wa_id: "553190000020" }], messages: [{ from: "553190000020", id: "wamid.IN2", type: "button", button: { payload: `CONFIRMAR:${ctx.cw}`, text: "Confirmar" } }] });
  r = await webhook(ev); assert.equal(r.status, 200);
  r = await webhook(ev); assert.equal(r.status, 200, "reenvio da Meta aceito");
  const det = (await call("admin", `/agenda/consultas/${ctx.cw}`)).body;
  assert.equal(det.consulta.status, "confirmada");
  assert.ok(det.historico.some(h => /whatsapp/i.test(JSON.stringify(h))), "histórico registra o canal");
  await ate(() => sim.wa.slice(antes).some(m => m.type === "text"));
  assert.equal(sim.wa.slice(antes).filter(m => m.type === "text").length, 1, "uma resposta só, mesmo com o evento repetido");
  assert.match(sim.wa.slice(antes).find(m => m.type === "text").text.body, /confirmada/i);
});

test("I06 · SAIR bloqueia mensagens automáticas daquele número", async () => {
  let r = await webhook(entrada({ messages: [{ from: "5531990000020", id: "wamid.IN3", type: "text", text: { body: "sair" } }] }));
  assert.equal(r.status, 200);
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Convidada Whats", telefone: "31990000020", data: ctx.dia, hora: "11:00", servico: "consulta", confirmada: false, whatsapp: true } });
  const id = r.body.id;
  const tf = await ate(async () => (await tarefas(id)).find(x => (x.tipo || x.kind) === "confirmacao" && (x.situacao || x.status) === "ignorado"));
  assert.match(JSON.stringify(tf), /SAIR/);
  r = await call("admin", "/integracoes/mensagens?filtro=recebidas");
  assert.ok(r.body.mensagens.some(m => m.texto === "sair"));
});

test("I07 · erro permanente da Meta não repete e aparece nas falhas", async () => {
  await call("admin", "/integracoes/whatsapp", { metodo: "PUT", dados: { automacoes: { cancelamento: { template: "modelo_inexistente" } } } });
  let r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Pessoa Cancela", telefone: "31990000022", data: ctx.dia, hora: "16:00", servico: "consulta", whatsapp: true } });
  const id = r.body.id;
  r = await call("admin", `/agenda/consultas/${id}/situacao`, { metodo: "POST", dados: { status: "cancelada", motivo: "teste" } });
  assert.equal(r.status, 200);
  const tf = await ate(async () => (await tarefas(id)).find(x => (x.tipo || x.kind) === "cancelamento" && (x.situacao || x.status) === "falhou"));
  assert.ok(tf, "falhou de vez, sem esperar 5 tentativas");
  r = await call("admin", "/integracoes/mensagens?filtro=falhas");
  assert.ok(r.body.mensagens.some(m => m.modelo === "modelo_inexistente" && /132001/.test(m.erro)));
});

test("I08 · Google Agenda: conexão OAuth com state de uso único e PKCE", async () => {
  let r = await call("breno", "/integracoes/google");
  assert.equal(r.body.configurado, true); assert.equal(r.body.conta, null);
  r = await call("admin", "/integracoes/google/conectar", { metodo: "POST", dados: {} }); assert.equal(r.status, 403, "admin não conecta agenda de ninguém");
  r = await call("breno", "/integracoes/google/conectar", { metodo: "POST", dados: {} });
  const u = new URL(r.body.url);
  assert.equal(u.host, "accounts.google.com");
  assert.equal(u.searchParams.get("access_type"), "offline");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.match(u.searchParams.get("scope"), /calendar\.events/);
  const state = u.searchParams.get("state");
  r = await call(null, `/google/retorno?state=${state}&code=codigo-teste`);
  assert.equal(r.status, 302); assert.match(r.headers.get("location"), /#perfil\/google-ok$/);
  r = await call(null, `/google/retorno?state=${state}&code=codigo-teste`);
  assert.match(r.headers.get("location"), /google-erro-expirado/, "state não pode ser reutilizado");
  r = await call("breno", "/integracoes/google");
  assert.equal(r.body.conta.status, "ativo"); assert.equal(r.body.conta.email, "breno.teste@gmail.test");
  assert.ok(!JSON.stringify(r.body).includes("rt-secreto"), "token nunca volta para o navegador");
  // as consultas futuras do Breno vão para a agenda dele, sem dados sensíveis
  const ev = await ate(() => sim.eventos.get("cc" + ctx.cw.replace(/-/g, "")));
  assert.ok(ev, "evento criado com o id da consulta");
  assert.match(ev.summary, /^Consulta nutricional · Convidada W\.$/);
  assert.ok(!JSON.stringify(ev).includes("31990000020"), "sem telefone no evento");
  assert.equal(ev.start.dateTime, `${ctx.dia}T08:00:00-03:00`);
});

test("I09 · compromissos do Google bloqueiam o horário; encaixe pela equipe continua possível", async () => {
  sim.externos.push({ id: "pessoal1", status: "confirmed", start: { dateTime: `${ctx.dia}T14:00:00-03:00` }, end: { dateTime: `${ctx.dia}T15:00:00-03:00` } },
    { id: "livre1", status: "confirmed", transparency: "transparent", start: { dateTime: `${ctx.dia}T15:00:00-03:00` }, end: { dateTime: `${ctx.dia}T16:00:00-03:00` } });
  let r = await call("breno", "/integracoes/google/sincronizar", { metodo: "POST", dados: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.ocupados, 1, "evento 'livre' não bloqueia");
  r = await call("admin", `/agenda/livres?profissional=${ctx.breno}&servico=consulta&data=${ctx.dia}`);
  assert.ok(!r.body.horarios.includes("14:00"), "14:00 sai da lista");
  r = await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}&profissional=${ctx.breno}`);
  assert.deepEqual(r.body.externos.map(x => [x.inicio, x.fim]), [["14:00", "15:00"]]);
  assert.ok(!JSON.stringify(r.body.externos).includes("pessoal1"), "sem detalhes do compromisso pessoal");
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Conflito Google", telefone: "31990000023", data: ctx.dia, hora: "14:00", servico: "consulta" } });
  assert.equal(r.status, 409); assert.equal(r.body.erro, "conflito_google");
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Conflito Google", telefone: "31990000023", data: ctx.dia, hora: "14:00", servico: "consulta", foraDoHorario: true } });
  assert.equal(r.status, 200, "encaixe consciente"); ctx.enc = r.body.id;
});

test("I10 · o banco é a agenda oficial: evento movido no Google volta; cancelamento apaga o evento", async () => {
  const id = "cc" + ctx.cw.replace(/-/g, ""), ev = sim.eventos.get(id);
  sim.eventos.set(id, { ...ev, start: { dateTime: `${ctx.dia}T10:00:00-03:00` }, end: { dateTime: `${ctx.dia}T11:00:00-03:00` } });
  let r = await call("breno", "/integracoes/google/sincronizar", { metodo: "POST", dados: {} });
  assert.equal(r.body.corrigidos, 1);
  assert.ok(await ate(() => sim.eventos.get(id).start.dateTime === `${ctx.dia}T08:00:00-03:00`), "voltou ao horário do sistema");
  r = await call("admin", `/agenda/consultas/${ctx.enc}/situacao`, { metodo: "POST", dados: { status: "cancelada" } });
  assert.ok(await ate(() => !sim.eventos.has("cc" + ctx.enc.replace(/-/g, ""))), "evento removido ao cancelar");
});

test("I11 · paciente escolhe receber ou não mensagens; desconectar revoga o acesso do Google", async () => {
  let r = await call("delta", "/integracoes/preferencias");
  assert.equal(r.status, 200); assert.equal(r.body.whatsapp, false, "padrão: sem autorização");
  r = await call("delta", "/integracoes/preferencias", { metodo: "PUT", dados: { whatsapp: true, posConsulta: true } });
  assert.equal(r.body.whatsapp, true); assert.equal(r.body.posConsulta, true);
  r = await call("breno", "/integracoes/preferencias"); assert.equal(r.status, 404);
  const rev = sim.revogados;
  r = await call("breno", "/integracoes/google/desconectar", { metodo: "POST", dados: {} });
  assert.equal(r.status, 200); assert.equal(sim.revogados, rev + 1, "token revogado no Google");
  r = await call("breno", "/integracoes/google"); assert.equal(r.body.conta, null);
  r = await call("admin", `/agenda/livres?profissional=${ctx.breno}&servico=consulta&data=${ctx.dia}`);
  assert.ok(r.body.horarios.includes("15:00") || r.body.horarios.length > 0);
  r = await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}&profissional=${ctx.breno}`);
  assert.equal(r.body.externos.length, 0, "ocupados do Google apagados");
});
