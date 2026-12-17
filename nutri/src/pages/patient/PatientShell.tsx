import { ArrowLeft, UserX } from 'lucide-react';
import { EmptyState, cx } from '../../components/ui';
import { usePatient } from '../../store/store';
import { href } from '../../store/router';
import { PatientHeader } from './PatientHeader';
import { PATIENT_TABS } from './tabs';

export function PatientShell({ id, tab }: { id: string; tab: string }) {
  const patient = usePatient(id);

  if (!patient) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState icon={<UserX className="h-5 w-5" />} title="Paciente não encontrado" text="Ele pode ter sido removido ou os dados deste navegador foram restaurados."
          action={<a className="btn-primary" href={href.patients()}>Ver pacientes</a>} />
      </div>
    );
  }

  const current = PATIENT_TABS.find((t) => t.key === tab && t.component) ?? PATIENT_TABS.find((t) => t.key === 'prescricao')!;
  const Comp = current.component!;

  return (
    <div>
      <div className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
          <a href={href.patients()} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" /> Pacientes
          </a>
        </div>
      </div>
      <PatientHeader patient={patient} />
      <nav className="no-print sticky top-14 z-20 border-b border-slate-200 bg-white/95 backdrop-blur lg:top-0">
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
          {PATIENT_TABS.map((t) => {
            const active = t.key === current.key;
            const to = t.component ? href.patient(patient.id, t.key) : href.preview(patient.id);
            return (
              <a key={t.key} href={to}
                className={cx('relative flex h-11 shrink-0 items-center gap-1.5 px-2.5 text-sm font-medium transition',
                  active ? 'text-brand-hover' : 'text-slate-500 hover:text-slate-900')}>
                <t.icon className="h-4 w-4" />
                {t.label}
                {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />}
              </a>
            );
          })}
        </div>
      </nav>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Comp patient={patient} />
      </div>
    </div>
  );
}
