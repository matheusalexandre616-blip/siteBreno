import type { Assessment, Sex, SkinfoldProtocol } from '../types';

// Protocolos de dobras cutâneas. Densidade corporal convertida em % de gordura pela
// equação de Siri (1961): %G = 495 / D − 450. Faulkner estima o % diretamente.

export type SkinfoldSite =
  | 'triceps' | 'subescapular' | 'peitoral' | 'axilarMedia' | 'suprailiaca' | 'abdominal' | 'coxa' | 'panturrilha' | 'biceps';

export const SITE_LABEL: Record<SkinfoldSite, string> = {
  triceps: 'Tricipital',
  subescapular: 'Subescapular',
  peitoral: 'Peitoral',
  axilarMedia: 'Axilar média',
  suprailiaca: 'Suprailíaca',
  abdominal: 'Abdominal',
  coxa: 'Coxa',
  panturrilha: 'Panturrilha medial',
  biceps: 'Bicipital',
};

export const PROTOCOL_LABEL: Record<SkinfoldProtocol, string> = {
  pollock3: 'Pollock 3 dobras',
  pollock7: 'Pollock 7 dobras',
  faulkner: 'Faulkner (4 dobras)',
  petroski: 'Petroski (4 dobras)',
  guedes: 'Guedes (3 dobras)',
};

export const PROTOCOL_INFO: Record<SkinfoldProtocol, string> = {
  pollock3: 'Jackson & Pollock (1978/1980), adultos 18–61 anos.',
  pollock7: 'Jackson & Pollock (1978/1980), adultos e atletas.',
  faulkner: 'Faulkner (1968), muito usado em atletas e jovens ativos.',
  petroski: 'Petroski (1995), validado em adultos brasileiros 18–66 anos.',
  guedes: 'Guedes (1985), universitários brasileiros.',
};

export function protocolSites(p: SkinfoldProtocol, sex: Sex): SkinfoldSite[] {
  switch (p) {
    case 'pollock3':
      return sex === 'M' ? ['peitoral', 'abdominal', 'coxa'] : ['triceps', 'suprailiaca', 'coxa'];
    case 'pollock7':
      return ['peitoral', 'axilarMedia', 'triceps', 'subescapular', 'abdominal', 'suprailiaca', 'coxa'];
    case 'faulkner':
      return ['triceps', 'subescapular', 'suprailiaca', 'abdominal'];
    case 'petroski':
      return sex === 'M' ? ['subescapular', 'triceps', 'suprailiaca', 'panturrilha'] : ['axilarMedia', 'suprailiaca', 'coxa', 'panturrilha'];
    case 'guedes':
      return sex === 'M' ? ['triceps', 'suprailiaca', 'abdominal'] : ['subescapular', 'suprailiaca', 'coxa'];
  }
}

export const siri = (density: number) => 495 / density - 450;

/** Densidade corporal (g/ml) pela soma das dobras (mm). Faulkner não usa densidade. */
export function densityFromSum(p: SkinfoldProtocol, sex: Sex, age: number, s: number): number | null {
  switch (p) {
    case 'pollock3':
      return sex === 'M'
        ? 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age
        : 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age;
    case 'pollock7':
      return sex === 'M'
        ? 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * age
        : 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * age;
    case 'petroski':
      return sex === 'M'
        ? 1.10726863 - 0.00081201 * s + 0.00000212 * s * s - 0.00041761 * age
        : 1.1954713 - 0.07513507 * Math.log10(s) - 0.00041072 * age;
    case 'guedes':
      return sex === 'M' ? 1.17136 - 0.06706 * Math.log10(s) : 1.1665 - 0.07063 * Math.log10(s);
    case 'faulkner':
      return null;
  }
}

export function fatPctFromSum(p: SkinfoldProtocol, sex: Sex, age: number, s: number) {
  if (p === 'faulkner') return 0.153 * s + 5.783;
  const d = densityFromSum(p, sex, age, s)!;
  return siri(d);
}

export interface BodyComposition {
  sum: number | null;
  density: number | null;
  fatPct: number | null;
  fatMass: number | null;
  leanMass: number | null;
  bmi: number;
  whr: number | null; // relação cintura-quadril
  missing: SkinfoldSite[];
}

/** Calcula tudo o que a avaliação permite. Sem dobras completas, usa o % informado. */
export function composition(a: Assessment, sex: Sex, age: number): BodyComposition {
  const bmi = a.weight / (a.height / 100) ** 2;
  const c = a.circumferences ?? {};
  const whr = c.cintura && c.quadril ? c.cintura / c.quadril : null;
  let sum: number | null = null;
  let density: number | null = null;
  let fatPct: number | null = null;
  let missing: SkinfoldSite[] = [];
  if (a.protocol) {
    const sites = protocolSites(a.protocol, sex);
    missing = sites.filter((s) => !(a.skinfolds?.[s] && a.skinfolds[s]! > 0));
    if (missing.length === 0) {
      sum = sites.reduce((acc, s) => acc + (a.skinfolds![s] ?? 0), 0);
      density = densityFromSum(a.protocol, sex, age, sum);
      fatPct = fatPctFromSum(a.protocol, sex, age, sum);
    }
  }
  if (fatPct === null && a.bodyFatPct > 0) fatPct = a.bodyFatPct;
  const fatMass = fatPct !== null ? (a.weight * fatPct) / 100 : null;
  return {
    sum, density, fatPct, fatMass, leanMass: fatMass !== null ? a.weight - fatMass : null, bmi, whr, missing,
  };
}

/** Classificação de risco da RCQ (OMS). */
export function whrRisk(whr: number, sex: Sex) {
  const limit = sex === 'M' ? 0.9 : 0.85;
  return whr > limit ? 'Risco aumentado' : 'Adequada';
}

/** Soma de dobras que produz um % de gordura (busca binária). Usada nos dados de demonstração. */
export function solveSum(p: SkinfoldProtocol, sex: Sex, age: number, targetPct: number) {
  let lo = 10, hi = 350;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (fatPctFromSum(p, sex, age, mid) < targetPct) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
