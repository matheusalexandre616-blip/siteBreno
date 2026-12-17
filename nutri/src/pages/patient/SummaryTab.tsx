import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Flame, Pill } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, SectionTitle, cx } from '../../components/ui';
import { useStore } from '../../store/store';
import { href } from '../../store/router';
import { fmt0, fmt1, fmtDate, fmtQty, fmtFA } from '../../lib/format';
import { FORMULA_LABEL, computeEnergy } from '../../lib/energy';
import { planMacros } from '../../lib/nutrition';
import type { Patient } from '../../types';

const tooltipStyle = { borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 };
const axis = { tick: { fontSize: 11, fill: '#64748B' }, axisLine: false, tickLine: false } as const;

function Delta({ label, value, unit, goodWhen }: { label: string; value: number; unit: string; goodWhen: 'down' | 'up' }) {
  const good = goodWhen === 'down' ? value < 0 : value > 0;
  const Icon = value < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <Card className="p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className={cx('num text-2xl font-semibold tracking-tight', value === 0 ? 'text-slate-900' : good ? 'text-emerald-600' : 'text-red-600')}>
          {value > 0 ? '+' : ''}{fmt1(value)}
        </span>
        <span className="text-sm text-slate-500">{unit}</span>
        {value !== 0 && <Icon className={cx('h-4 w-4', good ? 'text-emerald-600' : 'text-red-600')} />}
      </div>
      <div className="text-xs text-slate-500">desde a primeira avaliação</div>
    </Card>
  );
}

type Metric = 'peso' | 'composicao';

export function SummaryTab({ patient: p }: { patient: Patient }) {
  const { foodIndex } = useStore();
  const [metric, setMetric] = useState<Metric>('peso');

  const history = useMemo(
    () =>
      [...p.assessments]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((a) => ({
          date: fmtDate(a.date),
          peso: a.weight,
          gordura: a.bodyFatPct,
          massaMagra: +(a.weight * (1 - a.bodyFatPct / 100)).toFixed(1),
          massaGorda: +((a.weight * a.bodyFatPct) / 100).toFixed(1),
        })),
    [p.assessments],
  );
  const first = history[0];
  const last = history.at(-1);
  const energy = computeEnergy(p);
  const prescribed = planMacros(p.plan, foodIndex);

  return (
    <div className="space-y-6">
      {first && last && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Delta label="Peso" value={last.peso - first.peso} unit="kg" goodWhen={p.energy.goal === 'superavit' ? 'up' : 'down'} />
          <Delta label="% Gordura" value={last.gordura - first.gordura} unit="p.p." goodWhen="down" />
          <Delta label="Massa magra" value={last.massaMagra - first.massaMagra} unit="kg" goodWhen="up" />
          <Delta label="Massa gorda" value={last.massaGorda - first.massaGorda} unit="kg" goodWhen="down" />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionTitle
            title="Evolução da composição corporal"
            hint={`${history.length} avaliações`}
            action={
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
                {(['peso', 'composicao'] as const).map((m) => (
                  <button key={m} onClick={() => setMetric(m)}
                    className={cx('rounded-md px-2.5 py-1 transition', metric === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>
                    {m === 'peso' ? 'Peso e % gordura' : 'Massa magra x gorda'}
                  </button>
                ))}
              </div>
            }
          />
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {metric === 'peso' ? (
                <LineChart data={history} margin={{ top: 5, right: 0, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="date" {...axis} />
                  <YAxis yAxisId="w" domain={['dataMin - 2', 'dataMax + 2']} {...axis} unit=" kg" width={60} />
                  <YAxis yAxisId="f" orientation="right" domain={['dataMin - 2', 'dataMax + 2']} {...axis} unit="%" width={40} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [n === 'Peso' ? `${fmt1(Number(v))} kg` : `${fmt1(Number(v))}%`, n]} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Line yAxisId="w" name="Peso" dataKey="peso" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line yAxisId="f" name="% Gordura" dataKey="gordura" stroke="#8B5CF6" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 4" />
                </LineChart>
              ) : (
                <BarChart data={history} margin={{ top: 5, right: 0, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="date" {...axis} />
                  <YAxis {...axis} unit=" kg" width={60} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [`${fmt1(Number(v))} kg`, n]} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar name="Massa magra" dataKey="massaMagra" stackId="c" fill="#0D9488" radius={[0, 0, 0, 0]} />
                  <Bar name="Massa gorda" dataKey="massaGorda" stackId="c" fill="#C4B5FD" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Adesão ao plano" hint="Check-ins semanais" />
          {p.adherence.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={p.adherence.map((a) => ({ ...a, label: fmtDate(a.week) }))} margin={{ top: 5, right: 0, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke="#F1F5F9" vertical={false} />
                  <XAxis dataKey="label" {...axis} />
                  <YAxis domain={[0, 100]} {...axis} unit="%" />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`, 'Adesão']} />
                  <Bar dataKey="pct" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Ainda não há check-ins.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle title="Necessidade energética" hint={`${FORMULA_LABEL[p.energy.formula]} · FA ${fmtFA(p.energy.activityFactor)}`}
            action={<Flame className="h-4 w-4 text-carb" />} />
          <dl className="num grid grid-cols-3 gap-4 text-sm">
            <div><dt className="label">TMB</dt><dd className="mt-0.5 text-lg font-semibold">{fmt0(energy.bmr)} <span className="text-xs font-normal text-slate-500">kcal</span></dd></div>
            <div><dt className="label">GET</dt><dd className="mt-0.5 text-lg font-semibold">{fmt0(energy.get)} <span className="text-xs font-normal text-slate-500">kcal</span></dd></div>
            <div><dt className="label">VET (meta)</dt><dd className="mt-0.5 text-lg font-semibold text-brand">{fmt0(energy.vet)} <span className="text-xs font-normal text-slate-500">kcal</span></dd></div>
          </dl>
          <p className="mt-3 text-sm text-slate-600">
            Prescrito hoje: <strong className="num">{fmt0(prescribed.kcal)} kcal</strong> em {p.plan.meals.length} refeições.{' '}
            <a href={href.patient(p.id, 'prescricao')} className="font-medium text-brand hover:underline">Abrir prescrição</a>{' · '}
            <a href={href.patient(p.id, 'energia')} className="font-medium text-brand hover:underline">Ajustar cálculo</a>
          </p>
        </Card>
        <Card className="p-5">
          <SectionTitle title="Suplementação em uso" action={<Pill className="h-4 w-4 text-fat" />} />
          {p.supplements.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {p.supplements.map((s) => (
                <li key={s.id} className="flex justify-between gap-3 py-2">
                  <span className="font-medium text-slate-900">{s.substance}</span>
                  <span className="num text-right text-slate-600">{fmtQty(s.dose)} {s.unit} · {s.schedule}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nenhum suplemento prescrito.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
