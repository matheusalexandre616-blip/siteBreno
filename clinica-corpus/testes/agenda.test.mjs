// Corpus Intelligence · testes da agenda e do motor de agendamento (API real + banco real, LOCAL)
// Rode DEPOIS de portal.test.mjs, com o mesmo TESTE_R (ex.: TESTE_R=demo), para reaproveitar as contas:
//   TESTE_R=demo node --test clinica-corpus/testes/portal.test.mjs clinica-corpus/testes/agenda.test.mjs
// Todos os dados são fictícios. Nunca rode contra o site publicado.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados } = {}) {
  const h = {};
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET") h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch(caminho.startsWith("http") ? caminho : API + caminho, { method: metodo, headers: h, body: dados !== undefined ? JSON.stringify(dados) : undefined, redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc) { const m = sc.match(/__Host-corpus_s=([^;]*)/); if (m) sess[quem] = m[1] ? `__Host-corpus_s=${m[1]}` : undefined; }
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, body: tipo.includes("json") ? await r.json() : await r.text(), headers: r.headers };
}
// dia útil daqui a n dias (sem sábado e domingo), no fuso de Brasília
const diaUtil = n => { let d = new Date(Date.now() - 3 * 3600e3 + n * 864e5); while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 864e5); return d.toISOString().slice(0, 10); };
const uuid = () => crypto.randomUUID();
const espera = ms => new Promise(r => setTimeout(r, ms));
const ctx = {};

test("A01 · logins e visão inicial da agenda", async () => {
  let r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200, "rode antes portal.test.mjs com o mesmo TESTE_R");
  for (const s of ["breno", "valeria"]) { r = await call(s, "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `${s}${R}@corpus.invalid`, senha: `Senha${s}2026x` } }); assert.equal(r.status, 200, s); }
  const email = `gama${R}${Date.now()}@teste.invalid`;
  r = await call("gama", "/auth/cadastro", { metodo: "POST", dados: { nome: "Paciente Teste Gama", telefone: "31990000009", nascimento: "1988-02-02", senha: "senhaPac1", aceite: true, email } });
  assert.equal(r.status, 201);
  r = await call("gama", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email, senha: "senhaPac1" } }); assert.equal(r.status, 200);
  ctx.dia = diaUtil(15);
  r = await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}`);
  assert.equal(r.status, 200);
  assert.equal(Object.keys(r.body.situacoes).length, 9, "9 situações");
  assert.equal(r.body.profissionais.length, 4);
  ctx.breno = r.body.profissionais.find(p => p.nome === "Breno Freitas").id;
  ctx.valeria = r.body.profissionais.find(p => p.nome === "Valéria Dornelas").id;
  assert.ok(r.body.indicadores.disponiveis > 0, "horários disponíveis calculados");
  r = await call("breno", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}`);
  assert.equal(r.body.profissionais.length, 1, "profissional vê só a própria agenda");
  r = await call("gama", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}`);
  assert.equal(r.status, 403, "paciente não acessa a agenda da clínica");
});

test("A02 · criar consulta, idempotência e conflito", async () => {
  const chave = uuid();
  const nova = { profissional_id: ctx.breno, nome: "Convidado Teste", telefone: "31990000010", email: "convidado@teste.invalid", data: ctx.dia, hora: "10:00", servico: "consulta", chave, confirmada: false };
  let r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: nova });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.c1 = r.body.id;
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: nova });
  assert.equal(r.body.id, ctx.c1, "mesma chave devolve a mesma consulta"); assert.equal(r.body.repetido, true);
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { ...nova, chave: uuid(), hora: "10:30" } });
  assert.equal(r.status, 409, "sobreposição recusada"); assert.equal(r.body.erro, "conflito");
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { ...nova, chave: uuid(), profissional_id: ctx.valeria, hora: "10:00" } });
  assert.equal(r.status, 200, "outro profissional no mesmo horário pode"); ctx.cVal = r.body.id;
});

test("A03 · intervalo entre consultas e duração por serviço", async () => {
  let r = await call("admin", "/agenda/servicos/consulta", { metodo: "PUT", dados: { duracao: 60, intervalo: 15 } }); assert.equal(r.status, 200);
  r = await call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Convidado Dois", telefone: "31990000011", data: ctx.dia, hora: "11:00", servico: "consulta", chave: uuid() } });
  assert.equal(r.status, 409, "colado na anterior sem respeitar o intervalo");
  r = await call("admin", `/agenda/livres?profissional=${ctx.breno}&servico=consulta&data=${ctx.dia}`);
  assert.ok(!r.body.horarios.includes("11:00") && !r.body.horarios.includes("10:30"));
  r = await call("breno", "/agenda/servicos/consulta", { metodo: "PUT", dados: { duracao: 50, intervalo: 0 } });
  assert.equal(r.status, 403, "profissional não muda duração da clínica");
  r = await call("admin", "/agenda/servicos/consulta", { metodo: "PUT", dados: { duracao: 60, intervalo: 0 } }); assert.equal(r.status, 200);
  r = await call("admin", "/agenda/servicos/consulta", { metodo: "PUT", dados: { duracao: 2, intervalo: 0 } }); assert.equal(r.status, 400);
});

test("A04 · horário de atendimento e bloqueios", async () => {
  let r = await call("breno", "/agenda/consultas", { metodo: "POST", dados: { nome: "Fora Horario", telefone: "31990000012", data: ctx.dia, hora: "06:00", servico: "retorno", chave: uuid() } });
  assert.equal(r.status, 409); assert.equal(r.body.erro, "fora_horario");
  r = await call("breno", "/agenda/consultas", { metodo: "POST", dados: { nome: "Fora Horario", telefone: "31990000012", data: ctx.dia, hora: "06:00", servico: "retorno", chave: uuid(), foraDoHorario: true } });
  assert.equal(r.status, 200, "com confirmação explícita, encaixe fora do horário"); ctx.cFora = r.body.id;
  r = await call("breno", "/agenda/bloqueios", { metodo: "POST", dados: { data: ctx.dia, inicio: "09:30", fim: "10:30", motivo: "Reunião" } });
  assert.equal(r.status, 409, "não bloqueia por cima de consulta marcada");
  r = await call("breno", "/agenda/bloqueios", { metodo: "POST", dados: { data: ctx.dia, inicio: "14:00", fim: "15:00", motivo: "Reunião" } });
  assert.equal(r.status, 200);
  r = await call("breno", "/agenda/consultas", { metodo: "POST", dados: { nome: "Bloqueado", telefone: "31990000013", data: ctx.dia, hora: "14:00", servico: "retorno", chave: uuid() } });
  assert.equal(r.status, 409); assert.match(r.body.mensagem, /bloqueado/i);
  r = await call("admin", `/agenda/dados?de=${ctx.dia}&ate=${ctx.dia}&profissional=${ctx.breno}`);
  const bl = r.body.bloqueios.find(b => b.inicio === "14:00"); assert.ok(bl);
  r = await call("valeria", `/agenda/bloqueios/${bl.id}/remover`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 403, "não remove bloqueio de outro profissional");
  r = await call("breno", `/agenda/bloqueios/${bl.id}/remover`, { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
  r = await call("admin", `/agenda/livres?profissional=${ctx.breno}&servico=retorno&data=${ctx.dia}`);
  assert.ok(r.body.horarios.includes("14:00"), "horário liberado após remover o bloqueio");
  // bloqueio da clínica inteira (feriado) vale para todos
  r = await call("admin", "/agenda/bloqueios", { metodo: "POST", dados: { clinica: true, data: diaUtil(16), inicio: "08:00", fim: "18:30", motivo: "Feriado" } });
  assert.equal(r.status, 200);
  r = await call("gama", `/paciente/horarios?profissional=valeria&servico=consulta&data=${diaUtil(16)}`);
  assert.equal(r.body.horarios.length, 0, "feriado some do agendamento do paciente");
});

test("A05 · remarcar (arrastar e soltar) com controle de versão", async () => {
  let r = await call("admin", `/agenda/consultas/${ctx.c1}`); const v = r.body.consulta.versao;
  r = await call("admin", `/agenda/consultas/${ctx.c1}`, { metodo: "PUT", dados: { data: ctx.dia, hora: "15:00", versao: v } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.versao, v + 1);
  r = await call("admin", `/agenda/consultas/${ctx.c1}`, { metodo: "PUT", dados: { data: ctx.dia, hora: "16:00", versao: v } });
  assert.equal(r.status, 409, "versão antiga é recusada"); assert.equal(r.body.erro, "versao");
  r = await call("admin", `/agenda/consultas/${ctx.c1}`, { metodo: "PUT", dados: { data: ctx.dia, hora: "06:00", versao: v + 1 } });
  assert.equal(r.status, 409, "remarcar para cima de outra consulta é recusado");
  r = await call("valeria", `/agenda/consultas/${ctx.c1}`, { metodo: "PUT", dados: { data: ctx.dia, hora: "17:00" } });
  assert.equal(r.status, 403, "profissional não remarca consulta de outro");
  r = await call("admin", `/agenda/consultas/${ctx.c1}`);
  assert.equal(r.body.consulta.hora, "15:00"); assert.equal(r.body.consulta.status, "agendada");
  assert.ok(r.body.historico.some(h => h.acao === "remarcada" && h.detalhe.de.endsWith("10:00")));
});

test("A06 · fila de tarefas: lembretes reprogramados e integrações não configuradas registradas com honestidade", async () => {
  await espera(2500);
  const r = await call("admin", `/agenda/consultas/${ctx.c1}`);
  const t = r.body.tarefas;
  assert.ok(t.some(j => j.tipo === "lembrete_24h" && j.status === "cancelado"), "lembrete do horário antigo cancelado");
  assert.ok(t.some(j => j.tipo === "lembrete_24h" && j.status === "pendente"), "lembrete do novo horário programado");
  const conf = t.find(j => j.tipo === "reagendamento");
  assert.ok(conf, "aviso de remarcação enfileirado");
  assert.equal(conf.status, "ignorado", "sem WhatsApp configurado, nada é dado como enviado");
  assert.match(conf.resultado.ignorado, /WhatsApp/);
  const f = await call("admin", "/agenda/tarefas");
  assert.equal(f.status, 200); assert.ok(f.body.contagem.pendente >= 1);
  assert.equal((await call("breno", "/agenda/tarefas")).status, 403);
});

test("A07 · situações e transições", async () => {
  let r = await call("admin", `/agenda/consultas/${ctx.c1}/situacao`, { metodo: "POST", dados: { status: "confirmada" } }); assert.equal(r.status, 200);
  r = await call("admin", `/agenda/consultas/${ctx.c1}/situacao`, { metodo: "POST", dados: { status: "realizada" } });
  assert.equal(r.status, 400, "não marca realizada uma consulta futura");
  r = await call("admin", `/agenda/consultas/${ctx.c1}/situacao`, { metodo: "POST", dados: { status: "inventada" } }); assert.equal(r.status, 400);
  r = await call("admin", `/agenda/consultas/${ctx.cVal}/situacao`, { metodo: "POST", dados: { status: "cancelada", motivo: "Paciente desistiu" } }); assert.equal(r.status, 200);
  r = await call("admin", `/agenda/consultas/${ctx.cVal}/situacao`, { metodo: "POST", dados: { status: "confirmada" } });
  assert.equal(r.status, 400, "cancelada não volta");
  r = await call("admin", `/agenda/livres?profissional=${ctx.valeria}&servico=consulta&data=${ctx.dia}`);
  assert.ok(r.body.horarios.includes("10:00"), "cancelamento libera o horário");
  r = await call("admin", `/agenda/consultas/${ctx.cVal}`);
  assert.equal(r.body.consulta.motivoCancelamento, "Paciente desistiu");
  // consulta de hoje: chegada, atendimento e realizada
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), hora = new Date(Date.now() - 3 * 3600e3 + 3600e3).toISOString().slice(11, 13) + ":00";
  r = await call("breno", "/agenda/consultas", { metodo: "POST", dados: { nome: "Paciente Hoje", telefone: "31990000014", data: hoje, hora, servico: "retorno", chave: uuid(), foraDoHorario: true } });
  if (r.status === 200) {
    const id = r.body.id;
    for (const st of ["chegou", "em_atendimento", "realizada"]) { r = await call("breno", `/agenda/consultas/${id}/situacao`, { metodo: "POST", dados: { status: st } }); assert.equal(r.status, 200, st); }
  }
});

test("A08 · permissões da agenda", async () => {
  let r = await call("valeria", `/agenda/consultas/${ctx.c1}`); assert.equal(r.status, 403);
  r = await call("valeria", `/agenda/consultas/${ctx.c1}/situacao`, { metodo: "POST", dados: { status: "cancelada" } }); assert.equal(r.status, 403);
  r = await call("admin", `/admin/profissionais/${ctx.valeria}/permissoes`, { metodo: "POST", dados: { permissoes: ["documentos.enviar"] } }); assert.equal(r.status, 200);
  r = await call("valeria", "/agenda/consultas", { metodo: "POST", dados: { nome: "Sem Permissao", telefone: "31990000015", data: ctx.dia, hora: "13:30", servico: "consulta", chave: uuid() } });
  assert.equal(r.status, 403, "sem 'agenda.editar' não cria consulta");
  r = await call("valeria", `/agenda/disponibilidade/${ctx.valeria}`, { metodo: "PUT", dados: { semana: {} } }); assert.equal(r.status, 403);
  r = await call("admin", `/admin/profissionais/${ctx.valeria}/permissoes`, { metodo: "POST", dados: { permissoes: ["documentos.enviar", "agenda.editar", "compartilhar.registros", "pacientes.cadastrar"] } });
  r = await call("breno", `/agenda/disponibilidade/${ctx.valeria}`, { metodo: "PUT", dados: { semana: {} } });
  assert.equal(r.status, 403, "profissional não altera horário de outro");
});

test("A09 · convite: arquivo ICS assinado e link do Google Agenda", async () => {
  let r = await call("admin", `/agenda/consultas/${ctx.c1}`);
  const { convite, google } = r.body.links;
  assert.match(google, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  assert.match(google, /ctz=America%2FSao_Paulo/);
  r = await call("x", convite);
  assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /text\/calendar/);
  assert.match(r.body, new RegExp(`UID:${ctx.c1}@clinicacorpus`)); assert.match(r.body, /SEQUENCE:\d+/);
  assert.ok(!r.body.includes("Convidado Teste"), "o convite não expõe o nome do paciente");
  r = await call("x", convite.replace(/\/([A-Za-z0-9_-]{24})\.ics$/, "/AAAAAAAAAAAAAAAAAAAAAAAA.ics"));
  assert.equal(r.status, 404, "assinatura inválida");
});

test("A10 · paciente: agenda pelo portal, confirma presença, baixa o ICS; outro paciente não acessa", async () => {
  const dia = diaUtil(17);
  let r = await call("gama", `/paciente/horarios?profissional=breno&servico=retorno&data=${dia}`);
  assert.ok(r.body.horarios.length > 0);
  r = await call("gama", "/paciente/consultas", { metodo: "POST", dados: { profissional: "breno", servico: "retorno", data: dia, hora: r.body.horarios[0], chave: uuid() } });
  assert.equal(r.status, 200); const id = r.body.id;
  r = await call("gama", `/paciente/consultas/${id}/confirmar`, { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
  r = await call("gama", "/paciente/consultas");
  const c = r.body.consultas.find(x => x.id === id); assert.equal(c.status, "confirmada"); assert.ok(c.google);
  r = await call("gama", `/paciente/consultas/${id}/ics`); assert.equal(r.status, 200); assert.match(r.body, /BEGIN:VEVENT/);
  r = await call("breno", `/agenda/consultas/${id}`); assert.equal(r.body.consulta.canal, "paciente");
  assert.ok(r.body.historico.some(h => h.acao === "situacao" && h.detalhe.para === "confirmada" && h.quem === "Paciente"));
});

test("A11 · concorrência: cinco pedidos simultâneos para o mesmo horário, só um entra", async () => {
  const dia = diaUtil(18);
  const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => call("admin", "/agenda/consultas", { metodo: "POST", dados: { profissional_id: ctx.breno, nome: "Concorrente " + i, telefone: "3199000002" + i, data: dia, hora: "09:00", servico: "consulta", chave: uuid() } })));
  assert.equal(rs.filter(r => r.status === 200).length, 1);
  assert.equal(rs.filter(r => r.status === 409).length, 4);
});

test("A12 · horário de atendimento editável reflete no site", async () => {
  let r = await call("admin", "/agenda/config"); assert.equal(r.status, 200);
  const antes = r.body.profissionais.find(p => p.id === ctx.breno).semana;
  r = await call("admin", `/agenda/disponibilidade/${ctx.breno}`, { metodo: "PUT", dados: { semana: { 2: [["09:00", "10:00"]] } } }); assert.equal(r.status, 200);
  r = await call("admin", `/agenda/disponibilidade/${ctx.breno}`, { metodo: "PUT", dados: { semana: { 2: [["09:00", "11:00"], ["10:00", "12:00"]] } } });
  assert.equal(r.status, 400, "períodos sobrepostos recusados");
  const mes = diaUtil(20).slice(0, 7);
  r = await call("x", `${BASE}/clinica/api/mes?profissional=breno&servico=retorno&mes=${mes}`);
  assert.equal(r.status, 200);
  for (const [d, hs] of Object.entries(r.body.dias)) { assert.equal(new Date(d + "T12:00:00Z").getUTCDay(), 2, "só terças"); assert.ok(hs.every(h => h >= "09:00" && h < "10:00")); }
  r = await call("admin", `/agenda/disponibilidade/${ctx.breno}`, { metodo: "PUT", dados: { semana: antes } }); assert.equal(r.status, 200);
});

test("A13 · pesquisa de pacientes na agenda", async () => {
  let r = await call("admin", "/agenda/busca?q=convidado"); assert.ok(r.body.resultados.some(c => c.id === ctx.c1));
  r = await call("valeria", "/agenda/busca?q=convidado");
  assert.ok(!r.body.resultados.some(c => c.id === ctx.c1), "busca do profissional não mostra agenda de outro");
});
