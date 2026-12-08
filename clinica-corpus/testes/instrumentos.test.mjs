// Corpus Intelligence · testes dos instrumentos por profissional, sigilo da psicanálise,
// nota de alinhamento interdisciplinar e pré-consulta opcional. LOCAL.
// Rode depois de portal.test.mjs (mesmo TESTE_R), com o wrangler dev ligado.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const API = BASE + "/clinica/api/portal";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Testes só rodam em ambiente local.");
const R = process.env.TESTE_R || "demo";
const sess = {};
async function call(quem, caminho, { metodo = "GET", dados, headers = {}, raiz = false } = {}) {
  const h = { ...headers };
  if (sess[quem]) h.cookie = sess[quem];
  if (metodo !== "GET" && quem) h["x-corpus"] = "1";
  if (dados !== undefined) h["content-type"] = "application/json";
  const r = await fetch((raiz ? BASE : API) + caminho, { method: metodo, headers: h, body: dados !== undefined ? JSON.stringify(dados) : undefined, redirect: "manual" });
  const sc = r.headers.get("set-cookie");
  if (sc && quem) { const m = sc.match(/(__Host-corpus_[a-z])=([^;]*)/); if (m) sess[quem] = m[2] ? `${m[1]}=${m[2]}` : undefined; }
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, body: tipo.includes("json") ? await r.json() : await r.text() };
}
const diaUtil = n => { let d = new Date(Date.now() - 3 * 3600e3 + n * 864e5); while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 864e5); return d.toISOString().slice(0, 10); };
const ctx = {};
const auditoria = async acao => (await call("admin", `/admin/auditoria?acao=${acao}`)).body.registros;

test("N01 · logins e paciente com consulta na nutrição e na psicanálise", async () => {
  let r = await call("admin", "/auth/login", { metodo: "POST", dados: { portal: "admin", email: `admin${R}@teste.invalid`, senha: "SenhaAdmin1234" } });
  assert.equal(r.status, 200, "rode antes portal.test.mjs com o mesmo TESTE_R");
  // a Roberta não é preparada em portal.test.mjs: e-mail + convite de uso único + senha
  const lista = (await call("admin", "/admin/profissionais")).body.profissionais, rob = lista.find(p => p.slug === "roberta");
  if (!rob.email) {
    r = await call("admin", `/admin/profissionais/${rob.id}`, { metodo: "PUT", dados: { email: `roberta${R}@corpus.invalid` } }); assert.equal(r.status, 200);
    r = await call("admin", `/admin/profissionais/${rob.id}/convite`, { metodo: "POST", dados: {} }); assert.equal(r.status, 200);
    r = await call("x", "/auth/definir-senha", { metodo: "POST", dados: { token: r.body.link.split("#t=")[1], senha: "Senharoberta2026x" } }); assert.equal(r.status, 200);
  }
  for (const s of ["breno", "valeria", "roberta", "viviane"]) {
    r = await call(s, "/auth/login", { metodo: "POST", dados: { portal: "profissional", email: `${s}${R}@corpus.invalid`, senha: `Senha${s}2026x` } }); assert.equal(r.status, 200, s);
  }
  for (const p of ["eps", "zeta"]) {
    const email = `${p}${R}${Date.now()}@teste.invalid`;
    r = await call(p, "/auth/cadastro", { metodo: "POST", dados: { nome: `Paciente Teste ${p}`, telefone: p === "eps" ? "31990000061" : "31990000062", nascimento: "1991-04-04", senha: "senhaPac1", aceite: true, email } });
    assert.equal(r.status, 201);
    r = await call(p, "/auth/login", { metodo: "POST", dados: { portal: "paciente", email, senha: "senhaPac1" } }); assert.equal(r.status, 200);
  }
  r = await call("eps", "/auth/eu"); ctx.pac = r.body.id || r.body.usuario?.id; assert.ok(ctx.pac, "id do paciente");
  for (const [prof, serv, n] of [["breno", "consulta", 30], ["viviane", "psicanalise", 31]]) {
    const dia = diaUtil(n);
    r = await call("eps", `/paciente/horarios?profissional=${prof}&servico=${serv}&data=${dia}`); assert.ok(r.body.horarios?.length, `${prof} tem horário`);
    r = await call("eps", "/paciente/consultas", { metodo: "POST", dados: { profissional: prof, servico: serv, data: dia, hora: r.body.horarios[0], chave: crypto.randomUUID() } });
    assert.equal(r.status, 200, JSON.stringify(r.body)); ctx["ap_" + prof] = r.body.id;
  }
});

test("N02 · instrumentos da nutrição: catálogo por profissional e validação no servidor", async () => {
  let r = await call("breno", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.status, 200); assert.equal(r.body.disciplina, "nutricao");
  assert.deepEqual(r.body.instrumentos.meus, ["bio_calorimetria", "bariatrica", "metas_esporte"]);
  assert.ok(r.body.instrumentos.outros.includes("onco") && !r.body.instrumentos.outros.includes("psi_sessao"), "psicanálise fora do catálogo da nutrição");
  assert.deepEqual(r.body.alinhamentos, []);
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "bio_calorimetria", data: diaUtil(-1), dados: { peso: 82.4, gordura_pct: 24.1, tmb_medida: 1910, tmb_estimada: 1720, formula: "mifflin_st_jeor", qr: 0.78, preparo: ["jejum_adequado"] } } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.bio = r.body.id;
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "bio_calorimetria", dados: { peso: 9000 } } });
  assert.equal(r.status, 400, "fora da faixa");
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "bio_calorimetria", dados: { formula: "inventada" } } });
  assert.equal(r.status, 400, "opção inexistente");
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "bio_calorimetria", dados: { campo_estranho: "x" } } });
  assert.equal(r.status, 400, "campo fora do catálogo é descartado e nada é gravado");
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "psi_sessao", dados: { notas: "teste" } } });
  assert.equal(r.status, 403, "nutricionista não usa instrumento da psicanálise");
  r = await call("breno", `/prof/instrumentos/item/${ctx.bio}`, { metodo: "PUT", dados: { dados: { peso: 81.9, gordura_pct: 23.8, tmb_medida: 1910, tmb_estimada: 1720 } } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.body.registros.length, 1); assert.equal(r.body.registros[0].dados.peso, 81.9); assert.equal(r.body.registros[0].confidencial, false);
  r = await call("roberta", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.status, 403, "sem vínculo nem consulta, a Roberta não acessa o paciente");
  r = await call("valeria", `/prof/instrumentos/item/${ctx.bio}`, { metodo: "PUT", dados: { dados: { peso: 50 } } });
  assert.equal(r.status, 403, "registro de outro profissional não pode ser alterado");
});

test("N03 · psicanálise: registro confidencial isolado da nutrição", async () => {
  let r = await call("viviane", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.status, 200); assert.equal(r.body.disciplina, "psicanalise");
  assert.deepEqual(r.body.instrumentos.meus, ["psi_sessao"]); assert.deepEqual(r.body.instrumentos.outros, []);
  assert.equal(r.body.registros.length, 0, "a analista não vê os registros da nutrição");
  r = await call("viviane", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "psi_sessao", data: diaUtil(-14), dados: { numero: 1, presenca: "compareceu", frequencia: "semanal", temas_comida: ["compulsao", "culpa_depois_de_comer"], comida: "CONTEUDO-INTIMO-SESSAO", notas: "nota privada" } } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); ctx.psi = r.body.id;
  r = await call("viviane", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "psi_sessao", data: diaUtil(-7), dados: { numero: 2, presenca: "faltou_com_aviso" } } });
  assert.equal(r.status, 200);
  r = await call("viviane", `/prof/instrumentos/${ctx.pac}`, { metodo: "POST", dados: { tipo: "bio_calorimetria", dados: { peso: 70 } } });
  assert.equal(r.status, 403, "psicanálise não usa instrumento da nutrição");
  r = await call("viviane", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.body.registros.length, 2); assert.equal(r.body.registros[0].confidencial, true);
  assert.equal(r.body.sessoes.sessoes, 1); assert.equal(r.body.sessoes.faltas, 1); assert.equal(r.body.sessoes.presenca, 50);
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`);
  assert.ok(!JSON.stringify(r.body).includes("CONTEUDO-INTIMO-SESSAO"), "nada da sessão chega à nutrição");
  assert.equal(r.body.registros.length, 1);
  r = await call("breno", `/prof/instrumentos/item/${ctx.psi}`, { metodo: "PUT", dados: { dados: { notas: "x" } } });
  assert.equal(r.status, 403);
  r = await call("breno", `/prof/instrumentos/item/${ctx.psi}/remover`, { metodo: "POST", dados: {} });
  assert.equal(r.status, 403);
  r = await call("admin", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.status, 403, "a administração não lê instrumentos");
  r = await call("eps", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.status, 403);
  const neg = await auditoria("instrumento_acesso_negado");
  assert.ok(neg.length >= 2, "tentativas negadas ficam na auditoria");
});

test("N04 · nota de alinhamento interdisciplinar só com autorização", async () => {
  let r = await call("viviane", `/prof/instrumentos/${ctx.pac}/alinhamento`, { metodo: "POST", dados: { texto: "Acolher episódios de compulsão sem restrição rígida.", autorizado: false } });
  assert.equal(r.status, 200); ctx.nota = r.body.id;
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`);
  assert.deepEqual(r.body.alinhamentos, [], "não autorizada: a nutrição não vê");
  r = await call("viviane", `/prof/instrumentos/alinhamento/${ctx.nota}`, { metodo: "PUT", dados: { autorizado: true } });
  assert.equal(r.status, 400, "exige confirmar a autorização do paciente");
  r = await call("viviane", `/prof/instrumentos/alinhamento/${ctx.nota}`, { metodo: "PUT", dados: { autorizado: true, confirmacao: true } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.body.alinhamentos.length, 1); assert.match(r.body.alinhamentos[0].texto, /compulsão/); assert.equal(r.body.alinhamentos[0].autor, "Viviane Freitas");
  r = await call("valeria", `/prof/instrumentos/${ctx.pac}`);
  assert.equal(r.status, 403, "nutricionista sem acesso ao paciente também não vê a nota");
  r = await call("breno", `/prof/instrumentos/${ctx.pac}/alinhamento`, { metodo: "POST", dados: { texto: "Nota da nutrição", autorizado: true, confirmacao: true } });
  assert.equal(r.status, 403, "só a psicanálise escreve a nota");
  r = await call("breno", `/prof/instrumentos/alinhamento/${ctx.nota}`, { metodo: "PUT", dados: { texto: "alterada", autorizado: true, confirmacao: true } });
  assert.equal(r.status, 403);
  assert.ok((await auditoria("alinhamento_visualizado")).length >= 1, "leitura da nota auditada");
  r = await call("viviane", `/prof/instrumentos/alinhamento/${ctx.nota}`, { metodo: "PUT", dados: { autorizado: false } });
  assert.equal(r.status, 200);
  r = await call("breno", `/prof/instrumentos/${ctx.pac}`);
  assert.deepEqual(r.body.alinhamentos, [], "revogada: some na hora");
  assert.ok((await auditoria("alinhamento_revogado")).length >= 1);
});

test("N05 · pré-consulta opcional pelo site (link de uso restrito) e pelo portal", async () => {
  const dia = diaUtil(32);
  let r = await call("zeta", `/paciente/horarios?profissional=breno&servico=consulta&data=${dia}`);
  const hora = r.body.horarios[0];
  r = await call(null, "/clinica/api/agendar", { raiz: true, metodo: "POST", dados: { profissional: "breno", servico: "consulta", data: dia, hora, nome: "Visitante Pre Consulta", telefone: "31990000063", consentimento: true, observacoes: "Fiz a estimativa no site (deu 2.050 kcal/dia)." } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.match(r.body.checkin || "", /^[A-Za-z0-9_-]{40,60}$/, "o site recebe o link da pré-consulta");
  const tok = r.body.checkin;
  r = await call(null, "/clinica/api/pre-consulta", { raiz: true, metodo: "POST", dados: { checkin: "x".repeat(43), objetivo: "teste" } });
  assert.equal(r.status, 403, "link inválido");
  r = await call(null, "/clinica/api/pre-consulta", { raiz: true, metodo: "POST", dados: { checkin: tok } });
  assert.equal(r.status, 400, "vazio");
  r = await call(null, "/clinica/api/pre-consulta", { raiz: true, metodo: "POST", dados: { checkin: tok, objetivo: "Medir meu gasto real", medicamentos: "Metformina 500 mg", exames: "sim", observacoes: "Treino de manhã" } });
  assert.equal(r.status, 200);
  r = await call("breno", `/agenda/dados?de=${dia}&ate=${dia}`);
  const c = r.body.consultas.find(x => x.paciente === "Visitante Pre Consulta"); assert.ok(c, "consulta na agenda do Breno");
  assert.equal(c.preConsultaFeita, true); assert.match(c.notas, /2\.050 kcal/, "estimativa da calculadora chega à observação");
  r = await call("breno", `/agenda/consultas/${c.id}`);
  assert.equal(r.body.preConsulta.medicamentos, "Metformina 500 mg"); assert.equal(r.body.preConsulta.exames, "sim");
  r = await call("admin", `/agenda/consultas/${c.id}`);
  assert.equal(r.body.preConsulta, null, "a recepção não lê o conteúdo"); assert.equal(r.body.consulta.preConsultaFeita, true);
  assert.ok((await auditoria("pre_consulta_preenchida")).length >= 1); assert.ok((await auditoria("pre_consulta_visualizada")).length >= 1);
  // portal do paciente
  r = await call("eps", `/paciente/consultas/${ctx.ap_breno}/pre-consulta`, { metodo: "PUT", dados: { objetivo: "Ganhar massa muscular", exames: "nao_sei" } });
  assert.equal(r.status, 200);
  r = await call("eps", `/paciente/consultas/${ctx.ap_breno}/pre-consulta`);
  assert.equal(r.body.preConsulta.objetivo, "Ganhar massa muscular");
  r = await call("zeta", `/paciente/consultas/${ctx.ap_breno}/pre-consulta`, { metodo: "PUT", dados: { objetivo: "invasão" } });
  assert.equal(r.status, 404, "outro paciente não alcança a consulta");
  r = await call("viviane", `/agenda/consultas/${ctx.ap_breno}`);
  assert.equal(r.status, 403, "outro profissional não lê a pré-consulta");
});

test("N06 · paciente e profissional logados no mesmo navegador não derrubam um ao outro", async () => {
  // o mesmo navegador guarda os dois cookies (um por portal)
  const juntos = `${sess.breno}; ${sess.eps}`;
  assert.notEqual(sess.breno.split("=")[0], sess.eps.split("=")[0], "cookies diferentes por portal");
  let r = await call(null, "/agenda/dados?de=2026-12-01&ate=2026-12-07", { headers: { cookie: juntos, "x-corpus-portal": "profissional" } });
  assert.equal(r.status, 200, "Minha agenda continua abrindo");
  r = await call(null, "/paciente/consultas", { headers: { cookie: juntos, "x-corpus-portal": "paciente" } });
  assert.equal(r.status, 200, "Minhas consultas continua abrindo");
  r = await call(null, "/auth/eu", { headers: { cookie: juntos, "x-corpus-portal": "paciente" } });
  assert.equal(r.body.papel, "patient");
  r = await call(null, "/auth/eu", { headers: { cookie: juntos, "x-corpus-portal": "profissional" } });
  assert.equal(r.body.papel, "professional");
});
