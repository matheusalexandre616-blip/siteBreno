import type { ComponentType } from 'react';
import { Calculator, ClipboardList, Eye, FlaskConical, LineChart, NotebookPen, Pill, Ruler, type LucideIcon } from 'lucide-react';
import type { Patient } from '../../types';
import { SummaryTab } from './SummaryTab';
import { AnamnesisTab } from './AnamnesisTab';
import { AssessmentTab } from './AssessmentTab';
import { EnergyTab } from './EnergyTab';
import { PrescriptionTab } from './PrescriptionTab';
import { SupplementsTab } from './SupplementsTab';
import { ExamsTab } from './ExamsTab';

export interface PatientTab {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Componente da aba; ausente quando a aba leva para outra rota (ex.: visualização). */
  component?: ComponentType<{ patient: Patient }>;
}

// Registro das abas do prontuário, na ordem do atendimento.
export const PATIENT_TABS: PatientTab[] = [
  { key: 'resumo', label: 'Resumo & Evolução', icon: LineChart, component: SummaryTab },
  { key: 'anamnese', label: 'Anamnese', icon: NotebookPen, component: AnamnesisTab },
  { key: 'avaliacao', label: 'Avaliação Física', icon: Ruler, component: AssessmentTab },
  { key: 'energia', label: 'Cálculo Energético', icon: Calculator, component: EnergyTab },
  { key: 'prescricao', label: 'Prescrição Dietética', icon: ClipboardList, component: PrescriptionTab },
  { key: 'suplementos', label: 'Suplementação', icon: Pill, component: SupplementsTab },
  { key: 'exames', label: 'Exames', icon: FlaskConical, component: ExamsTab },
  { key: 'visualizar', label: 'Visão do Paciente', icon: Eye },
];
