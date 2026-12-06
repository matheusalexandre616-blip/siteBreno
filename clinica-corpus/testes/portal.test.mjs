// Corpus Connect · testes de ponta a ponta (API real + banco real, em ambiente LOCAL)
//
// 1) crie .dev.vars na raiz do repositório com:
//      PORTAL_DEV=1
//      ADMIN_SETUP_HASH=<hash do código de teste>   (node -e "import('./clinica-corpus/src/portal-cripto.js').then(async m=>console.log(await m.hashSenha('CC-TESTE-LOCAL-0000')))")
// 2) npx wrangler dev --port 8787        (banco local vazio: apague .wrangler/state para recomeçar)
// 3) node --test clinica-corpus/testes/
//
// Todos os dados são fictícios. Nunca rode contra o site publicado.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");

const R = process.env.TESTE_R || Math.random().toString(36).slice(2, 8);
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, headers = {}, corpo, semCsrf = false } = {}) {
  const h = { ...headers };
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET" && !semCsrf) h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch(caminho.startsWith("http") ? caminho : API + caminho, { method: metodo, headers: h, body: dados !== undefined ? JSON.stringify(dados) : corpo, redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc) { const m = sc.match(/__Host-corpus_s=([^;]*)/); if (m) sess[quem] = m[1] ? `__Host-corpus_s=${m[1]}` : undefined; }
  const tipo = r.headers.get("content-type") || "";
  const body = tipo.includes("json") ? await r.json() : await r.arrayBuffer();
  return { status: r.status, body, headers: r.headers };
}
const tokenDe = link => link.split("#t=")[1];
const proximoDiaUtil = (desde = 3) => { let d = new Date(Date.now() + desde * 864e5); while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 864e5); return d.toISOString().slice(0, 10); };
const ontem = new Date(Date.now() - 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
const CPF_RESP = "52998224725"; // CPF fictício válido (exemplo público)
const pdf = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

const ctx = {};

test("01 · admin inicial só com o código de uso único", async () => {
  let r = await call("x", "/auth/admin-inicial", { metodo: "POST", dados: { codigo: "ERRADO", nome: "Admin Teste", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 400);
  r = await call("x", "/auth/admin-inicial", { metodo: "POST", dados: { codigo: "CC-TESTE-LOCAL-0000", nome: "Admin Teste", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.ok([201, 403].includes(r.status), JSON.stringify(r.body));
  ctx.adminEmail = r.status === 201 ? `admin${R}@teste.invalid` : null;
  r = await call("x", "/auth/admin-inicial", { metodo: "POST", dados: { codigo: "CC-TESTE-LOCAL-0000", nome: "Outro", email: `outro${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 403, "segunda conta inicial deve ser recusada");
});

test("02 · login administrativo e convite dos profissionais", async () => {
  if (!ctx.adminEmail) return assert.fail("rode com banco local limpo (apague .wrangler/state)");
  let r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: ctx.adminEmail, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200); assert.equal(r.body.papel, "admin");
  r = await call("admin", "/admin/profissionais");
  assert.equal(r.body.profissionais.length, 4);
  ctx.profs = Object.fromEntries(r.body.profissionais.map(p => [p.slug, p]));
  assert.equal(ctx.profs.breno.registro, "CRN-9 27422");
  assert.equal(ctx.profs.valeria.registro, "", "não inventar registro");
  for (const s of ["breno", "valeria", "viviane"]) {
    r = await call("admin", `/admin/profissionais/${ctx.profs[s].id}/convite`, { metodo: "POST", dados: {} });
    assert.equal(r.status, 400, "sem e-mail não gera convite");
    r = await call("admin", `/admin/profissionais/${ctx.profs[s].id}`, { metodo: "PUT", dados: { email: `${s}${R}@corpus.invalid` } });
    assert.equal(r.status, 200);
    const depois = (await call("admin", "/admin/profissionais")).body.profissionais.find(p => p.slug === s);
    assert.equal(depois.registro, ctx.profs[s].registro, "editar só o e-mail não apaga o registro");
    assert.equal(depois.foto, ctx.profs[s].foto, "editar só o e-mail não apaga a foto");
    r = await call("admin", `/admin/profissionais/${ctx.profs[s].id}/convite`, { metodo: "POST", dados: {} });
    assert.equal(r.status, 200); assert.match(r.body.link, /\/clinica\/profissional\/(primeiro-acesso|redefinir)\/#t=/);
    const tok = tokenDe(r.body.link);
    const info = await call("x", "/auth/token", { metodo: "POST", dados: { token: tok } });
    assert.equal(info.body.papel, "professional");
    r = await call("x", "/auth/definir-senha", { metodo: "POST", dados: { token: tok, senha: "curta1" } });
    assert.equal(r.status, 400);
    r = await call("x", "/auth/definir-senha", { metodo: "POST", dados: { token: tok, senha: `Senha${s}2026x` } });
    assert.equal(r.status, 200);
    r = await call("x", "/auth/definir-senha", { metodo: "POST", dados: { token: tok, senha: `Senha${s}2026y` } });
    assert.equal(r.status, 400, "convite é de uso único");
  }
});

test("03 · login de profissional", async () => {
  for (const s of ["breno", "valeria", "viviane"]) {
    const r = await call(s, "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `${s}${R}@corpus.invalid`, senha: `Senha${s}2026x` } });
    assert.equal(r.status, 200); assert.equal(r.body.profissional.slug, s);
  }
  const r = await call("y", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `breno${R}@corpus.invalid`, senha: "Senhabreno2026x" } });
  assert.equal(r.status, 401, "conta de profissional não entra no portal do paciente");
});

test("04 · cadastro de paciente, aprovação e verificação de e-mail", async () => {
  const base = { nome: "Paciente Teste Alfa", telefone: "31990000001", nascimento: "1990-05-10", senha: "senhaPac1", aceite: true };
  let r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...base, email: `alfa${R}@teste.invalid`, aceite: false } });
  assert.equal(r.status, 400, "exige aceite dos termos");
  r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...base, email: `alfa${R}@teste.invalid`, senha: "123" } });
  assert.equal(r.status, 400, "senha fraca");
  r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...base, email: `alfa${R}@teste.invalid` } });
  assert.equal(r.status, 201); assert.ok(r.body._dev_token);
  ctx.tokVerif = r.body._dev_token;
  r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...base, email: `alfa${R}@teste.invalid` } });
  assert.equal(r.status, 409, "e-mail duplicado");
  r = await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "senhaPac1" } });
  assert.equal(r.status, 200, "sem e-mail configurado, o cadastro já entra liberado");
  r = await call("x", "/auth/verificar", { metodo: "POST", dados: { token: ctx.tokVerif } });
  assert.equal(r.status, 200); assert.equal(r.body.status, "active");
  r = await call("x", "/auth/verificar", { metodo: "POST", dados: { token: ctx.tokVerif } });
  assert.equal(r.status, 400, "token de verificação é de uso único");
  // segundo paciente com aprovação manual ligada pela administração
  r = await call("admin", "/admin/config", { metodo: "PUT", dados: { aprovacaoManual: true } }); assert.equal(r.status, 200);
  r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...base, nome: "Paciente Teste Beta", telefone: "31990000002", email: `beta${R}@teste.invalid` } });
  assert.equal(r.status, 201);
  r = await call("admin", "/admin/pacientes?status=pendente");
  const beta = r.body.pacientes.find(p => p.email === `beta${R}@teste.invalid`);
  assert.ok(beta); assert.equal(beta.alergias, undefined, "admin não recebe dados de saúde");
  r = await call("beta", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `beta${R}@teste.invalid`, senha: "senhaPac1" } });
  assert.equal(r.status, 403, "com aprovação manual, cadastro pendente não entra");
  r = await call("admin", `/admin/pacientes/${beta.id}/status`, { metodo: "POST", dados: { acao: "aprovar" } });
  assert.equal(r.status, 200);
  r = await call("admin", "/admin/config", { metodo: "PUT", dados: { aprovacaoManual: false } }); assert.equal(r.status, 200);
  for (const [k, e] of [["alfa", "alfa"], ["beta", "beta"]]) {
    r = await call(k, "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `${e}${R}@teste.invalid`, senha: "senhaPac1" } });
    assert.equal(r.status, 200);
  }
  ctx.alfa = (await call("alfa", "/auth/eu")).body.id;
  ctx.beta = (await call("beta", "/auth/eu")).body.id;
});

test("05 · menor de idade exige responsável legal", async () => {
  const d = { nome: "Criança Teste Gama", telefone: "31990000003", nascimento: "2016-03-01", senha: "senhaPac1", aceite: true, email: `gama${R}@teste.invalid` };
  let r = await call("x", "/auth/cadastro", { metodo: "POST", dados: d });
  assert.equal(r.status, 400);
  r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...d, responsavel: { nome: "Responsável Teste", cpf: CPF_RESP, parentesco: "Mãe", telefone: "31990000004" } } });
  assert.equal(r.status, 400, "exige aceite do responsável");
  r = await call("x", "/auth/cadastro", { metodo: "POST", dados: { ...d, aceiteResponsavel: true, responsavel: { nome: "Responsável Teste", cpf: CPF_RESP, parentesco: "Mãe", telefone: "31990000004" } } });
  assert.equal(r.status, 201);
});

test("06 · recuperação de senha", async () => {
  let r = await call("x", "/auth/esqueci", { metodo: "POST", dados: { portal: "paciente", email: `naoexiste${R}@teste.invalid` } });
  assert.equal(r.status, 200); assert.equal(r.body._dev_token, undefined, "mesma resposta para e-mail inexistente");
  r = await call("x", "/auth/esqueci", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid` } });
  assert.ok(r.body._dev_token);
  r = await call("x", "/auth/definir-senha", { metodo: "POST", dados: { token: r.body._dev_token, senha: "novaSenha2" } });
  assert.equal(r.status, 200);
  r = await call("alfa", "/auth/eu");
  assert.equal(r.status, 401, "redefinir a senha encerra as sessões abertas");
  r = await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "novaSenha2" } });
  assert.equal(r.status, 200);
});

test("07 · criação de agendamento", async () => {
  ctx.dia = proximoDiaUtil(3);
  let r = await call("alfa", `/paciente/horarios?profissional=breno&servico=consulta&data=${ctx.dia}`);
  assert.equal(r.status, 200); assert.ok(r.body.horarios.length > 0);
  ctx.hora = r.body.horarios[0];
  r = await call("alfa", "/paciente/consultas", { metodo: "POST", dados: { profissional: "breno", servico: "consulta", data: ctx.dia, hora: ctx.hora } });
  assert.equal(r.status, 200); ctx.consultaAlfa = r.body.id;
  r = await call("beta", "/paciente/consultas", { metodo: "POST", dados: { profissional: "breno", servico: "consulta", data: ctx.dia, hora: ctx.hora } });
  assert.equal(r.status, 409, "horário ocupado");
  r = await call("beta", `/paciente/consultas/${ctx.consultaAlfa}/cancelar`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 404, "paciente não mexe na consulta de outro");
  // agendamento pelo site com o paciente logado vai para a conta dele
  r = await call("beta", BASE + "/clinica/api/agendar", { metodo: "POST", dados: { profissional: "valeria", servico: "consulta", data: proximoDiaUtil(4), hora: "09:00", nome: "Paciente Teste Beta", telefone: "31990000002", consentimento: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call("beta", "/paciente/consultas");
  assert.ok(r.body.consultas.some(c => c.profissional === "Valéria Dornelas"));
  r = await call("breno", `/prof/agenda?de=${ctx.dia}&ate=${ctx.dia}`);
  assert.ok(r.body.consultas.some(c => c.id === ctx.consultaAlfa));
  r = await call("valeria", `/prof/agenda/${ctx.consultaAlfa}/status`, { metodo: "POST", dados: { status: "cancelada" } });
  assert.equal(r.status, 403, "profissional não altera agenda de outro");
});

test("08 · registro de atendimento, finalização e adendo", async () => {
  let r = await call("breno", "/prof/atendimentos", { metodo: "POST", dados: { paciente_id: ctx.alfa, data: ontem, hora: "10:00", servico: "consulta", consulta_id: ctx.consultaAlfa } });
  assert.equal(r.status, 200); ctx.encAlfa = r.body.id;
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}`, { metodo: "PUT", dados: { dados: { motivo: "Teste de motivo", peso: "72,5", altura: 165, conduta: "Conduta teste" }, resumoPaciente: "Beber 2 L de água por dia.", liberar: true } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}`, { metodo: "PUT", dados: { dados: { peso: "abc" } } });
  assert.equal(r.status, 400, "valida campos numéricos");
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}/finalizar`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}`, { metodo: "PUT", dados: { dados: { motivo: "sobrescrever" } } });
  assert.equal(r.status, 409, "registro finalizado não é sobrescrito");
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}/adendo`, { metodo: "POST", dados: { texto: "Correção: peso aferido com roupa." } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}`);
  assert.equal(r.body.atendimento.dados.motivo, "Teste de motivo"); assert.equal(r.body.atendimento.adendos.length, 1);
  r = await call("breno", "/prof/pacientes");
  assert.ok(r.body.pacientes.some(p => p.id === ctx.alfa), "paciente aparece após atendimento");
  assert.ok(!r.body.pacientes.some(p => p.id === ctx.beta), "paciente sem atendimento não aparece");
  r = await call("breno", "/prof/painel");
  assert.equal(r.body.indicadores.pacientesAtendidos, 1);
});

test("09 · histórico do paciente", async () => {
  let r = await call("alfa", "/paciente/historico");
  assert.equal(r.status, 200); assert.equal(r.body.historico.length, 1);
  const h = r.body.historico[0];
  assert.equal(h.orientacoes, "Beber 2 L de água por dia."); assert.equal(h.medidas.peso, 72.5);
  assert.equal(JSON.stringify(r.body).includes("Conduta teste"), false, "paciente não vê anotações internas");
  r = await call("beta", "/paciente/historico");
  assert.equal(r.body.historico.length, 0);
  r = await call("alfa", "/paciente/consultas");
  assert.equal(r.body.consultas.find(c => c.id === ctx.consultaAlfa).status, "realizada");
});

test("10 · upload de documentos e links temporários", async () => {
  const up = (quem, mime, corpo, extra = {}) => call(quem, "/prof/documentos", { metodo: "POST", corpo, headers: { "content-type": mime, "x-paciente": ctx.alfa, "x-titulo": encodeURIComponent("Plano alimentar"), "x-visibilidade": "paciente", ...extra } });
  let r = await up("breno", "application/pdf", new TextEncoder().encode("<script>alert(1)</script>"));
  assert.equal(r.status, 415, "conteúdo falso é recusado");
  r = await up("breno", "text/html", pdf);
  assert.equal(r.status, 415, "tipo não permitido");
  r = await up("valeria", "application/pdf", pdf);
  assert.equal(r.status, 403, "sem vínculo não envia");
  r = await up("breno", "application/pdf", pdf);
  assert.equal(r.status, 200); ctx.doc = r.body.id;
  r = await call("alfa", "/paciente/documentos");
  assert.equal(r.body.documentos.length, 1);
  r = await call("alfa", `/documentos/${ctx.doc}/link`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  const link = BASE + r.body.url;
  let d = await call("beta", link);
  assert.equal(d.status, 410, "link de outro usuário não abre");
  d = await call("alfa", link);
  assert.equal(d.status, 200); assert.equal(new TextDecoder().decode(d.body).slice(0, 5), "%PDF-");
  assert.match(d.headers.get("content-security-policy") || "", /sandbox/);
  d = await call("alfa", link);
  assert.equal(d.status, 410, "link é de uso único");
  for (const q of ["beta", "valeria", "admin"]) {
    r = await call(q, `/documentos/${ctx.doc}/link`, { metodo: "POST", dados: {} });
    assert.equal(r.status, 403, `${q} não acessa o documento`);
  }
});

test("11 · controle de permissões (papéis e permissões individuais)", async () => {
  let r = await call("alfa", "/prof/pacientes"); assert.equal(r.status, 403);
  r = await call("alfa", "/admin/painel"); assert.equal(r.status, 403);
  r = await call("breno", "/admin/pacientes"); assert.equal(r.status, 403);
  r = await call("breno", `/admin/profissionais/${ctx.profs.breno.id}/permissoes`, { metodo: "POST", dados: { permissoes: ["documentos.enviar"] } });
  assert.equal(r.status, 403, "profissional não altera as próprias permissões");
  r = await call("admin", `/prof/pacientes/${ctx.alfa}`); assert.equal(r.status, 403, "admin não abre prontuário");
  r = await call("admin", `/prof/atendimentos/${ctx.encAlfa}`); assert.equal(r.status, 403);
  r = await call("admin", `/admin/profissionais/${ctx.profs.valeria.id}/permissoes`, { metodo: "POST", dados: { permissoes: ["agenda.editar"] } });
  assert.equal(r.status, 200);
  r = await call("valeria", "/prof/pacientes", { metodo: "POST", dados: { nome: "Paciente Presencial Teste", telefone: "31990000009", nascimento: "1985-01-01", autorizado: true } });
  assert.equal(r.status, 403, "permissão retirada pelo admin é respeitada no servidor");
  await call("admin", `/admin/profissionais/${ctx.profs.valeria.id}/permissoes`, { metodo: "POST", dados: { permissoes: ["documentos.enviar", "agenda.editar", "compartilhar.registros", "pacientes.cadastrar"] } });
  // CSRF
  r = await call("alfa", "/paciente/exclusao", { metodo: "POST", dados: {}, semCsrf: true }); assert.equal(r.status, 403);
  r = await call("alfa", "/paciente/exclusao", { metodo: "POST", dados: {}, headers: { origin: "https://site-malicioso.example" } }); assert.equal(r.status, 403);
});

test("12 · bloqueio de acesso entre profissionais", async () => {
  let r = await call("valeria", `/prof/pacientes/${ctx.alfa}`); assert.equal(r.status, 403);
  r = await call("valeria", `/prof/atendimentos/${ctx.encAlfa}`); assert.equal(r.status, 403);
  r = await call("viviane", `/prof/atendimentos/${ctx.encAlfa}/adendo`, { metodo: "POST", dados: { texto: "tentativa indevida" } }); assert.equal(r.status, 403);
  r = await call("valeria", "/prof/pacientes"); assert.ok(!r.body.pacientes.some(p => p.id === ctx.alfa));
  // compartilhamento formal com justificativa
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}/compartilhar`, { metodo: "POST", dados: { para: ctx.profs.valeria.id, justificativa: "curta", autorizado: true } });
  assert.equal(r.status, 400);
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}/compartilhar`, { metodo: "POST", dados: { para: ctx.profs.valeria.id, justificativa: "Acompanhamento conjunto da gestação autorizado pela paciente.", autorizado: true } });
  assert.equal(r.status, 200);
  r = await call("valeria", `/prof/atendimentos/${ctx.encAlfa}`); assert.equal(r.status, 200, "compartilhado: leitura permitida");
  r = await call("valeria", `/prof/atendimentos/${ctx.encAlfa}`, { metodo: "PUT", dados: { dados: {} } }); assert.equal(r.status, 403, "compartilhado não dá escrita");
  r = await call("breno", `/prof/atendimentos/${ctx.encAlfa}`);
  const sid = r.body.atendimento.compartilhamentos[0].id;
  await call("breno", `/prof/atendimentos/${ctx.encAlfa}/revogar`, { metodo: "POST", dados: { compartilhamento: sid } });
  r = await call("valeria", `/prof/atendimentos/${ctx.encAlfa}`); assert.equal(r.status, 403, "revogado: acesso cortado");
  // psicanálise: confidencial e não compartilhável
  r = await call("viviane", "/prof/pacientes/buscar", { metodo: "POST", dados: { termo: `beta${R}@teste.invalid` } });
  assert.equal(r.body.resultados.length, 1); assert.equal(r.body.resultados[0].telefone, undefined);
  r = await call("viviane", "/prof/atendimentos", { metodo: "POST", dados: { paciente_id: ctx.beta, data: ontem, servico: "psicanalise" } });
  assert.equal(r.status, 403, "sem confirmar identidade não vincula");
  r = await call("viviane", "/prof/atendimentos", { metodo: "POST", dados: { paciente_id: ctx.beta, data: ontem, servico: "psicanalise", identidadeConfirmada: true } });
  assert.equal(r.status, 200); const encV = r.body.id;
  await call("viviane", `/prof/atendimentos/${encV}`, { metodo: "PUT", dados: { dados: { registro: "Registro confidencial de teste." } } });
  await call("viviane", `/prof/atendimentos/${encV}/finalizar`, { metodo: "POST", dados: {} });
  r = await call("viviane", `/prof/atendimentos/${encV}/compartilhar`, { metodo: "POST", dados: { para: ctx.profs.breno.id, justificativa: "Tentativa de compartilhar sessão.", autorizado: true } });
  assert.equal(r.status, 403);
  r = await call("breno", `/prof/atendimentos/${encV}`); assert.equal(r.status, 403);
  r = await call("beta", "/paciente/historico");
  assert.equal(JSON.stringify(r.body).includes("confidencial de teste"), false);
});

test("13 · bloqueio de acesso entre pacientes", async () => {
  let r = await call("beta", `/prof/pacientes/${ctx.alfa}`); assert.equal(r.status, 403);
  r = await call("beta", `/admin/pacientes/${ctx.alfa}`); assert.equal(r.status, 403);
  r = await call("beta", "/paciente/perfil"); assert.notEqual(r.body.perfil.email, `alfa${R}@teste.invalid`);
  r = await call("beta", `/paciente/perfil?id=${ctx.alfa}`); assert.equal(r.body.perfil.nome, "Paciente Teste Beta", "id na URL é ignorado");
  r = await call("beta", `/documentos/${ctx.doc}/link`, { metodo: "POST", dados: {} }); assert.equal(r.status, 403);
});

test("14 · auditoria", async () => {
  const r = await call("admin", "/admin/auditoria");
  assert.equal(r.status, 200);
  const acoes = new Set(r.body.registros.map(x => x.acao));
  for (const a of ["login", "login_falhou", "atendimento_criado", "atendimento_finalizado", "adendo_registrado", "prontuario_acesso_negado", "documento_baixado", "permissoes_alteradas", "registro_compartilhado", "sobrescrita_bloqueada"])
    assert.ok(acoes.has(a), "falta na auditoria: " + a);
  const tudo = JSON.stringify(r.body);
  for (const segredo of ["senhaPac1", "novaSenha2", "SenhaAdmin1234", "Beber 2 L", "Conduta teste"]) assert.equal(tudo.includes(segredo), false, "auditoria não guarda senha nem conteúdo clínico");
  const ac = await call("alfa", "/paciente/acessos");
  assert.ok(ac.body.acessos.some(a => a.quem === "Breno Freitas"), "paciente vê quem acessou");
});

test("15 · logout, bloqueio por tentativas e suspensão", async () => {
  let r = await call("beta", "/auth/logout", { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  r = await call("beta", "/auth/eu"); assert.equal(r.status, 401);
  for (let i = 0; i < 5; i++) await call("y", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `beta${R}@teste.invalid`, senha: "errada" + i } });
  r = await call("y", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `beta${R}@teste.invalid`, senha: "senhaPac1" } });
  assert.equal(r.status, 429, "conta bloqueada após 5 erros");
  r = await call("admin", `/admin/pacientes/${ctx.alfa}/status`, { metodo: "POST", dados: { acao: "suspender" } });
  assert.equal(r.status, 200);
  r = await call("alfa", "/auth/eu"); assert.equal(r.status, 401, "suspensão derruba a sessão");
  r = await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "novaSenha2" } });
  assert.equal(r.status, 403);
  r = await call("forjado", "/auth/eu", { headers: { cookie: "__Host-corpus_s=" + "A".repeat(43) } }); assert.equal(r.status, 401, "token forjado não vale");
});

test("16 · senha provisória do profissional: login pelo nome e troca obrigatória", async () => {
  let r = await call("rob", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: "roberta", senha: "123456" } });
  assert.equal(r.status, 200); assert.equal(r.body.trocarSenha, true);
  r = await call("rob", "/prof/painel"); assert.equal(r.status, 403, "nada funciona antes de trocar a senha");
  r = await call("rob", "/prof/pacientes"); assert.equal(r.status, 403);
  r = await call("rob", "/auth/senha", { metodo: "POST", dados: { atual: "123456", nova: "123456" } }); assert.equal(r.status, 400);
  r = await call("rob", "/auth/senha", { metodo: "POST", dados: { atual: "123456", nova: "RobertaNova2026" } }); assert.equal(r.status, 200);
  r = await call("rob", "/prof/painel"); assert.equal(r.status, 200);
  r = await call("y", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: "roberta", senha: "123456" } });
  assert.equal(r.status, 401, "senha provisória deixa de valer");
  r = await call("y", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: "roberta", senha: "RobertaNova2026" } });
  assert.equal(r.status, 401, "login pelo nome só no portal do profissional");
  r = await call("y", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: "breno", senha: "123456" } });
  assert.equal(r.status, 401, "quem já criou a senha pelo convite não recebe a provisória");
});

// ------------------------------------------------------------------ reestruturação (2026-12)
const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]); // cabeçalho JPEG mínimo (fictício)

test("17 · documentos por categoria", async () => {
  // o teste 15 suspendeu a alfa e bloqueou a beta: reativa a alfa e cria a paciente gama (fictícia)
  let a = await call("admin", `/admin/pacientes/${ctx.alfa}/status`, { metodo: "POST", dados: { acao: "reativar" } });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  a = await call("alfa", "/auth/login", { metodo: "POST", dados: { portal: "paciente", email: `alfa${R}@teste.invalid`, senha: "novaSenha2" } });
  assert.equal(a.status, 200);
  a = await call("gama", "/auth/cadastro", { metodo: "POST", dados: { nome: "Paciente Teste Delta", telefone: "31990000013", nascimento: "1992-02-02", senha: "senhaGama1", aceite: true, email: `delta${R}@teste.invalid` } });
  assert.ok([200, 201].includes(a.status), JSON.stringify(a.body));
  a = await call("gama", "/auth/eu"); assert.equal(a.status, 200); ctx.gama = a.body.id;
  const up = (quem, extra = {}) => call(quem, "/prof/documentos", { metodo: "POST", corpo: pdf, headers: { "content-type": "application/pdf", "x-paciente": ctx.alfa, "x-titulo": encodeURIComponent("Resultado de bioimpedância"), "x-visibilidade": "paciente", ...extra } });
  // breno pode ter sido suspenso no teste 15: usa nova sessão se preciso
  let r = await up("breno", { "x-categoria": "exames" });
  if (r.status === 401) { await call("breno", "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `breno${R}@corpus.invalid`, senha: "Senhabreno2026x" } }); r = await up("breno", { "x-categoria": "exames" }); }
  assert.equal(r.status, 200, JSON.stringify(r.body)); const id = r.body.id;
  r = await up("breno", { "x-categoria": "<script>" });
  assert.equal(r.status, 200); const id2 = r.body.id;
  r = await call("alfa", "/paciente/documentos");
  const docs = Object.fromEntries(r.body.documentos.map(d => [d.id, d]));
  assert.equal(docs[id].categoria, "exames");
  assert.equal(docs[id2].categoria, "documentos", "categoria inválida vira 'documentos'");
  assert.equal(docs[ctx.doc]?.categoria, "documentos", "documentos antigos recebem a categoria padrão");
  r = await call("breno", `/prof/documentos/${id2}/categoria`, { metodo: "POST", dados: { categoria: "avaliacoes" } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/documentos/${id2}/categoria`, { metodo: "POST", dados: { categoria: "qualquer" } });
  assert.equal(r.status, 400);
  r = await call("valeria", `/prof/documentos/${id2}/categoria`, { metodo: "POST", dados: { categoria: "exames" } });
  assert.equal(r.status, 403, "outro profissional não altera documento alheio");
  r = await call("alfa", `/prof/documentos/${id2}/categoria`, { metodo: "POST", dados: { categoria: "exames" } });
  assert.equal(r.status, 403, "paciente não altera categoria");
  r = await call("alfa", "/paciente/documentos");
  assert.equal(r.body.documentos.find(d => d.id === id2).categoria, "avaliacoes");
});

test("18 · foto do paciente: envio validado e acesso restrito", async () => {
  const put = (quem, corpo, mime = "image/jpeg") => call(quem, "/paciente/foto", { metodo: "PUT", corpo, headers: { "content-type": mime } });
  let r = await put("alfa", new TextEncoder().encode("<svg onload=alert(1)>"), "image/jpeg");
  assert.equal(r.status, 415, "conteúdo que não é imagem é recusado");
  r = await put("alfa", jpeg, "image/svg+xml");
  assert.equal(r.status, 415, "SVG não é aceito");
  r = await put("alfa", new Uint8Array(500 * 1024).fill(0xFF));
  assert.equal(r.status, 413, "limite de tamanho");
  r = await call("alfa", "/paciente/foto", { metodo: "PUT", corpo: jpeg, headers: { "content-type": "image/jpeg" }, semCsrf: true });
  assert.equal(r.status, 403, "exige proteção CSRF");
  r = await put("alfa", jpeg);
  assert.equal(r.status, 200); assert.ok(r.body.foto);
  r = await call("alfa", "/paciente/foto");
  assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/jpeg"); assert.match(r.headers.get("content-security-policy") || "", /sandbox/);
  r = await call("alfa", "/auth/eu"); assert.ok(r.body.foto);
  r = await call("breno", `/prof/pacientes/${ctx.alfa}/foto`);
  assert.equal(r.status, 200, "profissional vinculado vê a foto");
  r = await call("breno", "/prof/pacientes"); assert.ok(r.body.pacientes.find(p => p.id === ctx.alfa).foto);
  r = await call("valeria", `/prof/pacientes/${ctx.alfa}/foto`);
  assert.equal(r.status, 403, "profissional sem vínculo não vê a foto");
  r = await call("gama", `/prof/pacientes/${ctx.alfa}/foto`);
  assert.equal(r.status, 403, "outro paciente não vê a foto");
  r = await call("gama", "/paciente/foto");
  assert.equal(r.status, 404, "cada paciente só vê a própria foto");
  r = await call("admin", `/prof/pacientes/${ctx.alfa}/foto`);
  assert.equal(r.status, 403);
  r = await call("alfa", "/paciente/foto/remover", { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/foto"); assert.equal(r.status, 404);
});

test("19 · prontuário em etapas: novos campos e evolução", async () => {
  let r = await call("breno", "/prof/atendimentos", { metodo: "POST", dados: { paciente_id: ctx.alfa, data: ontem, servico: "retorno" } });
  assert.equal(r.status, 200); const enc = r.body.id;
  r = await call("breno", `/prof/atendimentos/${enc}`, { metodo: "PUT", dados: { dados: { evolucao: "Boa adesão ao plano.", peso: 71, diagnostico: "Evolução positiva", conduta: "Manter plano" }, resumoPaciente: "Continue assim." } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/atendimentos/${enc}`);
  assert.equal(r.body.atendimento.dados.evolucao, "Boa adesão ao plano.");
  r = await call("breno", `/prof/pacientes/${ctx.alfa}`);
  assert.ok(r.body.atendimentos.length >= 2, "histórico autorizado lista atendimentos anteriores");
  r = await call("breno", `/prof/atendimentos/${enc}/finalizar`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/atendimentos/${enc}`, { metodo: "PUT", dados: { dados: { evolucao: "alterado" } } });
  assert.equal(r.status, 409, "finalizado não é sobrescrito");
  r = await call("viviane", `/prof/atendimentos/${enc}`); assert.equal(r.status, 403);
  // psicanálise: novos campos confidenciais
  r = await call("viviane", "/prof/atendimentos", { metodo: "POST", dados: { paciente_id: ctx.gama, data: ontem, servico: "psicanalise", identidadeConfirmada: true } });
  assert.equal(r.status, 200); const encV = r.body.id;
  r = await call("viviane", `/prof/atendimentos/${encV}`, { metodo: "PUT", dados: { dados: { hipoteses: "Hipótese confidencial", direcao: "Direção confidencial" }, resumoPaciente: "Próximo encontro na terça.", liberar: true } });
  assert.equal(r.status, 200);
  r = await call("viviane", `/prof/atendimentos/${encV}/finalizar`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 200);
  r = await call("gama", "/paciente/historico");
  assert.equal(r.body.historico[0].orientacoes, "Próximo encontro na terça.");
  assert.equal(JSON.stringify(r.body).includes("confidencial"), false, "paciente não vê leitura clínica");
});

test("20 · ferramentas de nutrição: registro, liberação, isolamento e biblioteca", async () => {
  // avaliação e plano do Breno para a paciente alfa (vinculada)
  let r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "avaliacao", titulo: "Avaliação inicial", data: ontem, conteudo: { sexo: "F", idade: 30, medidas: { peso: 70, altura: 165 }, resultados: { imc: 25.7 } } } });
  assert.equal(r.status, 200); const av = r.body.id;
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "plano", titulo: "Plano de teste", conteudo: { modo: "calculado", refeicoes: [{ nome: "Café", itens: [{ nome: "Pão francês", g: 50, b: { kcal: 300 } }] }] }, liberar: false } });
  assert.equal(r.status, 200); const plano = r.body.id;
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "invalido", conteudo: {} } });
  assert.equal(r.status, 400, "tipo desconhecido é recusado");
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`);
  assert.equal(r.status, 200); assert.equal(r.body.itens.length, 2);
  // paciente só vê o que foi liberado
  r = await call("alfa", "/paciente/plano"); assert.equal(r.body.itens.length, 0);
  r = await call("breno", `/prof/nutri/item/${plano}/liberar`, { metodo: "POST", dados: { liberar: true } }); assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/plano"); assert.equal(r.body.itens.length, 1); assert.equal(r.body.itens[0].profissional, "Breno Freitas");
  r = await call("gama", "/paciente/plano"); assert.equal(r.body.itens.length, 0, "outro paciente não vê");
  // outro profissional não lê nem altera
  r = await call("viviane", `/prof/nutri/item/${av}`); assert.equal(r.status, 403);
  r = await call("viviane", `/prof/nutri/item/${av}`, { metodo: "PUT", dados: { titulo: "x", conteudo: {} } }); assert.equal(r.status, 403);
  r = await call("viviane", `/prof/nutri/paciente/${ctx.alfa}`); assert.equal(r.status, 403);
  r = await call("alfa", `/prof/nutri/paciente/${ctx.alfa}`); assert.equal(r.status, 403, "paciente não usa rota do profissional");
  // biblioteca: modelo e uso com paciente
  r = await call("breno", `/prof/nutri/item/${plano}/duplicar`, { metodo: "POST", dados: { titulo: "Modelo base" } });
  assert.equal(r.status, 200); const modelo = r.body.id;
  r = await call("breno", "/prof/biblioteca"); assert.ok(r.body.itens.some(i => i.id === modelo && i.tipo === "modelo_plano"));
  r = await call("valeria", "/prof/biblioteca"); assert.equal(r.body.itens.some(i => i.id === modelo), false, "biblioteca é individual");
  r = await call("breno", `/prof/nutri/item/${modelo}/duplicar`, { metodo: "POST", dados: { paciente_id: ctx.alfa } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/nutri/item/${modelo}/duplicar`, { metodo: "POST", dados: { paciente_id: ctx.gama } });
  assert.equal(r.status, 403, "não copia para paciente sem vínculo");
  r = await call("breno", `/prof/nutri/item/${av}/remover`, { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
  r = await call("breno", `/prof/nutri/item/${av}`); assert.equal(r.status, 403);
  r = await call("breno", `/prof/relatorios?de=${ontem.slice(0, 8)}01&ate=${ontem}`); assert.equal(r.status, 200); assert.ok(r.body.atendimentos >= 1);
});

test("21 · diário alimentar: paciente registra, profissional comenta, foto protegida", async () => {
  let r = await call("alfa", "/paciente/diario", { metodo: "POST", dados: { data: ontem, hora: "12:30", refeicao: "almoco", texto: "Arroz, feijão e frango", agua: 300 } });
  assert.equal(r.status, 200); const reg = r.body.id;
  r = await call("alfa", "/paciente/diario", { metodo: "POST", dados: { data: ontem, refeicao: "almoco" } }); assert.equal(r.status, 400, "registro vazio é recusado");
  const jpg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]);
  r = await call("alfa", `/paciente/diario/${reg}/foto`, { metodo: "PUT", corpo: jpg, headers: { "content-type": "image/jpeg" } }); assert.equal(r.status, 200);
  r = await call("gama", `/paciente/diario/${reg}/foto`, { metodo: "PUT", corpo: jpg, headers: { "content-type": "image/jpeg" } }); assert.equal(r.status, 403);
  r = await call("alfa", `/paciente/diario/${reg}/foto`, { metodo: "PUT", corpo: new TextEncoder().encode("<svg/>"), headers: { "content-type": "image/jpeg" } }); assert.equal(r.status, 415);
  r = await call("breno", `/prof/diario/${reg}/foto`); assert.equal(r.status, 200);
  r = await call("valeria", `/prof/diario/${reg}/foto`); assert.equal(r.status, 403, "profissional sem vínculo não vê foto");
  r = await call("gama", `/paciente/diario/${reg}/foto`); assert.equal(r.status, 403);
  r = await call("breno", `/prof/diario/${reg}/comentario`, { metodo: "POST", dados: { comentario: "Ótimo prato!" } }); assert.equal(r.status, 200);
  r = await call("alfa", "/paciente/diario"); assert.equal(r.body.diario.find(x => x.id === reg).comentario, "Ótimo prato!");
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`); assert.ok(r.body.diario.some(x => x.id === reg));
  r = await call("gama", `/paciente/diario/${reg}/remover`, { metodo: "POST", dados: {} }); assert.equal(r.status, 404);
  r = await call("alfa", `/paciente/diario/${reg}/remover`, { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
});

test("22 · questionário, check-in de metas, reação ao plano, financeiro e agenda no Google", async () => {
  const hojeBR = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  // questionário liberado: paciente responde, profissional vê; PUT do profissional não apaga as respostas
  let r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "questionario", titulo: "Rastreamento de sintomas", conteudo: { qid: "sintomas" }, liberar: true } });
  assert.equal(r.status, 200); const q = r.body.id;
  r = await call("gama", `/paciente/plano/${q}/responder`, { metodo: "POST", dados: { respostas: { g0_0: 3 } } }); assert.equal(r.status, 404, "outro paciente não responde");
  r = await call("alfa", `/paciente/plano/${q}/responder`, { metodo: "POST", dados: { respostas: { g0_0: 3, g0_1: 999, "<x>": 1, g1_0: 2 } } }); assert.equal(r.status, 200);
  r = await call("breno", `/prof/nutri/item/${q}`); const c = r.body.item.conteudo;
  assert.equal(c.respostas.g0_0, 3); assert.equal(c.respostas.g0_1, 100, "valor limitado"); assert.equal(c.respostas["<x>"], undefined, "chave inválida descartada"); assert.ok(c.respondidoEm);
  r = await call("breno", `/prof/nutri/item/${q}`, { metodo: "PUT", dados: { titulo: "Rastreamento", conteudo: { qid: "sintomas", respostas: {} } } }); assert.equal(r.status, 200);
  r = await call("breno", `/prof/nutri/item/${q}`); assert.equal(r.body.item.conteudo.respostas.g0_0, 3, "respostas do paciente preservadas");
  // metas: check-in do paciente
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "metas", titulo: "Metas", conteudo: { itens: [{ texto: "Beber 2 L de água" }, { texto: "Legumes no almoço" }] }, liberar: true } });
  const metas = r.body.id;
  r = await call("alfa", `/paciente/plano/${metas}/checkin`, { metodo: "POST", dados: { data: hojeBR, indice: 1, feito: true } }); assert.equal(r.status, 200);
  r = await call("alfa", `/paciente/plano/${metas}/checkin`, { metodo: "POST", dados: { data: hojeBR, indice: 9, feito: true } }); assert.equal(r.status, 400, "meta inexistente");
  r = await call("alfa", `/paciente/plano/${metas}/checkin`, { metodo: "POST", dados: { data: "2020-01-01", indice: 0, feito: true } }); assert.equal(r.status, 400, "data antiga");
  r = await call("alfa", `/paciente/plano/${metas}/reagir`, { metodo: "POST", dados: { refeicao: 0, reacao: "gostei" } }); assert.equal(r.status, 400, "reagir só em plano");
  r = await call("breno", `/prof/nutri/item/${metas}`); assert.equal(r.body.item.conteudo.checkins[hojeBR][1], true);
  // plano: reação por refeição
  r = await call("breno", `/prof/nutri/paciente/${ctx.alfa}`, { metodo: "POST", dados: { tipo: "plano", titulo: "Plano equivalentes", conteudo: { modo: "equivalentes", refeicoes: [{ nome: "Almoço", porcoes: { cereais: 2 } }] }, liberar: true } });
  const plano = r.body.id;
  r = await call("alfa", `/paciente/plano/${plano}/reagir`, { metodo: "POST", dados: { refeicao: 0, reacao: "dificil" } }); assert.equal(r.status, 200);
  r = await call("alfa", `/paciente/plano/${plano}/reagir`, { metodo: "POST", dados: { refeicao: 0, reacao: "odiei" } }); assert.equal(r.status, 400);
  r = await call("breno", `/prof/nutri/item/${plano}`); assert.equal(r.body.item.conteudo.reacoes[0], "dificil");
  // anamnese com modelo na biblioteca
  r = await call("breno", "/prof/biblioteca", { metodo: "POST", dados: { tipo: "modelo_anamnese", titulo: "Meu roteiro", conteudo: { secoes: [{ titulo: "Objetivo", perguntas: [{ p: "Objetivo", r: "" }] }] } } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/nutri/item/${r.body.id}/duplicar`, { metodo: "POST", dados: { paciente_id: ctx.alfa } }); assert.equal(r.status, 200);
  r = await call("breno", `/prof/nutri/item/${r.body.id}`); assert.equal(r.body.item.tipo, "anamnese");
  // financeiro: só do próprio profissional
  r = await call("breno", "/prof/financeiro", { metodo: "POST", dados: { tipo: "receita", data: hojeBR, descricao: "Consulta nutricional", valor: "180,50", forma: "pix", paciente_id: ctx.alfa } });
  assert.equal(r.status, 200); const fin = r.body.id;
  r = await call("breno", "/prof/financeiro", { metodo: "POST", dados: { tipo: "receita", data: hojeBR, descricao: "Consulta", valor: "0" } }); assert.equal(r.status, 400);
  r = await call("breno", "/prof/financeiro", { metodo: "POST", dados: { tipo: "receita", data: hojeBR, descricao: "Consulta", valor: "100", paciente_id: ctx.gama } }); assert.equal(r.status, 403, "paciente sem vínculo");
  r = await call("breno", `/prof/financeiro?de=${hojeBR.slice(0, 8)}01&ate=${hojeBR}`); const l = r.body.lancamentos.find(x => x.id === fin);
  assert.equal(l.valor, 180.5); assert.equal(l.paciente_id, ctx.alfa);
  r = await call("valeria", `/prof/financeiro?de=${hojeBR.slice(0, 8)}01&ate=${hojeBR}`); assert.equal(r.body.lancamentos.some(x => x.id === fin), false, "financeiro é individual");
  r = await call("valeria", `/prof/financeiro/${fin}/remover`, { metodo: "POST", dados: {} }); assert.equal(r.status, 404);
  r = await call("alfa", `/prof/financeiro?de=${hojeBR}&ate=${hojeBR}`); assert.equal(r.status, 403);
  r = await call("breno", `/prof/financeiro/${fin}`, { metodo: "PUT", dados: { tipo: "receita", data: hojeBR, descricao: "Consulta nutricional", valor: "200", forma: "credito", status: "pendente" } }); assert.equal(r.status, 200);
  r = await call("breno", `/prof/financeiro/${fin}/remover`, { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
  // agenda no Google: link privado, revogável, sem sessão
  r = await call("breno", "/prof/agenda/ical", { metodo: "POST", dados: {} }); assert.equal(r.status, 200); const tok = r.body.token;
  assert.match(tok, /^[a-f0-9]{64}$/);
  let ics = await fetch(`${API}/ical/${tok}.ics`); assert.equal(ics.status, 200); const txt = await ics.text();
  assert.ok(txt.startsWith("BEGIN:VCALENDAR")); assert.ok(!/CPF|@/.test(txt.replace(/UID:[^\r\n]*/g, "")), "sem dados sensíveis");
  ics = await fetch(`${API}/ical/${"0".repeat(64)}.ics`); assert.equal(ics.status, 404);
  r = await call("breno", "/prof/agenda/ical/revogar", { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
  ics = await fetch(`${API}/ical/${tok}.ics`); assert.equal(ics.status, 404, "link revogado");
});
