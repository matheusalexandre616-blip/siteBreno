// Corpus Connect · modelos de registro de atendimento por profissão
// Usado pela tela do profissional (formulário) e pelo servidor (validação).
// tipo: texto (linha) | area (texto longo) | numero | data
export const MODELOS = {
  nutricao: {
    nome: "Atendimento nutricional",
    secoes: [
      { titulo: "Motivo da consulta", campos: [
        { id: "motivo", rotulo: "Motivo da consulta / queixa principal", tipo: "area" }] },
      { titulo: "Anamnese nutricional", campos: [
        { id: "historia_clinica", rotulo: "História clínica e exames recentes", tipo: "area" },
        { id: "habitos", rotulo: "Hábitos e recordatório alimentar", tipo: "area" },
        { id: "atividade", rotulo: "Atividade física", tipo: "texto" },
        { id: "sono_intestino", rotulo: "Sono, intestino e hidratação", tipo: "texto" }] },
      { titulo: "Avaliação antropométrica", campos: [
        { id: "peso", rotulo: "Peso (kg)", tipo: "numero", min: 1, max: 400 },
        { id: "altura", rotulo: "Altura (cm)", tipo: "numero", min: 40, max: 250 },
        { id: "gordura", rotulo: "% de gordura", tipo: "numero", min: 1, max: 80 },
        { id: "massa_magra", rotulo: "Massa magra (kg)", tipo: "numero", min: 1, max: 200 },
        { id: "cintura", rotulo: "Cintura (cm)", tipo: "numero", min: 20, max: 250 },
        { id: "quadril", rotulo: "Quadril (cm)", tipo: "numero", min: 20, max: 250 }] },
      { titulo: "Avaliação e conduta", campos: [
        { id: "observacoes", rotulo: "Observações clínicas", tipo: "area" },
        { id: "diagnostico", rotulo: "Avaliação / diagnóstico nutricional", tipo: "area" },
        { id: "conduta", rotulo: "Conduta", tipo: "area" },
        { id: "plano", rotulo: "Plano de acompanhamento e metas", tipo: "area" },
        { id: "retorno", rotulo: "Próximo retorno", tipo: "data" }] }
    ]
  },
  psicanalise: {
    nome: "Sessão de psicanálise",
    confidencial: true,
    secoes: [
      { titulo: "Registro da sessão (confidencial)", campos: [
        { id: "demanda", rotulo: "Demanda / motivo da procura", tipo: "area" },
        { id: "registro", rotulo: "Registro da sessão", tipo: "area" },
        { id: "observacoes", rotulo: "Observações da analista", tipo: "area" },
        { id: "proxima", rotulo: "Próximo encontro", tipo: "data" }] }
    ]
  }
};
export const SERVICO_NOME = {
  consulta: "Consulta nutricional", retorno: "Retorno nutricional", bioimpedancia: "Exame de bioimpedância",
  calorimetria: "Calorimetria indireta", rastreio: "Rastreio metabólico", psicanalise: "Sessão de psicanálise"
};
export const STATUS_CONSULTA = {
  agendada: "Agendada", confirmada: "Confirmada", realizada: "Realizada", cancelada: "Cancelada", reagendamento_solicitado: "Reagendamento solicitado"
};
