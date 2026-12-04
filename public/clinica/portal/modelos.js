// Corpus Connect · modelos de registro de atendimento por profissão
// Usado pela tela do profissional (formulário) e pelo servidor (validação).
// tipo: texto (linha) | area (texto longo) | numero | data
// O registro segue as etapas do atendimento. Cada seção pertence a uma etapa (etapa:):
// registro · avaliacao · observacoes · conduta. Identificação, histórico, orientações, anexos e
// finalização são montados pela tela. Os ids dos campos antigos foram mantidos (registros já salvos continuam válidos).
export const ETAPAS = [
  { id: "identificacao", titulo: "Identificação", icone: "user" },
  { id: "historico", titulo: "Histórico autorizado", icone: "hist" },
  { id: "registro", titulo: "Registro do atendimento", icone: "editar" },
  { id: "avaliacao", titulo: "Avaliação profissional", icone: "grafico" },
  { id: "observacoes", titulo: "Observações", icone: "info" },
  { id: "conduta", titulo: "Conduta", icone: "clipboard" },
  { id: "orientacoes", titulo: "Orientações", icone: "chat" },
  { id: "anexos", titulo: "Anexos", icone: "docs" },
  { id: "finalizacao", titulo: "Finalização", icone: "cadeado" }
];
export const MODELOS = {
  nutricao: {
    nome: "Atendimento nutricional",
    secoes: [
      { etapa: "registro", titulo: "Motivo e evolução", campos: [
        { id: "motivo", rotulo: "Motivo da consulta / queixa principal", tipo: "area" },
        { id: "evolucao", rotulo: "Evolução desde o último atendimento", tipo: "area", dica: "Adesão ao plano, mudanças percebidas, dificuldades." }] },
      { etapa: "registro", titulo: "Anamnese nutricional", campos: [
        { id: "historia_clinica", rotulo: "História clínica e exames recentes", tipo: "area" },
        { id: "habitos", rotulo: "Hábitos e recordatório alimentar", tipo: "area" },
        { id: "atividade", rotulo: "Atividade física", tipo: "texto" },
        { id: "sono_intestino", rotulo: "Sono, intestino e hidratação", tipo: "texto" }] },
      { etapa: "avaliacao", titulo: "Avaliação antropométrica", campos: [
        { id: "peso", rotulo: "Peso (kg)", tipo: "numero", min: 1, max: 400 },
        { id: "altura", rotulo: "Altura (cm)", tipo: "numero", min: 40, max: 250 },
        { id: "gordura", rotulo: "% de gordura", tipo: "numero", min: 1, max: 80 },
        { id: "massa_magra", rotulo: "Massa magra (kg)", tipo: "numero", min: 1, max: 200 },
        { id: "cintura", rotulo: "Cintura (cm)", tipo: "numero", min: 20, max: 250 },
        { id: "quadril", rotulo: "Quadril (cm)", tipo: "numero", min: 20, max: 250 }] },
      { etapa: "avaliacao", titulo: "Avaliação nutricional", campos: [
        { id: "diagnostico", rotulo: "Avaliação / diagnóstico nutricional", tipo: "area" }] },
      { etapa: "observacoes", titulo: "Observações clínicas", campos: [
        { id: "observacoes", rotulo: "Observações clínicas", tipo: "area" }] },
      { etapa: "conduta", titulo: "Conduta e plano", campos: [
        { id: "conduta", rotulo: "Conduta", tipo: "area" },
        { id: "plano", rotulo: "Plano de acompanhamento e metas", tipo: "area" },
        { id: "retorno", rotulo: "Próximo retorno", tipo: "data" }] }
    ]
  },
  psicanalise: {
    nome: "Sessão de psicanálise",
    confidencial: true,
    secoes: [
      { etapa: "registro", titulo: "Registro da sessão (confidencial)", campos: [
        { id: "demanda", rotulo: "Demanda / motivo da procura", tipo: "area" },
        { id: "registro", rotulo: "Registro da sessão", tipo: "area" }] },
      { etapa: "avaliacao", titulo: "Leitura clínica (confidencial)", campos: [
        { id: "hipoteses", rotulo: "Hipóteses e leitura clínica", tipo: "area" }] },
      { etapa: "observacoes", titulo: "Observações da analista", campos: [
        { id: "observacoes", rotulo: "Observações da analista", tipo: "area" }] },
      { etapa: "conduta", titulo: "Direção do tratamento", campos: [
        { id: "direcao", rotulo: "Direção do tratamento e encaminhamentos", tipo: "area" },
        { id: "proxima", rotulo: "Próximo encontro", tipo: "data" }] }
    ]
  }
};
export const CATEGORIAS_DOC = { exames: "Exames", avaliacoes: "Avaliações", documentos: "Documentos", orientacoes: "Orientações", clinica: "Arquivos da clínica" };
export const SERVICO_NOME = {
  consulta: "Consulta nutricional", retorno: "Retorno nutricional", bioimpedancia: "Exame de bioimpedância",
  calorimetria: "Calorimetria indireta", rastreio: "Rastreio metabólico", psicanalise: "Sessão de psicanálise"
};
export const STATUS_CONSULTA = {
  agendada: "Agendada", confirmada: "Confirmada", realizada: "Realizada", cancelada: "Cancelada", reagendamento_solicitado: "Reagendamento solicitado"
};
