// CORPUS CONNECT · telas de acesso (login, cadastro, recuperação, convite, verificação, admin inicial)
import { api, h, ic, foto, msg, enviando, campo, senhaInput, valores, soDigitos, mascaraTel, mascaraCpf, cpfValido, destinoDe, $ } from "/clinica/portal/nucleo.js";

const pagina = document.body.dataset.pagina || "";
const [portal, tela] = pagina.split(":");
const PAPEL = { paciente: "patient", profissional: "professional", admin: "admin" }[portal];
const MIN = { paciente: 8, profissional: 10, admin: 12 }[portal];
const app = document.getElementById("app");

// token de convite/redefinição vem no #fragmento (não vai para o servidor nem para o histórico)
const token = (location.hash.match(/t=([A-Za-z0-9_-]+)/) || [])[1] || "";
if (token) history.replaceState(null, "", location.pathname);
const params = new URLSearchParams(location.search);
if (params.toString()) history.replaceState(null, "", location.pathname);

const LADO = {
  paciente: { tag: "Área do Paciente", h1: ["Seu cuidado, ", h("em", {}, "organizado em um só lugar.")], lead: "Consultas, orientações da equipe, documentos e a sua evolução na Clínica Corpus, com privacidade.",
    lista: [["escudo", "Seus dados protegidos pela LGPD: só você e o profissional que atende você têm acesso."], ["cal", "Agende, acompanhe e peça reagendamento das suas consultas."], ["docs", "Orientações e documentos liberados pelos profissionais sempre à mão."]] },
  profissional: { tag: "Área do Profissional", h1: ["Seu consultório, ", h("em", {}, "organizado e seguro.")], lead: "Agenda, pacientes, prontuário e documentos em um só lugar, com registros protegidos e auditados.",
    lista: [["cal", "Agenda do dia, da semana e do mês."], ["clipboard", "Prontuário por profissão, com adendos rastreáveis."], ["cadeado", "Cada profissional vê só os próprios pacientes e registros."]] },
  admin: { tag: "Administração", h1: ["Gestão da clínica ", h("em", {}, "com controle e segurança.")], lead: "Cadastros, profissionais, agenda, indicadores e auditoria. Sem acesso ao conteúdo clínico.",
    lista: [["grafico", "Indicadores da operação em tempo real."], ["users", "Aprovação de cadastros e gestão de contas."], ["auditoria", "Histórico completo de acessos e operações."]] }
}[portal];

function moldura(conteudo) {
  const outros = { paciente: [["Sou profissional", "/clinica/profissional/login/"]], profissional: [["Sou paciente", "/clinica/paciente/login/"]], admin: [["Área do paciente", "/clinica/paciente/login/"]] }[portal];
  app.replaceChildren(h("div", { class: "acesso" },
    h("aside", { class: "ac-lado" },
      h("div", {}, h("a", { class: "ac-logo", href: "/clinica/" }, h("img", { src: "/clinica/img/logo-corpus-branca.svg", alt: "Clínica Corpus · Nutrição Avançada" })),
        h("p", { class: "ac-tag" }, LADO.tag), h("h1", {}, LADO.h1), h("p", { class: "lead" }, LADO.lead),
        h("ul", { class: "ac-lista" }, LADO.lista.map(([i, t]) => h("li", {}, ic(i), h("span", {}, t))))),
      h("div", { class: "ac-pe" }, h("a", { href: "/clinica/" }, "← Voltar ao site"), h("span", {}, h("a", { href: "/clinica/portal/privacidade/" }, "Privacidade"), " · ", h("a", { href: "/clinica/portal/termos/" }, "Termos de uso")))),
    h("main", { class: "ac-main" }, h("div", { class: "ac-card" }, conteudo,
      h("p", { class: "ac-seguro" }, ic("cadeado"), "Conexão protegida · dados tratados conforme a LGPD"),
      h("p", { class: "ac-outros" }, outros.map(([t, l]) => h("a", { href: l }, t)), h("a", { href: "/clinica/" }, "Site da clínica"))))));
}

function sucesso(titulo, texto, botao, link) {
  moldura(h("div", { class: "sucesso" }, h("div", { class: "sel" }, ic("ok")), h("h2", {}, titulo), h("p", {}, texto), botao ? h("a", { class: "bt bt-pri bt-bloco", href: link }, botao) : null));
}

function form(campos, rotulo, aoEnviar) {
  const aviso = h("div", { "aria-live": "polite" });
  const bt = h("button", { class: "bt bt-pri bt-bloco", type: "submit" }, rotulo);
  const f = h("form", { novalidate: true }, aviso, campos, bt);
  f.addEventListener("submit", async e => {
    e.preventDefault(); msg(aviso, "");
    try { await enviando(bt, () => aoEnviar(valores(f), f, aviso)); }
    catch (err) { msg(aviso, err.message); }
  });
  return { f, aviso };
}

// --------------------------------------------------------------- telas
const TELAS = {
  async raiz() {
    try { const eu = await api("/auth/eu"); location.replace(eu.papel === PAPEL ? destinoDe(eu.papel) : `/clinica/${portal}/login/`); }
    catch { location.replace(`/clinica/${portal}/login/`); }
  },

  async login() {
    // sessão de OUTRA área aberta neste navegador: não redireciona para lá; avisa e troca ao entrar
    let outraSessao = null;
    api("/auth/eu").then(eu => {
      if (eu.papel === PAPEL) return location.replace(destinoDe(eu.papel));
      outraSessao = eu;
      const nomes = { patient: "Área do Paciente", professional: "Área do Profissional", admin: "Administração" };
      msg(aviso, `Este navegador está conectado na ${nomes[eu.papel]}${eu.nome ? " como " + eu.nome : ""}. Ao entrar aqui, aquela sessão será encerrada.`, "info");
    }).catch(() => {});
    let escolhido = null;
    const prof = portal === "profissional";
    const email = h("input", { type: prof ? "text" : "email", name: "email", autocomplete: "username", inputmode: "email", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 200 });
    const { f, aviso } = form([campo(prof ? "Usuário ou e-mail" : "E-mail", email), campo("Senha", senhaInput("senha")),
      h("div", { class: "ac-links" }, h("a", { href: `/clinica/${portal}/esqueci/` }, "Esqueci minha senha"))], "Entrar", async d => {
      if (!d.email || !d.senha) throw new Error(prof ? "Preencha usuário e senha." : "Preencha e-mail e senha.");
      if (outraSessao) { await api("/auth/logout", { metodo: "POST", dados: {} }).catch(() => {}); outraSessao = null; }
      const eu = await api("/auth/login", { metodo: "POST", dados: { portal, email: d.email, senha: d.senha } });
      location.replace(destinoDe(eu.papel));
    });
    if (params.get("sessao")) msg(aviso, "Por segurança, sua sessão foi encerrada. Entre novamente.", "info");
    const titulos = {
      paciente: ["Bem-vindo à sua área do paciente.", "Suas informações e seus atendimentos em um só lugar."],
      profissional: ["Área do profissional", "Toque na sua foto e digite a sua senha."],
      admin: ["Administração", "Acesso restrito à gestão da Clínica Corpus."]
    }[portal];
    const partes = [h("h2", {}, titulos[0]), h("p", { class: "sub" }, titulos[1])];
    if (portal === "profissional") {
      const grade = h("div", { class: "equipe-login", role: "group", "aria-label": "Profissionais" });
      const sel = h("div", { class: "eq-sel", hidden: true });
      partes.push(grade, sel);
      api("/config").then(({ profissionais }) => {
        for (const p of profissionais) {
          const b = h("button", { type: "button", class: "eq-op", "aria-pressed": "false", onclick: () => {
            escolhido = p; grade.querySelectorAll(".eq-op").forEach(x => x.setAttribute("aria-pressed", x === b));
            sel.hidden = false; sel.replaceChildren(h("img", { src: foto(p.foto), alt: "" }), h("div", {}, h("b", {}, p.nome), h("span", {}, [p.especialidade, p.registro].filter(Boolean).join(" · "))));
            email.value = p.slug; f.querySelector("input[name=senha]")?.focus();
          } }, p.foto ? h("img", { src: foto(p.foto), alt: "", width: 58, height: 58 }) : h("span", { class: "av" }, p.nome[0]), h("b", {}, p.nome.split(" ")[0]), h("span", {}, p.especialidade));
          grade.append(b);
        }
      }).catch(() => {});
    }
    partes.push(f);
    if (portal === "paciente") partes.push(h("div", { class: "ac-sep" }, "Ainda não tem conta?"), h("a", { class: "bt bt-lin bt-bloco", href: "/clinica/paciente/cadastro/" }, "Criar minha conta"));
    if (portal === "profissional") partes.push(h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Primeiro acesso? Use a senha provisória que a clínica passou. O sistema vai pedir para você criar a sua senha pessoal.")));
    moldura(partes);
  },

  async cadastro() {
    const passo = [h("i", { class: "on" }), h("i"), h("i")];
    const blocoResp = h("fieldset", { class: "secao-form", hidden: true },
      h("legend", {}, "Responsável legal"),
      h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "O paciente tem menos de 18 anos. O cadastro é feito e acompanhado pelo responsável legal, e o e-mail e a senha serão dele.")),
      campo("Nome completo do responsável", h("input", { name: "resp_nome", maxlength: 100 })),
      h("div", { class: "g2" }, campo("CPF do responsável", mascaraCpf(h("input", { name: "resp_cpf", inputmode: "numeric" }))),
        campo("Parentesco", h("select", { name: "resp_parentesco" }, ["", "Mãe", "Pai", "Tutor(a) legal", "Outro responsável legal"].map(v => h("option", { value: v }, v || "Selecione"))))),
      campo("Telefone do responsável", mascaraTel(h("input", { type: "tel", name: "resp_tel", inputmode: "tel" }))),
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "aceite_resp" }), h("span", {}, "Declaro ser o responsável legal e autorizo o tratamento dos dados pessoais e de saúde do menor para o atendimento na Clínica Corpus.")));
    const nasc = h("input", { type: "date", name: "nascimento", required: true, max: new Date().toISOString().slice(0, 10) });
    nasc.addEventListener("change", () => { const a = idadeDe(nasc.value); blocoResp.hidden = !(a >= 0 && a < 18); });
    const campos = [
      h("div", { class: "passos", "aria-hidden": "true" }, passo),
      h("fieldset", {}, h("legend", {}, "Seus dados"),
        campo("Nome completo", h("input", { name: "nome", autocomplete: "name", required: true, maxlength: 100 })),
        h("div", { class: "g2" }, campo("Data de nascimento", nasc), campo("Celular (WhatsApp)", mascaraTel(h("input", { type: "tel", name: "telefone", autocomplete: "tel-national", inputmode: "tel", required: true, placeholder: "(31) 99999-9999" })))),
        campo("CPF (opcional)", mascaraCpf(h("input", { name: "cpf", inputmode: "numeric", placeholder: "000.000.000-00" })), "Pedimos só se for preciso para recibos ou plano de saúde.")),
      blocoResp,
      h("fieldset", { class: "secao-form" }, h("legend", {}, "Acesso"),
        campo("E-mail (será o seu login)", h("input", { type: "email", name: "email", autocomplete: "email", inputmode: "email", required: true, maxlength: 200 })),
        campo("Crie uma senha", senhaInput("senha", "new-password", true), "Mínimo de 8 caracteres, com letras e números."),
        campo("Repita a senha", h("input", { type: "password", name: "senha2", autocomplete: "new-password", required: true }))),
      h("input", { class: "armadilha", name: "site", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" }),
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "aceite" }), h("span", {}, "Li e aceito a ", h("a", { href: "/clinica/portal/privacidade/", target: "_blank" }, "Política de Privacidade"), " e os ", h("a", { href: "/clinica/portal/termos/", target: "_blank" }, "Termos de Uso"), ", e autorizo o tratamento dos meus dados pessoais e de saúde para o meu atendimento (LGPD)."))
    ];
    const { f } = form(campos, "Criar minha conta", async (d, fm) => {
      if (d.nome.trim().split(/\s+/).length < 2) throw new Error("Informe o nome completo.");
      if (!d.nascimento) throw new Error("Informe a data de nascimento.");
      if (soDigitos(d.telefone).length < 10) throw new Error("Informe o celular com DDD.");
      if (d.cpf && !cpfValido(d.cpf)) throw new Error("CPF inválido.");
      if (!/^\S+@\S+\.\S+$/.test(d.email)) throw new Error("Informe um e-mail válido.");
      if (d.senha.length < 8 || !/\d/.test(d.senha) || !/[a-z]/i.test(d.senha)) throw new Error("A senha precisa ter pelo menos 8 caracteres, com letras e números.");
      if (d.senha !== d.senha2) throw new Error("As senhas não são iguais.");
      if (!fm.elements.aceite.checked) throw new Error("Para criar a conta, aceite a Política de Privacidade e os Termos de Uso.");
      const menor = !blocoResp.hidden;
      if (menor && (!d.resp_nome || !cpfValido(d.resp_cpf) || !d.resp_parentesco || soDigitos(d.resp_tel).length < 10)) throw new Error("Preencha os dados do responsável legal (com CPF válido).");
      if (menor && !fm.elements.aceite_resp.checked) throw new Error("O responsável legal precisa autorizar o cadastro.");
      const r = await api("/auth/cadastro", { metodo: "POST", dados: { nome: d.nome, nascimento: d.nascimento, telefone: soDigitos(d.telefone), cpf: soDigitos(d.cpf), email: d.email, senha: d.senha, aceite: true, site: d.site,
        aceiteResponsavel: menor, responsavel: menor ? { nome: d.resp_nome, cpf: soDigitos(d.resp_cpf), parentesco: d.resp_parentesco, telefone: soDigitos(d.resp_tel) } : undefined } });
      if (r.status === "pending_verification") sucesso("Confirme o seu e-mail", `Enviamos um link de confirmação para ${d.email}. Abra o e-mail e toque em "Confirmar e-mail" para ativar a sua conta.`, "Ir para o login", "/clinica/paciente/login/");
      else if (r.status === "active") { sucesso("Conta criada!", "Bem-vindo(a) à Área do Paciente da Clínica Corpus. Estamos abrindo a sua área…", "Entrar na minha área", "/clinica/paciente/dashboard/"); setTimeout(() => location.replace("/clinica/paciente/dashboard/"), 1500); }
      else sucesso("Cadastro recebido!", "A equipe da Clínica Corpus vai conferir os seus dados e liberar o acesso. Depois, é só entrar com o seu e-mail e senha.", "Ir para o login", "/clinica/paciente/login/");
    });
    f.addEventListener("input", () => { passo[1].className = f.elements.email.value ? "on" : ""; passo[2].className = f.elements.aceite.checked ? "on" : ""; });
    moldura([h("h2", {}, "Criar minha conta"), h("p", { class: "sub" }, "Só o essencial agora. Informações de saúde você completa depois, com calma, na sua área."), f,
      h("p", { class: "ac-links" }, h("span", {}, "Já tem conta? ", h("a", { href: "/clinica/paciente/login/" }, "Entrar")))]);
  },

  async esqueci() {
    const { f } = form([campo("E-mail da conta", h("input", { type: "email", name: "email", autocomplete: "username", required: true }))], "Enviar link de redefinição", async d => {
      if (!/^\S+@\S+\.\S+$/.test(d.email)) throw new Error("Informe um e-mail válido.");
      const r = await api("/auth/esqueci", { metodo: "POST", dados: { portal, email: d.email } });
      if (r.email) sucesso("Verifique o seu e-mail", "Se este e-mail tiver uma conta, você vai receber um link para criar uma nova senha. O link vale por 1 hora.", "Voltar ao login", `/clinica/${portal}/login/`);
      else sucesso("Pedido registrado", portal === "paciente"
        ? "Se este e-mail tiver uma conta, a recepção da clínica vai enviar um link seguro de redefinição para o seu WhatsApp. Se preferir, fale com a clínica: (31) 97169-4311."
        : "Se este e-mail tiver uma conta, a administração foi avisada e vai enviar um link seguro de redefinição para você.", "Voltar ao login", `/clinica/${portal}/login/`);
    });
    moldura([h("h2", {}, "Esqueci minha senha"), h("p", { class: "sub" }, "Informe o e-mail da sua conta para receber um link seguro de redefinição."), f,
      h("p", { class: "ac-links" }, h("a", { href: `/clinica/${portal}/login/` }, "← Voltar ao login"))]);
  },

  async definir() { // redefinir ou primeiro acesso por convite
    if (!token) return moldura([h("h2", {}, "Link incompleto"), h("p", { class: "sub" }, "Abra o link exatamente como recebeu. Se o problema continuar, peça um novo."), h("a", { class: "bt bt-lin bt-bloco", href: `/clinica/${portal}/login/` }, "Ir para o login")]);
    let info;
    try { info = await api("/auth/token", { metodo: "POST", dados: { token } }); }
    catch (e) { return moldura([h("h2", {}, "Link expirado"), h("p", { class: "sub" }, e.message), h("a", { class: "bt bt-lin bt-bloco", href: `/clinica/${portal}/esqueci/` }, "Pedir um novo link")]); }
    if (info.papel !== PAPEL) return location.replace(`/clinica/${{ patient: "paciente", professional: "profissional", admin: "admin" }[info.papel]}/${tela}/#t=${token}`);
    const convite = info.finalidade === "invite";
    const campos = [];
    if (info.foto) campos.push(h("div", { class: "perfil-convite" }, h("img", { src: foto(info.foto), alt: "" }), h("b", {}, info.nome), h("span", { class: "sub" }, info.especialidade)));
    if (info.precisaEmail) campos.push(campo("Seu e-mail (será o seu login)", h("input", { type: "email", name: "email", autocomplete: "email", required: true })));
    else campos.push(campo("Login", h("input", { value: info.email, disabled: true, autocomplete: "username" })));
    campos.push(campo(convite ? "Crie a sua senha pessoal" : "Nova senha", senhaInput("senha", "new-password", true), `Mínimo de ${MIN} caracteres, com letras e números. Não use a mesma senha de outros sites.`),
      campo("Repita a senha", h("input", { type: "password", name: "senha2", autocomplete: "new-password", required: true })));
    if (convite && portal === "paciente") campos.push(h("label", { class: "check" }, h("input", { type: "checkbox", name: "aceite" }), h("span", {}, "Li e aceito a ", h("a", { href: "/clinica/portal/privacidade/", target: "_blank" }, "Política de Privacidade"), " e os ", h("a", { href: "/clinica/portal/termos/", target: "_blank" }, "Termos de Uso"), ".")));
    const { f } = form(campos, convite ? "Criar senha e ativar acesso" : "Salvar nova senha", async (d, fm) => {
      if (d.senha.length < MIN || !/\d/.test(d.senha) || !/[a-z]/i.test(d.senha)) throw new Error(`A senha precisa ter pelo menos ${MIN} caracteres, com letras e números.`);
      if (d.senha !== d.senha2) throw new Error("As senhas não são iguais.");
      if (convite && portal === "paciente" && !fm.elements.aceite.checked) throw new Error("Aceite a Política de Privacidade e os Termos de Uso.");
      await api("/auth/definir-senha", { metodo: "POST", dados: { token, senha: d.senha, email: d.email, aceite: true } });
      sucesso(convite ? "Acesso ativado!" : "Senha alterada!", convite ? "Sua senha pessoal foi criada. Agora é só entrar com o seu e-mail e a nova senha." : "Por segurança, encerramos as sessões abertas. Entre com a nova senha.", "Entrar", `/clinica/${portal}/login/`);
    });
    moldura([h("h2", {}, convite ? `Olá${info.nome ? ", " + info.nome.split(" ")[0] : ""}!` : "Criar nova senha"),
      h("p", { class: "sub" }, convite ? "Este é o seu primeiro acesso ao Corpus Connect. Crie a sua senha pessoal: ninguém da clínica vai saber qual é." : "Escolha uma senha nova para a sua conta."), f]);
  },

  async verificar() {
    if (!token) return moldura([h("h2", {}, "Link incompleto"), h("p", { class: "sub" }, "Abra o link exatamente como recebeu no e-mail.")]);
    try {
      const r = await api("/auth/verificar", { metodo: "POST", dados: { token } });
      if (r.status === "active") sucesso("E-mail confirmado!", "Sua conta está ativa. Entre com o seu e-mail e senha.", "Entrar", "/clinica/paciente/login/");
      else sucesso("E-mail confirmado!", "Agora a equipe da clínica vai liberar o seu acesso. Você recebe a confirmação pelo WhatsApp.", "Voltar ao site", "/clinica/");
    } catch (e) { moldura([h("h2", {}, "Link expirado"), h("p", { class: "sub" }, e.message), h("a", { class: "bt bt-lin bt-bloco", href: "/clinica/paciente/login/" }, "Ir para o login")]); }
  },

  async inicial() { // primeira conta de administrador
    const cfg = await api("/config").catch(() => ({}));
    if (cfg.adminConfigurado) return moldura([h("h2", {}, "Administração já configurada"), h("p", { class: "sub" }, "A conta administrativa inicial já foi criada. Novos administradores são convidados pelo painel."), h("a", { class: "bt bt-pri bt-bloco", href: "/clinica/admin/login/" }, "Ir para o login")]);
    const { f } = form([
      campo("Código de uso único", h("input", { name: "codigo", autocomplete: "one-time-code", autocapitalize: "characters", required: true, placeholder: "CC-XXXX-XXXX-XXXX-XXXX" }), "Entregue em particular pelo responsável técnico. Funciona uma única vez."),
      campo("Seu nome", h("input", { name: "nome", autocomplete: "name", required: true })),
      campo("E-mail de acesso", h("input", { type: "email", name: "email", autocomplete: "username", required: true })),
      campo("Senha do administrador", senhaInput("senha", "new-password", true), "Mínimo de 12 caracteres, com letras e números."),
      campo("Repita a senha", h("input", { type: "password", name: "senha2", autocomplete: "new-password", required: true }))
    ], "Criar conta administrativa", async d => {
      if (d.senha !== d.senha2) throw new Error("As senhas não são iguais.");
      await api("/auth/admin-inicial", { metodo: "POST", dados: { codigo: d.codigo.trim().toUpperCase(), nome: d.nome, email: d.email, senha: d.senha } });
      sucesso("Administração configurada!", "A conta administrativa foi criada e o código foi desativado. Entre para convidar os profissionais.", "Entrar no painel", "/clinica/admin/login/");
    });
    moldura([h("h2", {}, "Configurar administração"), h("p", { class: "sub" }, "Crie a primeira conta administrativa do Corpus Connect."), f]);
  }
};
function idadeDe(n) { if (!n) return -1; const d = new Date(n + "T12:00:00"), x = new Date(); let a = x.getFullYear() - d.getFullYear(); if (x < new Date(x.getFullYear(), d.getMonth(), d.getDate())) a--; return a; }

const mapa = { "": "raiz", login: "login", cadastro: "cadastro", esqueci: "esqueci", redefinir: "definir", "primeiro-acesso": "definir", verificar: "verificar", inicial: "inicial" };
(TELAS[mapa[tela ?? ""]] || TELAS.login)().catch(e => app.replaceChildren(h("p", { class: "msg msg-erro" }, e.message)));
