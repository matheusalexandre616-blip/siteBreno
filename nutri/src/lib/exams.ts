import type { ExamStatus, Sex } from '../types';

// Faixas de referência laboratorial usuais em laboratórios brasileiros (podem variar
// conforme método e laboratório) e faixas "ideais" adotadas na nutrição funcional.

export interface Range {
  min?: number;
  max?: number;
}

export interface MarkerDef {
  id: string;
  name: string;
  unit: string;
  group: 'Vitaminas e minerais' | 'Glicemia e insulina' | 'Tireoide' | 'Lipídios' | 'Hemograma e ferro' | 'Inflamação';
  lab: Record<Sex, Range>;
  functional: Record<Sex, Range>;
  decimals: number;
}

const both = (r: Range): Record<Sex, Range> => ({ F: r, M: r });

export const MARKERS: MarkerDef[] = [
  { id: 'vitd', name: 'Vitamina D (25-OH)', unit: 'ng/mL', group: 'Vitaminas e minerais', lab: both({ min: 20, max: 100 }), functional: both({ min: 40, max: 70 }), decimals: 1 },
  { id: 'b12', name: 'Vitamina B12', unit: 'pg/mL', group: 'Vitaminas e minerais', lab: both({ min: 197, max: 771 }), functional: both({ min: 500, max: 900 }), decimals: 0 },
  { id: 'ferritina', name: 'Ferritina', unit: 'ng/mL', group: 'Hemograma e ferro', lab: { F: { min: 13, max: 150 }, M: { min: 30, max: 400 } }, functional: { F: { min: 50, max: 150 }, M: { min: 70, max: 200 } }, decimals: 0 },
  { id: 'hb', name: 'Hemoglobina', unit: 'g/dL', group: 'Hemograma e ferro', lab: { F: { min: 12, max: 16 }, M: { min: 13.5, max: 17.5 } }, functional: { F: { min: 13, max: 15 }, M: { min: 14, max: 16 } }, decimals: 1 },
  { id: 'glicose', name: 'Glicose de jejum', unit: 'mg/dL', group: 'Glicemia e insulina', lab: both({ min: 70, max: 99 }), functional: both({ min: 75, max: 90 }), decimals: 0 },
  { id: 'hba1c', name: 'Hemoglobina glicada (HbA1c)', unit: '%', group: 'Glicemia e insulina', lab: both({ max: 5.6 }), functional: both({ min: 4.5, max: 5.3 }), decimals: 1 },
  { id: 'insulina', name: 'Insulina de jejum', unit: 'µUI/mL', group: 'Glicemia e insulina', lab: both({ min: 2.6, max: 24.9 }), functional: both({ min: 2, max: 8 }), decimals: 1 },
  { id: 'tsh', name: 'TSH', unit: 'µUI/mL', group: 'Tireoide', lab: both({ min: 0.4, max: 4.5 }), functional: both({ min: 0.5, max: 2.5 }), decimals: 2 },
  { id: 't4l', name: 'T4 livre', unit: 'ng/dL', group: 'Tireoide', lab: both({ min: 0.9, max: 1.7 }), functional: both({ min: 1.1, max: 1.5 }), decimals: 2 },
  { id: 'ldl', name: 'LDL-colesterol', unit: 'mg/dL', group: 'Lipídios', lab: both({ max: 130 }), functional: both({ max: 100 }), decimals: 0 },
  { id: 'hdl', name: 'HDL-colesterol', unit: 'mg/dL', group: 'Lipídios', lab: { F: { min: 50 }, M: { min: 40 } }, functional: both({ min: 60 }), decimals: 0 },
  { id: 'tg', name: 'Triglicerídeos', unit: 'mg/dL', group: 'Lipídios', lab: both({ max: 150 }), functional: both({ max: 100 }), decimals: 0 },
  { id: 'pcr', name: 'PCR ultrassensível', unit: 'mg/L', group: 'Inflamação', lab: both({ max: 3 }), functional: both({ max: 1 }), decimals: 2 },
];

export const MARKER_INDEX = new Map(MARKERS.map((m) => [m.id, m]));

const inRange = (v: number, r: Range) => (r.min === undefined || v >= r.min) && (r.max === undefined || v <= r.max);

/** Ótimo: dentro da faixa funcional. Atenção: fora dela, mas dentro da referência do laboratório. Crítico: fora da referência. */
export function examStatus(m: MarkerDef, sex: Sex, v: number): ExamStatus {
  if (!inRange(v, m.lab[sex])) return 'critico';
  if (!inRange(v, m.functional[sex])) return 'atencao';
  return 'otimo';
}

export function rangeLabel(r: Range, decimals = 1) {
  const f = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: decimals });
  if (r.min !== undefined && r.max !== undefined) return `${f(r.min)} – ${f(r.max)}`;
  if (r.min !== undefined) return `≥ ${f(r.min)}`;
  if (r.max !== undefined) return `≤ ${f(r.max)}`;
  return '–';
}

export const STATUS_META: Record<ExamStatus, { label: string; tone: 'green' | 'amber' | 'red'; dot: string }> = {
  otimo: { label: 'Ótimo', tone: 'green', dot: 'bg-emerald-500' },
  atencao: { label: 'Atenção', tone: 'amber', dot: 'bg-amber-500' },
  critico: { label: 'Crítico', tone: 'red', dot: 'bg-red-500' },
};
