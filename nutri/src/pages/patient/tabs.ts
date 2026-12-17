import type { ComponentType } from 'react';
import { ClipboardList, Eye, LineChart, type LucideIcon } from 'lucide-react';
import type { Patient } from '../../types';
import { SummaryTab } from './SummaryTab';
import { PrescriptionTab } from './PrescriptionTab';

export interface PatientTab {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Componente da aba; ausente quando a aba leva para outra rota (ex.: visualização). */
  component?: ComponentType<{ patient: Patient }>;
  route?: (patientId: string) => string;
}

// Registro das abas do prontuário. Cada módulo novo (anamnese, avaliação física,
// cálculo energético, suplementação, exames) entra aqui, na ordem de exibição.
export const PATIENT_TABS: PatientTab[] = [
  { key: 'resumo', label: 'Resumo & Evolução', icon: LineChart, component: SummaryTab },
  { key: 'prescricao', label: 'Prescrição Dietética', icon: ClipboardList, component: PrescriptionTab },
  { key: 'visualizar', label: 'Visão do Paciente', icon: Eye },
];
