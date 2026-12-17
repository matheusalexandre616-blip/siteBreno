import { useMemo, useState } from 'react';
import { ArrowUpDown, Check, Clock, Droplets, Eye, Flame, Plus, TriangleAlert, Utensils } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { Badge, Card, EmptyState, SectionTitle, cx } from '../../components/ui';
import { useStore, usePlanActions } from '../../store/store';
import { href } from '../../store/router';
import { fmt0, fmt1, fmtQty, fmtFA } from '../../lib/format';
import { FORMULA_LABEL, computeEnergy, waterGoalMl } from '../../lib/energy';
import { conflicts, mealMacros, planMacros } from '../../lib/nutrition';
import { ALLERGEN_LABEL } from '../../data/foods';
import { MealCard } from './MealCard';
import type { Macros, Patient } from '../../types';

const METRICS: { key: keyof Macros; label: string; short: string; unit: string; color: string; bar: string }[] = [
  { key: 'kcal', label: 'Energia', short: 'Kcal', unit: 'kcal', color: 'text-slate-900', bar: 'bg-corpus-esc' },
  { key: 'protein', label: 'Proteína', short: 'Prot.', unit: 'g', color: 'text-prot', bar: 'bg-prot' },
  { key: 'carb', label: 'Carboidrato', short: 'Carb.', unit: 'g', color: 'text-carb', bar: 'bg-carb' },
  { key: 'fat', label: 'Gordura', short: 'Gord.', unit: 'g', color: 'text-fat', bar: 'bg-fat' },
  { key: 'fiber', label: 'Fibras', short: 'Fibras', unit: 'g', color: 'text-emerald-600', bar: 'bg-emerald-500' },
];

const MEAL_PRESETS: [string, string][] = [
  ['Café da manhã', '07:00'], ['Lanche da manhã', '10:00'], ['Almoço', '12:30'], ['Lanche da tarde', '16:00'],
  ['Pré-treino', '17:00'], ['Pós-treino', '19:00'], ['Jantar', '20:00'], ['Ceia', '22:00'],
];

/** Faixa de tolerância: ±5% em energia e macros; fibras contam só o mínimo. */
function status(key: keyof Macros, value: number, target: number) {
  if (target <= 0) return 'ok';
  const r = value / target;
  if (key === 'fiber') return r >= 1 ? 'ok' : r >= 0.8 ? 'near' : 'low';
  if (r > 1.05) return 'over';
  if (r < 0.95) return r >= 0.85 ? 'near' : 'low';
  return 'ok';
}

function TargetBar({ prescribed, targets, weight }: { prescribed: Macros; targets: Macros; weight: number }) {
  return (
    <div className="no-print sticky top-[100px] z-10 -mx-4 mb-5 border-b border-slate-200 bg-slate-50/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:py-3 sm:px-6 lg:top-[44px] lg:-mx-8 lg:px-8">
      <div className="grid grid-cols-5 gap-x-2.5 sm:gap-x-5">
        {METRICS.map((m) => {
          const v = prescribed[m.key];
          const t = targets[m.key];
          const pct = t > 0 ? (v / t) * 100 : 0;
          const st = status(m.key, v, t);
          const diff = v - t;
          const stCls = st === 'ok' ? 'text-emerald-600' : st === 'over' ? 'text-red-600' : st === 'near' ? 'text-amber-600' : 'text-slate-500';
          return (
            <div key={m.key} className="min-w-0">
              <div className="flex items-baseline justify-between gap-1">
                <span className="truncate text-[10px] font-medium text-slate-500 sm:text-xs">
                  <span className="sm:hidden">{m.short}</span>
                  <span className="hidden sm:inline">{m.label}</span>
                </span>
                <span className={cx('num hidden text-[11px] font-medium sm:inline', stCls)}>
                  {st === 'ok' ? <Check className="inline h-3 w-3" /> : `${diff > 0 ? '+' : ''}${m.key === 'kcal' ? fmt0(diff) : fmt1(diff)}`}
                </span>
              </div>
              <div className="num mt-0.5 flex flex-col sm:flex-row sm:items-baseline sm:gap-1">
                <span className={cx('text-sm font-semibold tracking-tight sm:text-lg', m.color)}>{m.key === 'kcal' || v >= 100 ? fmt0(v) : fmt1(v)}</span>
                <span className="text-[10px] text-slate-400 sm:text-xs">/ {fmt0(t)}<span className="hidden sm:inline"> {m.unit}</span></span>
                {(m.key === 'protein' || m.key === 'carb' || m.key === 'fat') && (
                  <span className="ml-auto hidden text-[11px] text-slate-400 md:inline">{fmt1(v / weight)} g/kg</span>
                )}
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-200 sm:h-1.5">
                <div className={cx('h-full rounded-full transition-[width] duration-300', st === 'over' ? 'bg-red-500' : m.bar)}
                  style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MacroDonut({ m }: { m: Macros }) {
  const kp = m.protein * 4, kc = m.carb * 4, kf = m.fat * 9;
  const total = kp + kc + kf || 1;
  const data = [
    { name: 'Proteína', value: kp, color: '#3B82F6', g: m.protein },
    { name: 'Carboidrato', value: kc, color: '#F59E0B', g: m.carb },
    { name: 'Gordura', value: kf, color: '#8B5CF6', g: m.fat },
  ];
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-24 w-24 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={32} outerRadius={46} paddingAngle={2} stroke="none" isAnimationActive={false}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="num pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-semibold leading-none">{fmt0(m.kcal)}</span>
          <span className="text-[10px] text-slate-500">kcal</span>
        </div>
      </div>
      <ul className="num flex-1 space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
            <span className="flex-1 text-slate-600">{d.name}</span>
            <span className="font-semibold">{fmt0((d.value / total) * 100)}%</span>
            <span className="w-11 text-right text-xs text-slate-500">{fmt0(d.g)} g</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PrescriptionTab({ patient: p }: { patient: Patient }) {
  const { foodIndex } = useStore();
  const a = usePlanActions(p.id);
  const [customName, setCustomName] = useState('');

  const energy = useMemo(() => computeEnergy(p), [p]);
  const prescribed = useMemo(() => planMacros(p.plan, foodIndex), [p.plan, foodIndex]);
  const water = waterGoalMl(energy.weight);

  const conflictsList = useMemo(() => {
    const out: { meal: string; food: string; allergens: string }[] = [];
    p.plan.meals.forEach((m) => m.items.forEach((it) => {
      const f = foodIndex.get(it.foodId);
      const c = f ? conflicts(f, p.allergens) : [];
      if (f && c.length) out.push({ meal: m.name, food: f.name, allergens: c.map((x) => ALLERGEN_LABEL[x]).join(', ') });
    }));
    return out;
  }, [p.plan.meals, p.allergens, foodIndex]);

  const unordered = p.plan.meals.some((m, i, arr) => i > 0 && arr[i - 1].time > m.time);
  const missingPresets = MEAL_PRESETS.filter(([n]) => !p.plan.meals.some((m) => m.name === n));

  return (
    <div>
      <TargetBar prescribed={prescribed} targets={energy.targets} weight={energy.weight} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <label className="space-y-1">
                <span className="label">Título do plano</span>
                <input className="input" value={p.plan.title} onChange={(e) => a.setPlanField('title', e.target.value)} />
              </label>
              <label className="space-y-1">
                <span className="label">Início</span>
                <input type="date" className="input num" value={p.plan.startDate} onChange={(e) => a.setPlanField('startDate', e.target.value)} />
              </label>
            </div>
          </Card>

          {conflictsList.length > 0 && (
            <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>Atenção às restrições do paciente.</strong>{' '}
                {conflictsList.map((c) => `${c.food} (${c.meal}: ${c.allergens})`).join('; ')}.
              </div>
            </div>
          )}

          {unordered && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              <span className="flex items-center gap-2"><Clock className="h-4 w-4" /> Os horários das refeições estão fora de ordem.</span>
              <button className="btn-outline h-8 text-xs" onClick={a.sortMealsByTime}><ArrowUpDown className="h-3.5 w-3.5" /> Ordenar por horário</button>
            </div>
          )}

          {p.plan.meals.length === 0 ? (
            <EmptyState icon={<Utensils className="h-5 w-5" />} title="Plano ainda vazio"
              text={`Meta de ${fmt0(energy.vet)} kcal/dia. Comece pela estrutura padrão de 6 refeições ou adicione uma a uma.`}
              action={
                <button className="btn-primary" onClick={() => [MEAL_PRESETS[0], MEAL_PRESETS[1], MEAL_PRESETS[2], MEAL_PRESETS[3], MEAL_PRESETS[6], MEAL_PRESETS[7]].forEach(([n, t]) => a.addMeal(n, t))}>
                  <Plus className="h-4 w-4" /> Criar 6 refeições
                </button>
              } />
          ) : (
            p.plan.meals.map((m, i) => (
              <MealCard key={m.id} patientId={p.id} meal={m} index={i} total={p.plan.meals.length} blocked={p.allergens} />
            ))
          )}

          <Card className="p-4">
            <div className="mb-2 text-xs font-semibold text-slate-500">Adicionar refeição</div>
            <div className="flex flex-wrap gap-1.5">
              {missingPresets.map(([n, t]) => (
                <button key={n} onClick={() => a.addMeal(n, t)} className="btn-outline h-8 text-xs">
                  <Plus className="h-3.5 w-3.5" /> {n}
                </button>
              ))}
              <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (customName.trim()) { a.addMeal(customName.trim(), '15:00'); setCustomName(''); } }}>
                <input className="input h-8 w-44 text-xs" placeholder="Outra (ex.: Intra-treino)" value={customName} onChange={(e) => setCustomName(e.target.value)} />
                <button className="btn-primary h-8 text-xs" disabled={!customName.trim()}>Adicionar</button>
              </form>
            </div>
          </Card>

          <Card className="p-4">
            <label className="space-y-1">
              <span className="label">Orientações gerais do plano</span>
              <textarea className="input h-auto min-h-[80px] resize-y py-2" value={p.plan.generalNotes}
                onChange={(e) => a.setPlanField('generalNotes', e.target.value)}
                placeholder="Hidratação, temperos, comportamento alimentar, fins de semana…" />
            </label>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-[150px] xl:self-start">
          <Card className="p-4">
            <SectionTitle title="Distribuição prescrita" hint="% das calorias por macronutriente" />
            <MacroDonut m={prescribed} />
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-50 p-2 text-center text-[11px] text-slate-500">
              <div>Meta P <strong className="num block text-xs text-prot">{p.energy.macroPct.protein}%</strong></div>
              <div>Meta C <strong className="num block text-xs text-carb">{p.energy.macroPct.carb}%</strong></div>
              <div>Meta G <strong className="num block text-xs text-fat">{p.energy.macroPct.fat}%</strong></div>
            </div>
          </Card>

          <Card className="p-4">
            <SectionTitle title="Calorias por refeição" />
            <ul className="space-y-2">
              {p.plan.meals.map((m) => {
                const k = mealMacros(m, foodIndex).kcal;
                const pct = prescribed.kcal ? (k / prescribed.kcal) * 100 : 0;
                return (
                  <li key={m.id}>
                    <div className="num flex justify-between text-xs">
                      <span className="truncate text-slate-600">{m.time} · {m.name}</span>
                      <span className="font-medium">{fmt0(k)} <span className="text-slate-400">({fmt0(pct)}%)</span></span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-brand/70" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="space-y-3 p-4 text-sm">
            <div className="flex items-start gap-3">
              <Flame className="mt-0.5 h-4 w-4 text-carb" />
              <div>
                <a href={href.patient(p.id, 'energia')} className="font-medium text-slate-900 hover:text-brand">Meta de {fmt0(energy.vet)} kcal ›</a>
                <div className="text-xs text-slate-500">
                  {FORMULA_LABEL[p.energy.formula]} · TMB {fmt0(energy.bmr)} · FA {fmtFA(p.energy.activityFactor)} · {energy.adjustKcal === 0 ? 'manutenção' : `${energy.adjustKcal > 0 ? '+' : ''}${fmt0(energy.adjustKcal)} kcal`}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Droplets className="mt-0.5 h-4 w-4 text-sky-500" />
              <div>
                <div className="font-medium text-slate-900">Água: {fmtQty(water / 1000)} L/dia</div>
                <div className="text-xs text-slate-500">35 ml/kg de peso atual</div>
              </div>
            </div>
            {p.allergies.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {p.allergies.map((x) => <Badge key={x} tone="red" icon={<TriangleAlert className="h-3 w-3" />}>{x}</Badge>)}
              </div>
            )}
            <a href={href.preview(p.id)} className="btn-outline w-full"><Eye className="h-4 w-4" /> Ver como o paciente</a>
          </Card>
        </aside>
      </div>
    </div>
  );
}
