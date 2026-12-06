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
export function pontuacao(qid, respostas = {}) {
  const Q = QUESTIONARIOS[qid]; if (!Q) return null;
  let total = 0, resp = 0; const porGrupo = [];
  Q.grupos.forEach((g, gi) => { let s = 0; g.itens.forEach((_, ii) => { const v = respostas[chave(gi, ii)]; if (typeof v === "number" && v >= 0 && v <= 4) { s += v; resp++; } }); porGrupo.push([g.titulo, s, g.itens.length * 4]); total += s; });
  const faixa = Q.faixas?.find(([a, b]) => total >= a && total <= b)?.[2] || "";
  return { total, max: Q.grupos.reduce((t, g) => t + g.itens.length * 4, 0), respondidas: resp, porGrupo, faixa };
}
