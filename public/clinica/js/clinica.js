// ============================================================================
// Clínica Corpus · configuração central do site
// Este arquivo é usado pela página E pelo servidor (agendamento).
// Para trocar um WhatsApp, horário ou duração, edite só aqui.
// ============================================================================

export const CLINICA = {
  nome: "Clínica Corpus",
  slogan: "Nutrição Avançada",
  whatsapp: "5531971694311",            // (31) 97169-4311 · formato 55 + DDD + número
  whatsappExibicao: "(31) 97169-4311",
  instagram: "https://www.instagram.com/clinicacorpus7l",
  instagramUser: "@clinicacorpus7l",
  endereco: "Rua Doutor Chassim, 395 · Centro",
  cidade: "Sete Lagoas · MG",
  mapa: "https://www.google.com/maps/search/?api=1&query=Rua+Doutor+Chassim+395+Centro+Sete+Lagoas+MG",
  // Nota pública no Google. Deixe null até confirmar o número real no perfil da clínica.
  // Ex.: { nota: "4,9", total: 120 } mostra "★ 4,9 no Google" no selo do topo.
  avaliacaoGoogle: null,
  // Depoimentos reais, só com autorização por escrito do paciente (regras do CFN/CRN).
  // Enquanto a lista estiver vazia, a faixa mostra apenas fatos da clínica.
  // Ex.: { texto: "…", nome: "Ana", contexto: "Paciente de emagrecimento" }
  depoimentos: [],
  // Link "Avaliar no Google" (cole aqui o link de avaliação do perfil da clínica).
  // Para puxar as avaliações do Google para o site, cadastre no Cloudflare os secrets
  // GOOGLE_PLACES_KEY (chave da Places API) e GOOGLE_PLACE_ID (ID do local da clínica).
  googleAvaliar: "",
  // Formas de pagamento confirmadas pela clínica. Vazio = "Consulte pelo WhatsApp".
  // Ex.: ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito"]
  pagamento: ["Dinheiro", "Pix", "Cartão de crédito", "Cartão de débito"],
  tz: "America/Sao_Paulo",
  utcOffset: "-03:00"
};

// Serviços que podem ser agendados pelo site. "min" = duração na agenda.
export const SERVICOS = {
  consulta:     { nome: "Consulta nutricional",             min: 60, resumo: "Avaliação completa, plano alimentar individual e metas." },
  retorno:      { nome: "Retorno nutricional",              min: 40, resumo: "Acompanhamento, ajustes no plano e reavaliação." },
  bioimpedancia:{ nome: "Exame de bioimpedância",           min: 30, resumo: "Composição corporal: gordura, massa magra e água." },
  calorimetria: { nome: "Calorimetria indireta",            min: 30, resumo: "Mede quanto o seu corpo gasta de energia em repouso." },
  rastreio:     { nome: "Rastreio metabólico",              min: 30, resumo: "Mapa do seu metabolismo e dos fatores de risco." },
  psicanalise:  { nome: "Sessão de psicanálise",            min: 50, resumo: "Escuta clínica individual, em ambiente reservado." }
};

// Horário padrão de atendimento (0 = domingo … 6 = sábado). A CONFIRMAR com a clínica.
const SEMANA_PADRAO = {
  1: [["08:00", "12:00"], ["13:30", "18:30"]],
  2: [["08:00", "12:00"], ["13:30", "18:30"]],
  3: [["08:00", "12:00"], ["13:30", "18:30"]],
  4: [["08:00", "12:00"], ["13:30", "18:30"]],
  5: [["08:00", "12:00"], ["13:30", "17:30"]]
};

// Profissionais. "whatsapp" vazio = usa o WhatsApp da clínica até ser informado.
// "registro" só aparece quando preenchido (não inventar números de conselho).
// "agendaEnv" = nome da variável do Cloudflare com o ID da Google Agenda de cada um.
export const PROFISSIONAIS = [
  {
    id: "breno",
    nome: "Breno Freitas",
    titulo: "Nutricionista",
    registro: "CRN-9 27422",
    foto: "img/breno",
    instagram: "brenofreitasnutri",                 // perfil no Instagram (sem @)
    whatsapp: "",
    agendaEnv: "AGENDA_BRENO",
    areas: ["Nutrição clínica", "Nutrição esportiva", "Cirurgia bariátrica", "Emagrecimento"],
    chamada: "Composição corporal, desempenho e emagrecimento com estratégia.",
    sobre: "Atende adultos que querem emagrecer com saúde, ganhar massa muscular ou melhorar o desempenho no esporte, e acompanha pacientes antes e depois da cirurgia bariátrica. O plano parte da avaliação da composição corporal e do gasto energético, para que cada ajuste tenha um motivo e uma medida.",
    faz: [
      "Planejamento alimentar para emagrecimento e para ganho de massa muscular",
      "Nutrição para treino, competição e recuperação",
      "Preparo e acompanhamento nutricional da cirurgia bariátrica",
      "Controle de diabetes, colesterol, pressão alta e gordura no fígado"
    ],
    servicos: ["consulta", "retorno", "bioimpedancia", "calorimetria", "rastreio"],
    semana: SEMANA_PADRAO
  },
  {
    id: "valeria",
    nome: "Valéria Dornelas",
    titulo: "Nutricionista",
    registro: "",
    foto: "img/valeria",
    instagram: "valeria.nutricionista",                 // perfil no Instagram (sem @)
    whatsapp: "",
    agendaEnv: "AGENDA_VALERIA",
    areas: ["Materno-infantil", "Gestação", "Amamentação", "Infância"],
    chamada: "Nutrição da tentante, da gestante, da mãe e da criança.",
    sobre: "Cuida da alimentação em uma das fases mais importantes da vida: do planejamento da gravidez à gestação, ao pós-parto e à amamentação, e depois da introdução alimentar do bebê até a infância. Orienta a família inteira, com um plano possível para a rotina da casa.",
    faz: [
      "Nutrição pré-concepção (tentantes) e na gestação",
      "Ganho de peso adequado, enjoos, diabetes e pressão na gravidez",
      "Pós-parto e amamentação",
      "Introdução alimentar, seletividade e alimentação infantil"
    ],
    servicos: ["consulta", "retorno", "bioimpedancia"],
    semana: SEMANA_PADRAO
  },
  {
    id: "roberta",
    nome: "Roberta Fagundes",
    titulo: "Nutricionista",
    registro: "",
    foto: "img/roberta",
    instagram: "portaldaonco.humanizada",                 // perfil no Instagram (sem @)
    whatsapp: "",
    agendaEnv: "AGENDA_ROBERTA",
    areas: ["Nutrição clínica", "Oncológica", "Renal", "Geriátrica", "Emagrecimento"],
    chamada: "Cuidado nutricional em tratamentos de saúde e no envelhecimento.",
    sobre: "Acompanha pacientes em tratamento de câncer e com doença renal, quando a alimentação precisa ser ajustada com precisão ao tratamento e aos exames. Atende também idosos, com foco em força, músculo e autonomia, e adultos que buscam emagrecer com segurança.",
    faz: [
      "Nutrição durante quimioterapia, radioterapia e recuperação",
      "Dieta para doença renal crônica, com e sem diálise",
      "Envelhecimento ativo: prevenção da perda muscular e da desnutrição",
      "Emagrecimento e controle de doenças crônicas"
    ],
    servicos: ["consulta", "retorno", "bioimpedancia", "calorimetria", "rastreio"],
    semana: SEMANA_PADRAO
  },
  {
    id: "viviane",
    nome: "Viviane Freitas",
    titulo: "Psicanalista clínica",
    registro: "",
    foto: "img/viviane",
    instagram: "vivi_freitas_psicanalista",                 // perfil no Instagram (sem @)
    whatsapp: "",
    agendaEnv: "AGENDA_VIVIANE",
    areas: ["Psicanálise clínica", "Relação com a comida", "Ansiedade", "Autoestima"],
    chamada: "Escuta para o que a balança não mede.",
    sobre: "Oferece escuta psicanalítica para quem sente que a dificuldade não está só no prato: ansiedade, compulsão, culpa ao comer, imagem corporal e autoestima. Trabalha junto com a equipe de nutrição quando o paciente deseja, para que corpo e mente sejam cuidados no mesmo lugar.",
    faz: [
      "Sessões individuais de psicanálise",
      "Relação com a comida, compulsão e comer emocional",
      "Ansiedade, angústia e momentos de mudança",
      "Imagem corporal e autoestima, inclusive no processo bariátrico"
    ],
    servicos: ["psicanalise"],
    semana: SEMANA_PADRAO
  }
];

export const REGRAS_AGENDA = {
  antecedenciaMinHoras: 4,   // não aceitar marcações com menos de X horas
  diasAFrente: 60,           // até quantos dias à frente
  passoMin: 30               // de quanto em quanto tempo começam os horários
};

export const zapNumero = p => (p && p.whatsapp) || CLINICA.whatsapp;
