// Módulo puro em JavaScript, compartilhado com o portal da clínica
declare module '*/interacoes.js' {
  export function analisar(entrada: {
    itens: { nome: string; dose: string; posologia: string }[];
    medicamentos?: string;
    alergias?: string;
    condicoes?: string;
    idade?: number | null;
  }): { nivel: 'alta' | 'media'; titulo: string; texto: string }[];
}
