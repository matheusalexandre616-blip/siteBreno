// Modelo de dados do NutriOS. Tudo que é salvo no localStorage passa por estes tipos.

export type Sex = 'F' | 'M';

export type FoodGroup =
  | 'Cereais e tubérculos'
  | 'Leguminosas'
  | 'Carnes, ovos e peixes'
  | 'Leites e derivados'
  | 'Frutas'
  | 'Hortaliças'
  | 'Óleos, gorduras e oleaginosas'
  | 'Suplementos'
  | 'Açúcares e bebidas';

export type Allergen = 'lactose' | 'gluten' | 'ovo' | 'amendoim' | 'castanhas' | 'peixe' | 'leite';

export interface HouseholdMeasure {
  id: string;
  label: string; // ex.: "colher de sopa cheia"
  grams: number;
}

/** Valores por 100 g (parte comestível). */
export interface Food {
  id: string;
  name: string;
  group: FoodGroup;
  source: 'TACO' | 'Rótulo' | 'Personalizado';
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  fiber: number;
  measures: HouseholdMeasure[];
  allergens: Allergen[];
}

export interface Macros {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  fiber: number;
}

export interface MealItem {
  id: string;
  foodId: string;
  /** 'g' = gramas; caso contrário, id da medida caseira do alimento. */
  unit: string;
  quantity: number;
  /** Alimentos substitutos; a gramagem é sempre calculada por equivalência calórica. */
  substitutes: string[];
}

export interface Meal {
  id: string;
  name: string;
  time: string; // "07:30"
  items: MealItem[];
  notes: string;
}

export interface DietPlan {
  title: string;
  startDate: string; // ISO yyyy-mm-dd
  meals: Meal[];
  generalNotes: string;
}

export type EnergyFormula = 'harris' | 'mifflin' | 'katch' | 'cunningham';
export type GoalType = 'deficit' | 'manutencao' | 'superavit';

export interface EnergySettings {
  formula: EnergyFormula;
  activityFactor: number;
  goal: GoalType;
  adjustMode: 'kcal' | 'pct';
  adjustValue: number; // valor positivo; o sinal vem do objetivo
  macroPct: { protein: number; carb: number; fat: number }; // soma 100
}

export type SkinfoldProtocol = 'pollock3' | 'pollock7' | 'faulkner' | 'petroski' | 'guedes';

export interface Assessment {
  id: string;
  date: string;
  weight: number;
  height: number; // cm
  bodyFatPct: number;
  protocol?: SkinfoldProtocol;
  skinfolds?: Partial<Record<string, number>>; // mm
  circumferences?: Partial<Record<'cintura' | 'quadril' | 'braco' | 'coxa' | 'panturrilha', number>>;
  bioimpedance?: { visceralFat?: number; waterPct?: number; measuredBmr?: number; metabolicAge?: number };
}

export interface Supplement {
  id: string;
  kind: 'suplemento' | 'manipulado';
  substance: string;
  dose: number;
  unit: string;
  schedule: string;
  duration: string;
  notes: string;
}

export type ExamStatus = 'otimo' | 'atencao' | 'critico';

export interface ExamResult {
  id: string;
  date: string;
  markerId: string;
  value: number;
}

export interface Anamnesis {
  clinical: string;
  lifestyle: string;
  sleep: string;
  bristol?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  bowel: string;
  eatingHabits: string;
  medications: string;
  recall24h: string;
}

export interface Patient {
  id: string;
  name: string;
  sex: Sex;
  birthDate: string;
  phone: string;
  email: string;
  photo?: string; // dataURL redimensionado
  goal: string;
  allergies: string[]; // texto exibido em vermelho
  allergens: Allergen[]; // usados para cruzar com a base de alimentos
  createdAt: string;
  lastCheckin: string;
  adherence: { week: string; pct: number }[];
  assessments: Assessment[];
  energy: EnergySettings;
  plan: DietPlan;
  supplements: Supplement[];
  exams: ExamResult[];
  anamnesis: Anamnesis;
}

export type AppointmentStatus = 'agendado' | 'confirmado' | 'em_atendimento' | 'concluido';

export interface Appointment {
  id: string;
  patientId: string;
  date: string;
  time: string;
  kind: 'Primeira consulta' | 'Retorno' | 'Avaliação física' | 'Online';
  status: AppointmentStatus;
}

export interface ActivityEvent {
  id: string;
  patientId: string;
  at: string; // ISO datetime
  text: string;
  kind: 'refeicao' | 'checkin' | 'peso' | 'mensagem' | 'agua';
}

export interface Professional {
  name: string;
  council: string;
  phone: string;
}

export interface AppState {
  version: number;
  professional: Professional;
  patients: Patient[];
  customFoods: Food[];
  appointments: Appointment[];
  activity: ActivityEvent[];
  ui: { sidebarCollapsed: boolean };
}
