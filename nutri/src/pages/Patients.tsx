import { useMemo, useState, type FormEvent } from 'react';
import { Search, TriangleAlert, UserPlus, X } from 'lucide-react';
import { PageHeader } from '../components/Layout';
import { Avatar, Badge, Card } from '../components/ui';
import { useStore } from '../store/store';
import { href, navigate } from '../store/router';
import { ageFrom, daysBetween, fmt1, normalize, todayISO, uid } from '../lib/format';
import { bmi, latestAssessment } from '../lib/energy';
import { ALLERGEN_LABEL } from '../data/foods';
import type { Allergen, Patient, Sex } from '../types';

function NewPatientDialog({ onClose }: { onClose: () => void }) {
  const { setState } = useStore();
  const [form, setForm] = useState({
    name: '', sex: 'F' as Sex, birthDate: '', phone: '', email: '', goal: 'Emagrecimento',
    weight: '', height: '', bodyFat: '', allergiesText: '', allergens: [] as Allergen[],
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = todayISO();
    const id = uid();
    const allergyLabels = [
      ...form.allergens.map((a) => ALLERGEN_LABEL[a]),
      ...form.allergiesText.split(',').map((s) => s.trim()).filter(Boolean),
    ];
    const p: Patient = {
      id,
      name: form.name.trim(),
      sex: form.sex,
      birthDate: form.birthDate,
      phone: form.phone.replace(/\D/g, ''),
      email: form.email.trim(),
      goal: form.goal,
      allergies: allergyLabels,
      allergens: form.allergens,
      createdAt: t,
      lastCheckin: t,
      adherence: [],
      assessments: [{ id: uid(), date: t, weight: Number(form.weight), height: Number(form.height), bodyFatPct: Number(form.bodyFat) || (form.sex === 'F' ? 28 : 20) }],
      energy: {
        formula: 'mifflin', activityFactor: 1.55,
        goal: form.goal === 'Emagrecimento' ? 'deficit' : form.goal === 'Hipertrofia' ? 'superavit' : 'manutencao',
        adjustMode: 'kcal', adjustValue: form.goal === 'Emagrecimento' ? 500 : form.goal === 'Hipertrofia' ? 300 : 0,
        macroPct: { protein: 25, carb: 50, fat: 25 },
      },
      plan: { title: 'Plano alimentar', startDate: t, meals: [], generalNotes: '' },
      supplements: [],
      exams: [],
      anamnesis: { clinical: '', lifestyle: '', sleep: '', bowel: '', eatingHabits: '', medications: '', recall24h: '' },
    };
    setState((s) => ({ ...s, patients: [...s.patients, p] }));
    navigate(href.patient(id, 'prescricao'));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Novo paciente</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 space-y-1"><span className="label">Nome completo</span>
            <input required className="input" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus />
          </label>
          <label className="space-y-1"><span className="label">Sexo</span>
            <select className="input" value={form.sex} onChange={(e) => set('sex', e.target.value as Sex)}>
              <option value="F">Feminino</option><option value="M">Masculino</option>
            </select>
          </label>
          <label className="space-y-1"><span className="label">Nascimento</span>
            <input required type="date" className="input" value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
          </label>
          <label className="space-y-1"><span className="label">Peso (kg)</span>
            <input required type="number" step="0.1" min="20" max="350" className="input num" value={form.weight} onChange={(e) => set('weight', e.target.value)} />
          </label>
          <label className="space-y-1"><span className="label">Altura (cm)</span>
            <input required type="number" step="0.5" min="90" max="230" className="input num" value={form.height} onChange={(e) => set('height', e.target.value)} />
          </label>
          <label className="space-y-1"><span className="label">% gordura (opcional)</span>
            <input type="number" step="0.1" min="3" max="70" className="input num" value={form.bodyFat} onChange={(e) => set('bodyFat', e.target.value)} />
          </label>
          <label className="space-y-1"><span className="label">Objetivo</span>
            <select className="input" value={form.goal} onChange={(e) => set('goal', e.target.value)}>
              {['Emagrecimento', 'Hipertrofia', 'Recomposição corporal', 'Saúde intestinal', 'Controle glicêmico', 'Performance esportiva', 'Gestação', 'Manutenção'].map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          <label className="space-y-1"><span className="label">WhatsApp</span>
            <input className="input num" inputMode="tel" placeholder="31 99999-0000" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
          </label>
          <label className="space-y-1"><span className="label">E-mail</span>
            <input type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </label>
          <fieldset className="col-span-2 space-y-1.5">
            <legend className="label mb-1.5">Alergias e intolerâncias (cruzadas com a base de alimentos)</legend>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(ALLERGEN_LABEL) as Allergen[]).map((a) => {
                const on = form.allergens.includes(a);
                return (
                  <button type="button" key={a} onClick={() => set('allergens', on ? form.allergens.filter((x) => x !== a) : [...form.allergens, a])}
                    className={on ? 'rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200' : 'rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}>
                    {ALLERGEN_LABEL[a]}
                  </button>
                );
              })}
            </div>
            <input className="input" placeholder="Outras (separe por vírgula), ex.: camarão, corante" value={form.allergiesText} onChange={(e) => set('allergiesText', e.target.value)} />
          </fieldset>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary">Criar e abrir prescrição</button>
        </div>
      </form>
    </div>
  );
}

export function Patients() {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const today = todayISO();

  const list = useMemo(() => {
    const n = normalize(q);
    return state.patients
      .filter((p) => !n || normalize(p.name).includes(n) || normalize(p.goal).includes(n))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.patients, q]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Pacientes"
        subtitle={`${state.patients.length} pacientes ativos`}
        actions={<button className="btn-primary" onClick={() => setCreating(true)}><UserPlus className="h-4 w-4" /> Novo paciente</button>}
      />
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input className="input pl-9" placeholder="Buscar por nome ou objetivo" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/60 text-left">
              <tr className="[&>th]:px-4 [&>th]:py-2.5 [&>th]:font-medium [&>th]:text-slate-500">
                <th>Paciente</th><th>Objetivo</th><th className="text-right">IMC</th><th className="text-right">% gordura</th>
                <th className="text-right">Adesão</th><th>Último check-in</th><th>Restrições</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((p) => {
                const a = latestAssessment(p);
                const days = daysBetween(p.lastCheckin, today);
                return (
                  <tr key={p.id} onClick={() => navigate(href.patient(p.id, 'resumo'))} className="cursor-pointer hover:bg-slate-50 [&>td]:px-4 [&>td]:py-3">
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={p.name} photo={p.photo} size={32} />
                        <div>
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-xs text-slate-500">{ageFrom(p.birthDate)} anos · {p.sex === 'F' ? 'Feminino' : 'Masculino'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="text-slate-700">{p.goal}</td>
                    <td className="num text-right">{a ? fmt1(bmi(a.weight, a.height)) : '–'}</td>
                    <td className="num text-right">{a ? `${fmt1(a.bodyFatPct)}%` : '–'}</td>
                    <td className="num text-right">{p.adherence.length ? `${p.adherence.at(-1)!.pct}%` : '–'}</td>
                    <td>{days > 7 ? <Badge tone="red">há {days} dias</Badge> : <span className="text-slate-600">{days === 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`}</span>}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {p.allergies.length ? p.allergies.map((x) => <Badge key={x} tone="red" icon={<TriangleAlert className="h-3 w-3" />}>{x}</Badge>) : <span className="text-slate-400">Nenhuma</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      {creating && <NewPatientDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
