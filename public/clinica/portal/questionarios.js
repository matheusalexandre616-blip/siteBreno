// CORPUS CONNECT · Questionários de saúde e pré-consulta (texto próprio da Clínica Corpus)
// Escala: perguntas "escala" usam as opções do questionário; "texto" é resposta livre.
// Os resultados são apoio ao acompanhamento e não constituem diagnóstico.

const FREQ = [[0, "Nunca ou quase nunca"], [1, "Às vezes, leve"], [2, "Às vezes, forte"], [3, "Frequente, leve"], [4, "Frequente, forte"]];
const CONSUMO = [[0, "Nunca"], [1, "1 a 2 vezes por semana"], [2, "3 a 4 vezes por semana"], [3, "5 a 6 vezes por semana"], [4, "Todos os dias"]];
const SONO = [[0, "Nunca"], [1, "Raramente"], [2, "Algumas vezes"], [3, "Muitas vezes"], [4, "Quase sempre"]];

const grupo = (titulo, itens) => ({ titulo, itens });
export const QUESTIONARIOS = {
  sintomas: {
    nome: "Rastreamento de sintomas",
    desc: "Como você se sentiu nos últimos 30 dias. Marque a frequência e a intensidade de cada sintoma.",
    opcoes: FREQ, pontuar: true,
    faixas: [[0, 19, "Poucos sintomas relatados"], [20, 49, "Sintomas moderados: vale investigar junto com o profissional"], [50, 999, "Muitos sintomas: converse com o profissional na consulta"]],
    grupos: [
      grupo("Digestão", ["Estufamento ou gases", "Azia ou queimação", "Intestino preso", "Intestino solto", "Náusea"]),
      grupo("Energia e disposição", ["Cansaço ao longo do dia", "Dificuldade para começar o dia", "Fraqueza ou falta de força"]),
      grupo("Sono", ["Dificuldade para pegar no sono", "Acorda durante a noite", "Acorda cansado"]),
      grupo("Cabeça e concentração", ["Dor de cabeça", "Dificuldade de concentração", "Esquecimentos"]),
      grupo("Humor", ["Irritabilidade", "Ansiedade ou nervosismo", "Desânimo"]),
      grupo("Pele, unhas e cabelos", ["Pele seca ou acne", "Unhas fracas", "Queda de cabelo"]),
      grupo("Corpo", ["Dores nas articulações ou músculos", "Inchaço nas pernas ou mãos", "Câimbras"]),
      grupo("Apetite", ["Vontade forte de doces", "Fome fora de hora", "Come muito à noite"])
    ]
  },
  alimentar: {
    nome: "Padrão alimentar",
    desc: "Com que frequência você consome cada item em uma semana comum.",
    opcoes: CONSUMO, pontuar: false,
    grupos: [
      grupo("Alimentos in natura", ["Frutas", "Verduras e legumes", "Feijão ou outras leguminosas", "Castanhas e sementes", "Água ao longo do dia"]),
      grupo("Industrializados", ["Refrigerantes ou sucos de caixinha", "Biscoitos recheados ou salgadinhos", "Embutidos (presunto, salsicha, linguiça)", "Fast food ou delivery", "Doces e sobremesas"]),
      grupo("Hábitos", ["Pula o café da manhã", "Come assistindo TV ou no celular", "Bebida alcoólica", "Frituras"])
    ]
  },
  sono: {
    nome: "Qualidade do sono",
    desc: "Pense nas últimas 2 semanas.",
    opcoes: SONO, pontuar: true,
    faixas: [[0, 9, "Sono com poucas queixas"], [10, 19, "Algumas queixas de sono"], [20, 999, "Muitas queixas de sono: vale conversar com o profissional"]],
    grupos: [grupo("Sono", ["Demora mais de 30 minutos para dormir", "Acorda de madrugada e custa a voltar a dormir", "Acorda antes da hora e não dorme mais", "Ronco ou falta de ar dormindo (relatado por alguém)", "Acorda com sensação de cansaço", "Sente sono durante o dia", "Usa telas na cama antes de dormir", "Toma café ou energético depois das 16h"])],
    texto: [["horas", "Quantas horas você dorme por noite, em média?"], ["horarios", "Que horas costuma deitar e acordar?"]]
  },
  // triagens próprias da clínica (não são instrumentos validados): apoio à conversa na consulta
  cronotipo: {
    nome: "Cronotipo e rotina",
    desc: "Pense em dias livres, sem despertador nem compromisso. Ajuda a ajustar horários de refeição e treino à sua rotina.",
    opcoes: [], pontuar: true, semGrupos: true,
    faixas: [[0, 6, "Tendência matutina: rende melhor cedo"], [7, 13, "Perfil intermediário"], [14, 20, "Tendência vespertina: rende melhor mais tarde"]],
    grupos: [
      { titulo: "Horários", itens: ["Se pudesse escolher, a que horas acordaria?"], opcoes: [[0, "Antes das 6h"], [1, "Das 6h às 7h"], [2, "Das 7h às 8h30"], [3, "Das 8h30 às 10h"], [4, "Depois das 10h"]] },
      { titulo: "Horário de dormir", itens: ["Se pudesse escolher, a que horas iria dormir?"], opcoes: [[0, "Antes das 21h30"], [1, "Das 21h30 às 22h30"], [2, "Das 22h30 à meia-noite"], [3, "Da meia-noite à 1h30"], [4, "Depois de 1h30"]] },
      { titulo: "Ao acordar", itens: ["Como você se sente na primeira hora depois de acordar?"], opcoes: [[0, "Muito disposto"], [1, "Disposto"], [2, "Mais ou menos"], [3, "Pouco disposto"], [4, "Nada disposto"]] },
      { titulo: "Concentração", itens: ["Em que horário você rende melhor numa tarefa difícil?"], opcoes: [[0, "Início da manhã"], [1, "Fim da manhã"], [2, "Começo da tarde"], [3, "Fim da tarde"], [4, "À noite"]] },
      { titulo: "Fome da manhã", itens: ["Quanta fome você sente na primeira hora depois de acordar?"], opcoes: [[0, "Muita fome"], [1, "Fome"], [2, "Pouca fome"], [3, "Quase nenhuma"], [4, "Nenhuma, só como mais tarde"]] }
    ],
    texto: [["turno", "Trabalha ou estuda em turno da noite ou em escala? Como?"], ["treino", "Em que horário costuma treinar?"]]
  },
  cafeina: {
    nome: "Consumo de cafeína",
    desc: "Quantas porções de cada bebida ou produto você consome em um dia comum.",
    opcoes: [[0, "Não consumo"], [1, "1 por dia"], [2, "2 por dia"], [3, "3 por dia"], [4, "4 ou mais por dia"]], pontuar: true,
    // mg por porção: valores médios aproximados (variam por marca, grão e preparo)
    mg: [[90, 65, 40, 30, 35, 80, 25, 200]],
    rotuloTotal: "Cafeína estimada", unidade: "mg por dia",
    faixas: [[0, 200, "Consumo baixo a moderado"], [201, 400, "Consumo moderado: até 400 mg por dia é a referência para adultos saudáveis (EFSA). Gestantes: até 200 mg"], [401, 99999, "Acima de 400 mg por dia: vale conversar sobre sono, ansiedade e pressão"]],
    grupos: [grupo("Bebidas e produtos", ["Café coado (xícara de 150 ml)", "Café expresso (1 dose)", "Chá preto ou mate (xícara)", "Chá verde (xícara)", "Refrigerante tipo cola (lata 350 ml)", "Energético (lata 250 ml)", "Chocolate amargo (30 g)", "Pré-treino ou cápsula de cafeína (1 dose)"])],
    texto: [["ultima", "Que horas costuma tomar a última dose de cafeína do dia?"], ["efeitos", "Sente tremor, palpitação, ansiedade ou piora do sono depois da cafeína?"]]
  },
  intestino: {
    nome: "Sinais intestinais (triagem para disbiose)",
    desc: "Como funcionou o seu intestino nos últimos 30 dias. Não é diagnóstico: ajuda o profissional a decidir se vale investigar.",
    opcoes: FREQ, pontuar: true,
    faixas: [[0, 9, "Poucas queixas intestinais"], [10, 19, "Queixas moderadas: vale investigar junto com o profissional"], [20, 999, "Muitas queixas intestinais: converse com o profissional na consulta"]],
    grupos: [
      grupo("Digestão", ["Estufamento depois das refeições", "Gases em excesso", "Azia, queimação ou refluxo", "Sensação de digestão lenta"]),
      grupo("Funcionamento", ["Intestino preso (menos de 3 vezes por semana)", "Fezes amolecidas ou diarreia", "Alterna entre preso e solto", "Fezes com muco ou restos de alimento"]),
      grupo("Desconforto", ["Dor ou cólica na barriga", "Mau hálito", "Piora com leite, glúten ou outros alimentos"])
    ],
    texto: [["antibiotico", "Usou antibiótico, anti-inflamatório ou remédio para estômago nos últimos 6 meses? Qual?"], ["bristol", "Como costumam ser as fezes (formato e consistência)?"]]
  },
  preconsulta: {
    nome: "Pré-consulta",
    desc: "Responda antes da consulta. Assim o seu atendimento fica mais focado em você.",
    opcoes: [], pontuar: false, grupos: [],
    texto: [["objetivo", "Qual é o seu principal objetivo com o acompanhamento?"], ["historico", "Tem alguma doença, cirurgia ou condição de saúde? Qual?"],
      ["medicamentos", "Usa medicamentos ou suplementos? Quais?"], ["alergias", "Tem alergia ou intolerância alimentar?"],
      ["rotina", "Como é a sua rotina? (horário que acorda, trabalho/estudo, treino, horário que dorme)"], ["refeicoes", "Descreva o que você come em um dia comum."],
      ["preferencias", "Alimentos que você gosta muito e alimentos que não come de jeito nenhum"], ["atividade", "Pratica atividade física? Qual, quantas vezes por semana?"],
      ["intestino", "Como funciona o seu intestino? E a ingestão de água?"], ["expectativas", "Algo mais que queira contar para o profissional?"]]
  }
};
// chave da resposta de cada pergunta de escala: g{grupo}_{item}
export const chave = (gi, ii) => `g${gi}_${ii}`;
export const opcoesDe = (Q, g) => g.opcoes || Q.opcoes;
export function pontuacao(qid, respostas = {}) {
  const Q = QUESTIONARIOS[qid]; if (!Q) return null;
  let total = 0, resp = 0; const porGrupo = [];
  Q.grupos.forEach((g, gi) => { let s = 0; g.itens.forEach((_, ii) => { const v = respostas[chave(gi, ii)]; if (typeof v === "number" && v >= 0 && v <= 4) { s += Q.mg ? v * (Q.mg[gi]?.[ii] || 0) : v; resp++; } }); porGrupo.push([g.titulo, s, g.itens.length * 4]); total += s; });
  const faixa = Q.faixas?.find(([a, b]) => total >= a && total <= b)?.[2] || "";
  // na cafeína, "4 ou mais" conta como 4 porções: o total é uma estimativa mínima
  return { total, max: Q.mg ? null : Q.grupos.reduce((t, g) => t + g.itens.length * 4, 0), respondidas: resp, porGrupo, faixa, rotulo: Q.rotuloTotal, unidade: Q.unidade };
}
