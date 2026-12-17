import type { Assessment, EnergyFormula, EnergySettings, Macros, Patient } from '../types';
import { ageFrom } from './format';

export const FORMULA_LABEL: Record<EnergyFormula, string> = {
  harris: 'Harris-Benedict',
  mifflin: 'Mifflin-St Jeor',
  katch: 'Katch-McArdle',
  cunningham: 'Cunningham',
};

export const ACTIVITY_FACTORS = [
  { value: 1.2, label: 'Sedentário' },
  { value: 1.375, label: 'Levemente ativo' },
  { value: 1.55, label: 'Moderadamente ativo' },
  { value: 1.725, label: 'Muito ativo' },
  { value: 1.9, label: 'Extremamente ativo' },
];

export function latestAssessment(p: Patient): Assessment | undefined {
  return [...p.assessments].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
}

export const bmi = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;

export function bmiClass(v: number) {
  if (v < 18.5) return 'Baixo peso';
  if (v < 25) return 'Eutrofia';
  if (v < 30) return 'Sobrepeso';
  if (v < 35) return 'Obesidade I';
  if (v < 40) return 'Obesidade II';
  return 'Obesidade III';
}

/** Taxa metabólica basal em kcal/dia. */
export function bmr(formula: EnergyFormula, sex: 'F' | 'M', weight: number, height: number, age: number, bodyFatPct: number) {
  const lbm = weight * (1 - bodyFatPct / 100);
  switch (formula) {
    case 'harris':
      return sex === 'M'
        ? 66.473 + 13.7516 * weight + 5.0033 * height - 6.755 * age
        : 655.0955 + 9.5634 * weight + 1.8496 * height - 4.6756 * age;
    case 'mifflin':
      return 10 * weight + 6.25 * height - 5 * age + (sex === 'M' ? 5 : -161);
    case 'katch':
      return 370 + 21.6 * lbm;
    case 'cunningham':
      return 500 + 22 * lbm;
  }
}

export interface EnergyResult {
  bmr: number;
  get: number;
  vet: number;
  adjustKcal: number;
  targets: Macros;
  weight: number;
}

export function computeEnergy(p: Patient, settings: EnergySettings = p.energy): EnergyResult {
  const a = latestAssessment(p);
  const weight = a?.weight ?? 70;
  const height = a?.height ?? 170;
  const fat = a?.bodyFatPct ?? 25;
  const age = ageFrom(p.birthDate);
  const tmb = bmr(settings.formula, p.sex, weight, height, age, fat);
  const get = tmb * settings.activityFactor;
  const sign = settings.goal === 'deficit' ? -1 : settings.goal === 'superavit' ? 1 : 0;
  const adjustKcal = sign * (settings.adjustMode === 'kcal' ? settings.adjustValue : (get * settings.adjustValue) / 100);
  const vet = Math.max(800, get + adjustKcal);
  const { protein, carb, fat: fatPct } = settings.macroPct;
  return {
    bmr: tmb,
    get,
    vet,
    adjustKcal,
    weight,
    targets: {
      kcal: vet,
      protein: (vet * protein) / 100 / 4,
      carb: (vet * carb) / 100 / 4,
      fat: (vet * fatPct) / 100 / 9,
      fiber: Math.max(25, (vet / 1000) * 14),
    },
  };
}

/** Meta de água: 35 ml/kg/dia. */
export const waterGoalMl = (weightKg: number) => Math.round((weightKg * 35) / 50) * 50;
