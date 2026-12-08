// CORPUS INTELLIGENCE · Instrumentos de acompanhamento por profissional
// Usado pela tela do profissional (formulários, resumos) e pelo servidor (validação).
// tipo: numero | texto | area | data | opcao (uma escolha) | multi (várias) | escala (0 a 10)
// dono: slug do profissional que usa o instrumento no dia a dia (aparece primeiro para ele).
// disciplina: só profissionais da mesma disciplina podem usar. Os instrumentos de psicanálise
// são confidenciais: só quem registrou lê (o servidor garante).
// Os cálculos são apoio ao raciocínio do profissional e não substituem a avaliação clínica.

const op = (...xs) => xs.map(x => Array.isArray(x) ? x : [x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), x]);
const n = (id, rotulo, un, min, max, extra = {}) => ({ id, rotulo, tipo: "numero", un, min, max, ...extra });
const t = (id, rotulo, extra = {}) => ({ id, rotulo, tipo: "texto", ...extra });
const a = (id, rotulo, extra = {}) => ({ id, rotulo, tipo: "area", ...extra });
const o = (id, rotulo, opcoes, extra = {}) => ({ id, rotulo, tipo: "opcao", opcoes, ...extra });
const m = (id, rotulo, opcoes, extra = {}) => ({ id, rotulo, tipo: "multi", opcoes, ...extra });
const e = (id, rotulo, extra = {}) => ({ id, rotulo, tipo: "escala", min: 0, max: 10, ...extra });
const d = (id, rotulo, extra = {}) => ({ id, rotulo, tipo: "data", ...extra });
const sec = (titulo, campos, extra = {}) => ({ titulo, campos, ...extra });

export const INSTRUMENTOS = {
  // ------------------------------------------------------------------ Breno Freitas
  bio_calorimetria: {
    nome: "Bioimpedância e calorimetria", curto: "Composição e gasto real", dono: "breno", disciplina: "nutricao", icone: "balanca",
    desc: "Composição corporal pela bioimpedância e gasto energético de repouso medido na calorimetria indireta, comparado ao estimado por fórmula.",
    secoes: [
      sec("Bioimpedância", [
        n("peso", "Peso", "kg", 20, 400), n("gordura_pct", "Gordura corporal", "%", 1, 80), n("gordura_kg", "Massa de gordura", "kg", 1, 250),
        n("musculo_kg", "Massa muscular esquelética", "kg", 1, 150), n("massa_magra_kg", "Massa livre de gordura", "kg", 1, 200),
        n("agua_pct", "Água corporal total", "%", 20, 80), n("agua_l", "Água corporal total", "L", 5, 100), n("visceral", "Gordura visceral (nível do aparelho)", "", 1, 60),
        n("angulo_fase", "Ângulo de fase", "°", 1, 20)]),
      sec("Calorimetria indireta", [
        n("tmb_medida", "Gasto de repouso medido", "kcal/dia", 500, 6000), n("tmb_estimada", "Gasto de repouso estimado", "kcal/dia", 500, 6000),
        o("formula", "Fórmula usada na estimativa", op("Mifflin-St Jeor", "Harris-Benedict", "Cunningham", "FAO/OMS", "Outra")),
        n("qr", "Quociente respiratório (QR)", "", 0.6, 1.3, { passo: 0.01 }),
        o("substrato", "Uso de substrato predominante", op("Predomínio de gordura", "Misto", "Predomínio de carboidrato"), { dica: "Se ficar em branco, a tela sugere pela faixa do QR." })]),
      sec("Condições do exame e leitura", [
        m("preparo", "Preparo seguido", op("Jejum adequado", "Sem treino intenso antes", "Sem cafeína", "Bexiga vazia", "Sem objetos metálicos")),
        a("leitura", "Leitura do profissional")])
    ]
  },
  bariatrica: {
    nome: "Acompanhamento bariátrico", curto: "Fases e suplementação", dono: "breno", disciplina: "nutricao", icone: "clipboard",
    desc: "Fase da dieta pós-cirurgia, evolução do peso e checklist de suplementação e retorno.",
    secoes: [
      sec("Cirurgia e fase", [
        o("fase", "Fase atual", op("Pré-operatório", "Dieta líquida", "Dieta pastosa", "Dieta branda", "Dieta sólida", "Manutenção")),
        d("cirurgia", "Data da cirurgia"), o("tecnica", "Técnica", op("Sleeve (gastrectomia vertical)", "Bypass gástrico", "Outra")),
        n("peso_pre", "Peso antes da cirurgia", "kg", 40, 400), n("peso_atual", "Peso atual", "kg", 30, 400), n("altura", "Altura", "cm", 120, 230)]),
      sec("Tolerância", [
        m("sintomas", "Sintomas desde o último retorno", op("Náuseas", "Vômitos", "Dumping", "Intolerância a carnes", "Intolerância a lácteos", "Constipação", "Queda de cabelo", "Pouca ingestão de líquidos")),
        n("proteina_dia", "Proteína ingerida por dia", "g", 0, 300), n("liquidos_ml", "Líquidos por dia", "mL", 0, 6000)]),
      sec("Checklist", [
        m("suplementos", "Suplementação em uso", op("Polivitamínico", "Vitamina B12", "Ferro", "Cálcio (citrato)", "Vitamina D", "Proteína em pó", "Zinco", "Outro")),
        m("retorno", "Retorno e cuidados", op("Exames de controle pedidos", "Exames de controle avaliados", "Meta de proteína atingida", "Hidratação adequada", "Retorno com a equipe cirúrgica em dia", "Acompanhamento psicológico em dia")),
        d("proximo", "Próximo retorno"), a("conduta", "Conduta da fase")])
    ]
  },
  metas_esporte: {
    nome: "Metas esportivas e clínicas", curto: "Energia, proteína, treino e marcadores", dono: "breno", disciplina: "nutricao", icone: "grafico",
    desc: "Metas de energia e proteína, rotina de treino e marcadores laboratoriais acompanhados ao longo do tempo.",
    secoes: [
      sec("Objetivo e metas", [
        o("objetivo", "Objetivo principal", op("Hipertrofia", "Emagrecimento", "Desempenho esportivo", "Saúde metabólica", "Manutenção", "Outro")),
        n("peso", "Peso de referência", "kg", 20, 400), n("kcal", "Meta de energia", "kcal/dia", 600, 8000), n("proteina_gkg", "Proteína", "g/kg/dia", 0.3, 4, { passo: 0.1 }),
        n("carbo_g", "Carboidrato", "g/dia", 0, 1200), n("gordura_g", "Gordura", "g/dia", 0, 400)]),
      sec("Rotina de treino", [
        t("modalidade", "Modalidade(s)"), n("treinos_semana", "Treinos por semana", "", 0, 21), t("horario", "Horário dos treinos"), a("rotina", "Rotina e observações do treino")]),
      sec("Marcadores", [
        n("glicemia", "Glicemia de jejum", "mg/dL", 30, 600), n("insulina", "Insulina de jejum", "µUI/mL", 0.5, 300), n("hba1c", "Hemoglobina glicada", "%", 3, 20, { passo: 0.1 }),
        n("col_total", "Colesterol total", "mg/dL", 50, 600), n("ldl", "LDL", "mg/dL", 10, 500), n("hdl", "HDL", "mg/dL", 5, 200), n("tg", "Triglicerídeos", "mg/dL", 10, 3000),
        n("tgo", "TGO (AST)", "U/L", 1, 2000), n("tgp", "TGP (ALT)", "U/L", 1, 2000), n("ggt", "Gama-GT", "U/L", 1, 3000),
        n("pas", "Pressão sistólica", "mmHg", 60, 260), n("pad", "Pressão diastólica", "mmHg", 30, 160), d("data_exames", "Data dos exames")])
    ]
  },
  // ------------------------------------------------------------------ Valéria Dornelas
  gestacao: {
    nome: "Gestação e pós-parto", curto: "Fase, peso, sintomas e suplementação", dono: "valeria", disciplina: "nutricao", icone: "coracao",
    desc: "Acompanhamento de tentantes, gestantes, puérperas e lactantes.",
    secoes: [
      sec("Fase", [
        o("fase", "Fase", op("Tentante", "1º trimestre", "2º trimestre", "3º trimestre", "Puerpério", "Lactação")),
        n("semanas", "Idade gestacional", "semanas", 0, 42), d("dpp", "Data provável do parto"),
        o("amamentacao", "Amamentação", op("Exclusiva", "Mista", "Não amamenta", "Não se aplica"))]),
      sec("Peso", [
        n("peso_pre", "Peso pré-gestacional", "kg", 30, 250), n("peso_atual", "Peso atual", "kg", 30, 250), n("altura", "Altura", "cm", 120, 220)]),
      sec("Sintomas", [
        m("sintomas", "Sintomas presentes", op("Enjoo", "Vômitos", "Refluxo ou azia", "Constipação", "Inchaço", "Câimbras", "Aversões alimentares", "Desejos intensos", "Cansaço")),
        e("intensidade", "Intensidade geral dos sintomas", { dica: "0 = nenhum incômodo, 10 = muito intenso" })]),
      sec("Suplementação e conduta", [
        m("suplementos", "Suplementação em uso", op("Ácido fólico", "Ferro", "Vitamina D", "Ômega 3", "Cálcio", "Iodo", "Polivitamínico gestacional", "Outro")),
        a("conduta", "Conduta e orientações"), d("proximo", "Próximo retorno")])
    ]
  },
  infancia: {
    nome: "Introdução alimentar e infância", curto: "Aceitação, texturas e rotina", dono: "valeria", disciplina: "nutricao", icone: "user",
    desc: "Introdução alimentar e alimentação infantil, com orientação rápida para os pais.",
    secoes: [
      sec("Criança", [
        n("idade_meses", "Idade", "meses", 0, 216), n("peso", "Peso", "kg", 1, 150, { passo: 0.01 }), n("comprimento", "Comprimento ou altura", "cm", 30, 200),
        o("fase", "Fase", op("Aleitamento exclusivo", "Início da introdução (6 a 8 meses)", "9 a 12 meses", "1 a 2 anos", "Pré-escolar", "Escolar")),
        o("aleitamento", "Aleitamento", op("Materno exclusivo", "Materno e fórmula", "Fórmula", "Já desmamou"))]),
      sec("Alimentação", [
        e("aceitacao", "Aceitação dos alimentos", { dica: "0 = recusa quase tudo, 10 = aceita muito bem" }),
        m("texturas", "Texturas que já aceita", op("Amassado", "Pedaços macios", "Pedaços com casca ou fibras", "Comida da família")),
        o("seletividade", "Seletividade", op("Nenhuma", "Leve", "Moderada", "Importante")),
        t("recusas", "Alimentos ou grupos recusados"),
        m("sinais", "Pontos de atenção", op("Engasgos frequentes", "Recusa de grupos inteiros", "Telas nas refeições", "Refeições muito longas", "Beliscos o dia todo", "Ultraprocessados frequentes"))]),
      sec("Família", [
        a("rotina", "Rotina da família e refeições"), a("orientacao_pais", "Orientação rápida para os pais", { dica: "Texto curto, pode ser enviado aos responsáveis." }), d("proximo", "Próximo retorno")])
    ]
  },
  // ------------------------------------------------------------------ Roberta Fagundes
  onco: {
    nome: "Oncologia e clínica", curto: "Sintomas, peso e fase do tratamento", dono: "roberta", disciplina: "nutricao", icone: "estetoscopio",
    desc: "Controle de sintomas que afetam a alimentação, perda de peso e suporte nutricional durante o tratamento.",
    secoes: [
      sec("Tratamento", [
        o("fase", "Fase do tratamento", op("Diagnóstico", "Pré-operatório", "Pós-operatório", "Quimioterapia", "Radioterapia", "Quimio e radioterapia", "Imunoterapia ou hormonioterapia", "Seguimento", "Cuidados paliativos")),
        t("ciclo", "Ciclo ou sessão atual"), o("via", "Via de alimentação", op("Oral", "Oral com suplemento", "Enteral", "Parenteral", "Mista"))]),
      sec("Sintomas (0 = nenhum, 10 = muito intenso)", [
        e("falta_apetite", "Falta de apetite"), e("paladar", "Alteração de paladar"), e("nauseas", "Náuseas"), e("vomitos", "Vômitos"),
        e("mucosite", "Feridas na boca (mucosite)"), e("diarreia", "Diarreia"), e("constipacao", "Constipação"), e("saciedade", "Saciedade precoce"), e("disfagia", "Dificuldade para engolir")]),
      sec("Peso", [
        n("peso_habitual", "Peso habitual", "kg", 20, 300), n("peso_atual", "Peso atual", "kg", 20, 300), n("meses_perda", "Em quantos meses", "meses", 0, 60)]),
      sec("Suporte nutricional", [
        t("suplemento", "Suplemento ou fórmula em uso"), a("suporte", "Observações de suporte nutricional"), d("proximo", "Próximo retorno")])
    ]
  },
  renal: {
    nome: "Doença renal", curto: "Marcadores, nutrientes e líquidos", dono: "roberta", disciplina: "nutricao", icone: "grafico",
    desc: "Marcadores laboratoriais e metas de nutrientes e líquidos, com ou sem diálise.",
    secoes: [
      sec("Tratamento", [
        o("modalidade", "Modalidade", op("Tratamento conservador (sem diálise)", "Hemodiálise", "Diálise peritoneal", "Transplante")),
        o("estagio", "Estágio da doença renal crônica", op(["1", "1"], ["2", "2"], ["3a", "3a"], ["3b", "3b"], ["4", "4"], ["5", "5"])),
        n("peso_seco", "Peso seco", "kg", 20, 250), n("ganho_interdialitico", "Ganho de peso entre diálises", "kg", 0, 10, { passo: 0.1 })]),
      sec("Marcadores", [
        n("potassio", "Potássio", "mEq/L", 1, 10, { passo: 0.1 }), n("fosforo", "Fósforo", "mg/dL", 0.5, 20, { passo: 0.1 }), n("sodio", "Sódio", "mEq/L", 100, 180),
        n("calcio", "Cálcio", "mg/dL", 4, 16, { passo: 0.1 }), n("ureia", "Ureia", "mg/dL", 5, 400), n("creatinina", "Creatinina", "mg/dL", 0.2, 25, { passo: 0.01 }),
        n("tfg", "Taxa de filtração glomerular", "mL/min/1,73m²", 1, 150), n("albumina", "Albumina", "g/dL", 1, 6, { passo: 0.1 }), n("hemoglobina", "Hemoglobina", "g/dL", 3, 20, { passo: 0.1 }),
        d("data_exames", "Data dos exames")]),
      sec("Metas e cuidados", [
        n("meta_proteina", "Proteína", "g/kg/dia", 0.3, 2.5, { passo: 0.1 }), n("meta_liquidos", "Líquidos", "mL/dia", 0, 5000), n("meta_sodio", "Sódio", "mg/dia", 0, 6000),
        n("meta_potassio", "Potássio", "mg/dia", 0, 6000), n("meta_fosforo", "Fósforo", "mg/dia", 0, 3000), a("cuidados", "Cuidados e orientações")])
    ]
  },
  geriatria: {
    nome: "Geriatria (60+)", curto: "Força, músculo, mastigação e medicamentos", dono: "roberta", disciplina: "nutricao", icone: "user",
    desc: "Prevenção de sarcopenia e desnutrição, consistência da dieta, apetite e atenção aos medicamentos.",
    secoes: [
      sec("Força e massa muscular", [
        n("peso", "Peso", "kg", 20, 250), n("preensao", "Força de preensão palmar", "kg", 1, 80), n("panturrilha", "Circunferência da panturrilha", "cm", 15, 60),
        n("marcha", "Velocidade de marcha", "m/s", 0.1, 2.5, { passo: 0.01 }), n("sarcf", "SARC-F (pontos)", "", 0, 10), n("mna", "Triagem MNA (pontos)", "", 0, 14),
        o("perda_peso", "Perda de peso sem querer nos últimos meses", op("Não", "Sim, até 3 kg", "Sim, mais de 3 kg", "Não sabe"))]),
      sec("Alimentação", [
        o("consistencia", "Consistência da dieta", op("Normal", "Branda", "Pastosa", "Líquida", "Líquidos espessados")),
        m("mastigacao", "Mastigação e deglutição", op("Usa prótese", "Prótese mal adaptada", "Dificuldade para mastigar", "Engasgos", "Boca seca")),
        o("apetite", "Apetite", op("Bom", "Regular", "Ruim")), n("liquidos_ml", "Líquidos por dia", "mL", 0, 5000)]),
      sec("Medicamentos", [
        a("medicamentos", "Medicamentos em uso"),
        m("atencao", "Pontos de atenção", op("Cinco ou mais medicamentos", "Interação com alimentos", "Diurético", "Medicamento que reduz o apetite", "Laxante frequente")),
        a("conduta", "Conduta"), d("proximo", "Próximo retorno")])
    ]
  },
  cronicas: {
    nome: "Emagrecimento e doenças crônicas", curto: "Evolução, exames e plano", dono: "roberta", disciplina: "nutricao", icone: "clipboard",
    desc: "Evolução clínica, exames e plano ajustado à rotina.",
    secoes: [
      sec("Condições", [
        m("condicoes", "Condições acompanhadas", op("Obesidade", "Diabetes tipo 2", "Pré-diabetes", "Hipertensão", "Dislipidemia", "Gordura no fígado", "Hipotireoidismo", "Síndrome dos ovários policísticos", "Outra")),
        n("peso", "Peso", "kg", 20, 400), n("cintura", "Cintura", "cm", 30, 250)]),
      sec("Exames", [
        n("glicemia", "Glicemia de jejum", "mg/dL", 30, 600), n("hba1c", "Hemoglobina glicada", "%", 3, 20, { passo: 0.1 }), n("ldl", "LDL", "mg/dL", 10, 500),
        n("tg", "Triglicerídeos", "mg/dL", 10, 3000), n("pas", "Pressão sistólica", "mmHg", 60, 260), n("pad", "Pressão diastólica", "mmHg", 30, 160), d("data_exames", "Data dos exames")]),
      sec("Evolução e plano", [
        a("evolucao", "Evolução clínica"), a("rotina", "Rotina (trabalho, horários, refeições fora de casa)"), a("plano", "Plano ajustado à rotina"), d("proximo", "Próxima revisão")])
    ]
  },
  // ------------------------------------------------------------------ Viviane Freitas (confidencial)
  psi_sessao: {
    nome: "Acompanhamento psicanalítico", curto: "Sessões, frequência e notas evolutivas", dono: "viviane", disciplina: "psicanalise", confidencial: true, icone: "cadeado",
    desc: "Registro confidencial de sessão. Só a analista que registrou tem acesso. Nada daqui aparece para a nutrição.",
    secoes: [
      sec("Sessão e frequência", [
        n("numero", "Número da sessão", "", 1, 5000),
        o("presenca", "Presença", op("Compareceu", "Faltou com aviso", "Faltou sem aviso", "Remarcou")),
        o("frequencia", "Frequência combinada", op("Semanal", "Duas vezes por semana", "Quinzenal", "Mensal", "Avulsa")),
        o("modalidade", "Modalidade", op("Presencial", "Online"))]),
      sec("Relação com a comida", [
        m("temas_comida", "Temas presentes", op("Compulsão", "Culpa depois de comer", "Restrição", "Comer emocional", "Comer escondido", "Medo de engordar")),
        a("comida", "Relação com a comida, compulsão e culpa")]),
      sec("Ansiedade, angústia e mudanças", [
        a("ansiedade", "Ansiedade, angústia e momentos de mudança")]),
      sec("Imagem corporal e autoestima", [
        o("bariatrico", "Contexto bariátrico", op("Não se aplica", "Avaliação pré-operatória", "Pós-operatório recente", "Pós-operatório tardio")),
        a("imagem", "Imagem corporal e autoestima")]),
      sec("Notas evolutivas privadas", [
        a("notas", "Notas evolutivas", { dica: "Privadas: não são compartilhadas com ninguém." })])
    ]
  }
};

export const ORDEM_PROF = { breno: ["bio_calorimetria", "bariatrica", "metas_esporte"], valeria: ["gestacao", "infancia"], roberta: ["onco", "renal", "geriatria", "cronicas"], viviane: ["psi_sessao"] };

// instrumentos que um profissional pode usar (todos os da sua disciplina, os dele primeiro)
export function instrumentosDe(prof) {
  const disc = prof.disciplina === "psicanalise" ? "psicanalise" : "nutricao";
  const meus = (ORDEM_PROF[prof.slug] || []).filter(k => INSTRUMENTOS[k]?.disciplina === disc);
  const outros = Object.keys(INSTRUMENTOS).filter(k => INSTRUMENTOS[k].disciplina === disc && !meus.includes(k));
  return { meus: meus.length ? meus : outros, outros: meus.length ? outros : [] };
}

// --------------------------------------------------------------- cálculos de apoio
const r1 = x => Math.round(x * 10) / 10;
export function calculos(tipo, v = {}) {
  const out = [];
  const add = (rotulo, valor, nota) => out.push({ rotulo, valor, nota });
  if (tipo === "bio_calorimetria") {
    if (v.tmb_medida && v.tmb_estimada) {
      const dif = v.tmb_medida - v.tmb_estimada, pct = r1(dif / v.tmb_estimada * 100);
      add("Medido x estimado", `${dif > 0 ? "+" : ""}${Math.round(dif)} kcal/dia (${pct > 0 ? "+" : ""}${pct}%)`, Math.abs(pct) >= 10 ? "Diferença acima de 10%: o planejamento pelo valor medido é mais fiel." : "Medido e estimado próximos.");
    }
    if (v.qr) add("Substrato sugerido pelo QR", v.qr < 0.8 ? "Predomínio de gordura" : v.qr <= 0.9 ? "Misto" : "Predomínio de carboidrato", "Faixas de referência usuais: abaixo de 0,80, de 0,80 a 0,90 e acima de 0,90.");
    if (v.peso && v.gordura_pct && !v.gordura_kg) add("Massa de gordura (calculada)", `${r1(v.peso * v.gordura_pct / 100)} kg`);
  }
  if (tipo === "bariatrica" && v.peso_pre && v.peso_atual) {
    add("Perda de peso total", `${r1(v.peso_pre - v.peso_atual)} kg (${r1((v.peso_pre - v.peso_atual) / v.peso_pre * 100)}%)`);
    if (v.altura) { const ideal = 25 * (v.altura / 100) ** 2, exc = v.peso_pre - ideal; if (exc > 0) add("Perda do excesso de peso", `${r1((v.peso_pre - v.peso_atual) / exc * 100)}%`, "Excesso calculado sobre IMC 25."); }
  }
  if (tipo === "metas_esporte") {
    if (v.proteina_gkg && v.peso) add("Proteína por dia", `${Math.round(v.proteina_gkg * v.peso)} g`);
    if (v.kcal && (v.carbo_g || v.gordura_g || v.proteina_gkg)) { const prot = v.proteina_gkg && v.peso ? v.proteina_gkg * v.peso * 4 : 0, soma = prot + (v.carbo_g || 0) * 4 + (v.gordura_g || 0) * 9; if (soma) add("Energia dos macronutrientes", `${Math.round(soma)} kcal de ${Math.round(v.kcal)} kcal da meta`); }
    if (v.glicemia && v.insulina) add("HOMA-IR (cálculo)", String(r1(v.glicemia * v.insulina / 405)), "Fórmula: glicemia (mg/dL) x insulina / 405.");
    if (v.col_total && v.hdl) add("Colesterol não HDL", `${Math.round(v.col_total - v.hdl)} mg/dL`);
  }
  if (tipo === "gestacao" && v.peso_pre && v.altura) {
    const imc = v.peso_pre / (v.altura / 100) ** 2; add("IMC pré-gestacional", String(r1(imc)));
    if (v.peso_atual) add("Ganho de peso até aqui", `${r1(v.peso_atual - v.peso_pre)} kg`);
  }
  if (tipo === "onco" && v.peso_habitual && v.peso_atual) {
    const pct = r1((v.peso_habitual - v.peso_atual) / v.peso_habitual * 100);
    add("Variação de peso", `${pct > 0 ? "perda de " : "ganho de "}${Math.abs(pct)}%${v.meses_perda ? ` em ${v.meses_perda} mes(es)` : ""}`, pct >= 5 ? "Perda de 5% ou mais: ponto de atenção para o suporte nutricional." : null);
  }
  if (tipo === "renal" && v.meta_proteina && v.peso_seco) add("Proteína por dia", `${Math.round(v.meta_proteina * v.peso_seco)} g (pelo peso seco)`);
  if (tipo === "geriatria") {
    if (v.sarcf != null && v.sarcf !== "") add("SARC-F", v.sarcf >= 4 ? "4 ou mais: rastreio positivo para sarcopenia" : "Abaixo de 4", "Rastreio: confirmar com força e massa muscular.");
    if (v.mna != null && v.mna !== "") add("Triagem MNA", v.mna >= 12 ? "Estado nutricional normal (12 a 14)" : v.mna >= 8 ? "Risco de desnutrição (8 a 11)" : "Desnutrição (0 a 7)");
  }
  if (tipo === "cronicas" && v.pas && v.pad) add("Pressão arterial", `${Math.round(v.pas)}/${Math.round(v.pad)} mmHg`);
  return out.map(x => ({ ...x, valor: x.valor.replace(/(\d)\.(\d)/g, "$1,$2") })); // decimal com vírgula
}

// campos numéricos que fazem sentido em gráfico de evolução, por instrumento
export const SERIES = {
  bio_calorimetria: ["peso", "gordura_pct", "musculo_kg", "visceral", "tmb_medida"], bariatrica: ["peso_atual", "proteina_dia"], metas_esporte: ["peso", "glicemia", "ldl", "tg"],
  gestacao: ["peso_atual"], infancia: ["peso", "comprimento", "aceitacao"], onco: ["peso_atual", "falta_apetite", "nauseas", "paladar"],
  renal: ["potassio", "fosforo", "sodio", "creatinina", "tfg"], geriatria: ["peso", "preensao", "panturrilha", "sarcf"], cronicas: ["peso", "cintura", "glicemia", "hba1c"]
};
