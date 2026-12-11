// CORPUS CONNECT · MODO DEMONSTRAÇÃO da Área do Paciente
// Abre o app real (as mesmas telas do portal) com DADOS FICTÍCIOS guardados só na memória do navegador.
// Nada vai para o servidor: as chamadas à API do portal são respondidas aqui. Recarregar a página volta ao início.
// Uso: apresentar e testar a experiência sem login e sem dados de pacientes reais.
import { ALIMENTOS } from "/clinica/portal/alimentos.js";

const API = "/clinica/api/portal";
const BR = (desloc = 0) => new Date(Date.now() - 3 * 3600e3 + desloc * 864e5).toISOString().slice(0, 10);
const agoraISO = () => new Date().toISOString();
const id = () => "demo-" + Math.random().toString(36).slice(2, 12);
const PROF = { id: "demo-prof-0001", nome: "Nutricionista de exemplo", especialidade: "Nutricionista", registro: "", foto: null, slug: "exemplo" };
const PAC = { id: "demo-pac-0001", papel: "patient", nome: "Paciente Exemplo", email: "exemplo@demonstracao.invalid", usuario: null, trocarSenha: false, menor: false };

// item do plano a partir do banco de alimentos (valores reais da tabela de referência, quantidades fictícias)
const it = (aid, g, med) => { const a = ALIMENTOS.find(x => x.id === aid); return { aid, nome: a.n, gr: a.g, g, med, b: { kcal: a.kcal, cho: a.cho, ptn: a.ptn, lip: a.lip, fib: a.fib } }; };
const PLANO = { id: "demo-plano-0001", tipo: "plano", titulo: "Plano alimentar (exemplo)", data: BR(-12), liberado: true, profissional: PROF.nome, registro: "", especialidade: PROF.especialidade,
  conteudo: { modo: "calculado", kcalPaciente: true, compras: { dias: 7 }, rotina: "Exemplo: trabalho das 8h às 17h, treino às 19h.",
    refeicoes: [
      { tipo: "cafe", nome: "Café da manhã", hora: "07:00", itens: [it("pao-integral", 50, "2 fatias"), it("ovo", 100, "2 unidades"), it("mamao", 150, "1 fatia média"), it("leite-desnatado", 200, "1 copo")],
        subs: "Exemplo: pão integral por 3 colheres de sopa de cuscuz; mamão por 1 banana prata." },
      { tipo: "lanche_manha", nome: "Lanche da manhã", hora: "10:00", itens: [it("iogurte-natural", 170, "1 pote"), it("aveia", 15, "1 colher de sopa")] },
      { tipo: "almoco", nome: "Almoço", hora: "12:30", itens: [it("arroz-integral", 90, "2 colheres de servir"), it("feijao-carioca", 86, "1 concha"), it("frango-grelhado", 120, "1 filé médio"), it("alface", 30, "1 prato de sobremesa"), it("tomate", 60, "4 rodelas"), it("azeite", 5, "1 colher de chá")],
        subs: "Exemplo: o frango pode ser trocado por peixe grelhado na mesma quantidade." },
      { tipo: "lanche_tarde", nome: "Lanche da tarde", hora: "16:00", itens: [it("banana-prata", 90, "1 unidade"), it("castanha-para", 8, "2 unidades")] },
      { tipo: "jantar", nome: "Jantar", hora: "19:30", itens: [it("batata-doce", 150, "1 unidade média"), it("tilapia", 120, "1 filé"), it("brocolis", 80, "1 xícara")], subs: "Exemplo: batata-doce por 2 colheres de servir de arroz integral." },
      { tipo: "ceia", nome: "Ceia", hora: "22:00", itens: [it("queijo-minas", 30, "1 fatia")] }
    ],
    orientacoes: "Exemplo de orientação: beba água ao longo do dia e prefira preparações grelhadas, cozidas ou assadas." } };
const METAS = { id: "demo-metas-001", tipo: "metas", titulo: "Metas (exemplo)", data: BR(-12), liberado: true, profissional: PROF.nome, registro: "",
  conteudo: { agua: 2.5, itens: [{ texto: "Legumes no almoço e no jantar", status: "andamento" }, { texto: "Caminhar 30 minutos", status: "andamento" }], checkins: { [BR(-1)]: { 0: true }, [BR(-2)]: { 0: true, 1: true } } } };
const av = (dias, peso, gord, cint, quad, abd) => ({ id: id(), tipo: "avaliacao", titulo: "Avaliação (exemplo)", data: BR(dias), liberado: true, profissional: PROF.nome, registro: "",
  conteudo: { medidas: { peso, altura: 170, cintura: cint, quadril: quad, abdomen: abd, braco: 31, coxa: 56 }, resultados: { gordura: gord, imc: Math.round(peso / 2.89 * 10) / 10 } } });
const ITENS = [PLANO, METAS, av(-12, 79.9, 27.1, 88, 104, 92), av(-45, 81.6, 28.4, 91, 105, 95), av(-80, 84.2, 29.8, 94, 107, 98),
  { id: "demo-exames-01", tipo: "exames", titulo: "Exames (exemplo)", data: BR(-14), liberado: true, profissional: PROF.nome, registro: "",
    conteudo: { coleta: BR(-16), itens: [{ exame: "Glicemia de jejum", valor: 92, unidade: "mg/dL", min: 70, max: 99 }, { exame: "Vitamina D (25-OH)", valor: 24, unidade: "ng/mL", min: 30, max: 100 },
      { exame: "Ferritina", valor: 68, unidade: "ng/mL", min: 15, max: 150 }, { exame: "Triglicerídeos", valor: 162, unidade: "mg/dL", min: "", max: 150 }] } },
  { id: "demo-pedido-01", tipo: "pedido_exames", titulo: "Pedido de exames (exemplo)", data: BR(-12), liberado: true, profissional: PROF.nome, registro: "", conteudo: { exames: ["Hemograma completo", "Glicemia de jejum", "Perfil lipídico", "Vitamina D (25-OH)"], jejum: "Jejum de 8 horas (exemplo)." } },
  { id: "demo-presc-001", tipo: "prescricao", titulo: "Suplementos (exemplo)", data: BR(-12), liberado: true, profissional: PROF.nome, registro: "", conteudo: { itens: [{ nome: "Suplemento de exemplo", dose: "conforme orientação", posologia: "exemplo", duracao: "exemplo" }] } },
  { id: "demo-orient-01", tipo: "orientacao", titulo: "Como montar o prato (exemplo)", data: BR(-12), liberado: true, profissional: PROF.nome, registro: "", conteudo: { texto: "Material educativo de exemplo: metade do prato com vegetais, um quarto com proteína e um quarto com carboidrato." } }];
let DIARIO = [
  { id: id(), data: BR(), hora: "07:10", refeicao: "cafe", texto: "", agua: null, sensacao: "", foto: false, comentario: "", planoRef: "demo-plano-0001:0" },
  { id: id(), data: BR(), hora: "10:20", refeicao: "lanche_manha", texto: "Iogurte com aveia", agua: null, sensacao: "Satisfeito", foto: true, comentario: "" },
  { id: id(), data: BR(), hora: "08:00", refeicao: "outro", texto: "", agua: 500, foto: false },
  { id: id(), data: BR(), hora: "11:00", refeicao: "outro", texto: "", agua: 750, foto: false },
  { id: id(), data: BR(), hora: "13:00", refeicao: "outro", texto: "", agua: 600, foto: false },
  { id: id(), data: BR(-1), hora: "12:40", refeicao: "almoco", texto: "Arroz integral, feijão, frango e salada", agua: 300, sensacao: "Comi com calma", foto: true, comentario: "Ótimo prato, bem colorido! (comentário de exemplo)", comentadoPor: PROF.nome },
  { id: id(), data: BR(-1), hora: "19:50", refeicao: "jantar", texto: "Batata-doce com tilápia", agua: null, sensacao: "Satisfeito", foto: true, comentario: "" }
];
let COMPRAS = { plano: PLANO.id, marcados: { "ovo de galinha cozido": true }, extras: [{ id: "x1demo", nome: "Temperos naturais", cat: "hortifruti", feito: false }] };
const t0 = Date.now();
let CHAT = [
  { id: id(), minha: true, texto: "Posso trocar a tilápia do jantar por frango?", foto: false, em: new Date(t0 - 26 * 3600e3).toISOString(), lida: new Date(t0 - 25 * 3600e3).toISOString() },
  { id: id(), minha: false, texto: "Pode sim, na mesma quantidade. Veja também o botão Substituir alimento. (mensagem de exemplo)", foto: false, em: new Date(t0 - 25 * 3600e3).toISOString(), lida: new Date(t0 - 24 * 3600e3).toISOString() },
  { id: id(), minha: false, texto: "Lembre de responder a pré-consulta antes do retorno. (mensagem de exemplo)", foto: false, em: new Date(t0 - 40 * 60e3).toISOString(), lida: null }
];
const RETORNO = { id: "demo-consulta-1", data: BR(3), hora: "14:00", duracao: 60, servico: "Retorno", status: "confirmada", situacao: "Confirmada", profissional: PROF.nome, especialidade: PROF.especialidade, foto: null, notas: "", google: null, preConsulta: false };
let PRE = null;
const NOTIF = [{ id: "n1", titulo: "Nova mensagem", texto: `${PROF.nome} respondeu no chat`, secao: "chat", lida: null, em: new Date(t0 - 40 * 60e3).toISOString() }];

// ---------------------------------------------------------------- respostas
const ok = (dados, status = 200) => new Response(JSON.stringify(dados), { status, headers: { "content-type": "application/json" } });
const nao = (msg = "Esta ação não está disponível no modo demonstração.") => ok({ erro: "demo", mensagem: msg }, 400);
function responder(rota, met, b) {
  if (rota === "/auth/eu") return ok(PAC);
  if (rota === "/auth/logout") return ok({ ok: true });
  if (rota === "/notificacoes") return ok({ notificacoes: NOTIF });
  if (rota === "/notificacoes/lidas") { NOTIF.forEach(n => { n.lida = agoraISO(); }); return ok({ ok: true }); }
  if (rota === "/paciente/plano" && met === "GET") return ok({ itens: ITENS });
  let m = rota.match(/^\/paciente\/plano\/([^/]+)\/(reagir|checkin|responder)$/);
  if (m) { const i = ITENS.find(x => x.id === m[1]); if (!i) return nao();
    if (m[2] === "reagir") { i.conteudo.reacoes ||= {}; if (b.reacao) i.conteudo.reacoes[b.refeicao] = b.reacao; else delete i.conteudo.reacoes[b.refeicao]; }
    if (m[2] === "checkin") { const c = i.conteudo.checkins ||= {}; c[b.data] ||= {}; if (b.feito) c[b.data][b.indice] = true; else delete c[b.data][b.indice]; }
    return ok({ ok: true }); }
  if (rota === "/paciente/diario" && met === "GET") return ok({ diario: [...DIARIO].sort((a, b) => (b.data + (b.hora || "")).localeCompare(a.data + (a.hora || ""))) });
  if (rota === "/paciente/diario" && met === "POST") { const x = { id: id(), data: b.data, hora: b.hora, refeicao: b.refeicao, texto: b.texto || "", agua: b.agua || null, sensacao: b.sensacao || "", foto: Boolean(b.temFoto), comentario: "", planoRef: b.planoRef || null }; DIARIO.push(x); return ok({ ok: true, id: x.id }); }
  m = rota.match(/^\/paciente\/diario\/([^/]+)\/(remover|foto)$/);
  if (m) { if (m[2] === "remover") DIARIO = DIARIO.filter(x => x.id !== m[1]); return ok({ ok: true }); }
  if (rota === "/paciente/compras") { if (met === "PUT") COMPRAS = JSON.parse(JSON.stringify(b)); return ok({ ok: true, compras: COMPRAS }); }
  if (rota === "/paciente/chat") return ok({ conversas: [{ id: PROF.id, nome: PROF.nome, especialidade: PROF.especialidade, foto: null, naoLidas: CHAT.filter(x => !x.minha && !x.lida).length,
    ultima: { ...CHAT.at(-1), texto: CHAT.at(-1).texto || "Foto" } }], naoLidas: CHAT.filter(x => !x.minha && !x.lida).length });
  m = rota.match(/^\/paciente\/chat\/foto\/([^/]+)$/); if (m) return ok({ ok: true });
  if (rota === `/paciente/chat/${PROF.id}`) {
    if (met === "POST") { const x = { id: id(), minha: true, texto: b.texto || "", foto: Boolean(b.temFoto), em: agoraISO(), lida: null }; CHAT.push(x);
      setTimeout(() => { x.lida = agoraISO(); }, 2500);
      setTimeout(() => CHAT.push({ id: id(), minha: false, texto: "Resposta automática da demonstração. No app real, a resposta vem do seu profissional.", foto: false, em: agoraISO(), lida: null }), 6000);
      return ok({ ok: true, id: x.id, em: x.em }); }
    CHAT.filter(x => !x.minha).forEach(x => { x.lida ||= agoraISO(); }); NOTIF.forEach(n => { n.lida ||= agoraISO(); });
    return ok({ profissional: PROF, mensagens: CHAT }); }
  if (rota.startsWith("/paciente/chat/")) return ok({ erro: "proibido", mensagem: "Conversa indisponível." }, 403);
  if (rota === "/paciente/consultas" && met === "GET") return ok({ consultas: [{ ...RETORNO, preConsulta: Boolean(PRE) }, { ...RETORNO, id: "demo-consulta-0", data: BR(-12), status: "realizada", situacao: "Realizada", servico: "Consulta nutricional" }] });
  if (rota === `/paciente/consultas/${RETORNO.id}/pre-consulta`) { if (met === "PUT") { PRE = { ...b, complemento: { ...b } }; return ok({ ok: true }); } return ok({ preConsulta: PRE }); }
  if (rota === "/paciente/historico") return ok({ historico: [{ id: "demo-at-1", data: BR(-12), hora: "14:00", servico: "Consulta nutricional", profissional: PROF.nome, especialidade: PROF.especialidade, foto: null, liberado: true, orientacoes: "Orientações de exemplo liberadas pelo profissional.", medidas: null, documentos: [] }], medidas: [] });
  if (rota === "/paciente/documentos") return ok({ documentos: [] });
  if (rota === "/paciente/profissionais") return ok({ profissionais: [{ ...PROF, areas: ["Exemplo"], atendimentos: 1 }] });
  if (rota === "/paciente/painel") return ok({ perfil: { nome: PAC.nome, email: PAC.email, telefone: "", nascimento: "1990-01-01", menor: false, foto: null }, proxima: { ...RETORNO }, ultimo: { data: BR(-12), servico: "Consulta nutricional", profissional: PROF.nome },
    responsavel: null, documentos: 0, naoLidas: 1, agendaveis: [] });
  if (rota === "/paciente/perfil") return ok({ perfil: { nome: PAC.nome, email: PAC.email, telefone: "", nascimento: "1990-01-01", sexo: "", cpf: "", endereco: "", menor: false, responsavel: null, objetivo: "", alergias: "", medicamentos: "", condicoes: "", contato_emergencia: "", desde: BR(-90), foto: null } });
  if (rota === "/paciente/acessos") return ok({ acessos: [] });
  if (rota === "/paciente/consentimentos") return ok({ consentimentos: [] });
  if (met === "GET") return ok({ erro: "demo", mensagem: "Indisponível no modo demonstração." }, 404);
  return nao();
}

// fotos do exemplo: ilustração simples de um prato (o modo demonstração não guarda imagens)
const PRATO = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#EAF1FD"/><circle cx="60" cy="60" r="44" fill="#fff" stroke="#D6E4FB" stroke-width="4"/><path d="M60 60 L60 22 A38 38 0 0 1 96 70 Z" fill="#7FC27A"/><path d="M60 60 L96 70 A38 38 0 0 1 40 93 Z" fill="#F2C46D"/><path d="M60 60 L40 93 A38 38 0 0 1 60 22 Z" fill="#E7A37E"/><text x="60" y="114" font-family="Inter,Arial" font-size="9" fill="#4A5A7A" text-anchor="middle">foto de exemplo</text></svg>`);
const trocaFotos = raiz => raiz.querySelectorAll?.("img").forEach(img => { const s = img.getAttribute("src") || ""; if (/\/(diario|chat)\/(foto\/)?demo-[^/]*(\/foto)?$/.test(s)) img.src = PRATO; });

const fetchReal = window.fetch.bind(window);
window.fetch = async (url, op = {}) => {
  const u = new URL(typeof url === "string" ? url : url.url, location.origin);
  if (!u.pathname.startsWith(API)) return fetchReal(url, op);
  let b = {}; try { b = op.body && typeof op.body === "string" ? JSON.parse(op.body) : {}; } catch { b = {}; }
  await new Promise(r => setTimeout(r, 120));
  return responder(u.pathname.slice(API.length), (op.method || "GET").toUpperCase(), b);
};
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && trocaFotos(n)))).observe(document.documentElement, { childList: true, subtree: true });

// faixa fixa avisando que é demonstração
const faixa = document.createElement("div");
faixa.className = "demo-faixa"; faixa.setAttribute("role", "note");
faixa.textContent = "MODO DEMONSTRAÇÃO · dados fictícios, nada é salvo";
document.body.prepend(faixa);
document.documentElement.classList.add("modo-demo");
await import("/clinica/portal/paciente.js");
