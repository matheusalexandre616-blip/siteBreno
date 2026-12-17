import { useMemo } from 'react';
import { ArrowRight, Info, Zap } from 'lucide-react';
import { Card, SectionTitle, cx } from '../../components/ui';
import { NumberField } from '../../components/NumberField';
import { useStore } from '../../store/store';
import { ageFrom, fmt0, fmt1, fmtFA } from '../../lib/format';
import { ACTIVITY_FACTORS, FORMULA_LABEL, bmr, computeEnergy, latestAssessment } from '../../lib/energy';
import type { EnergyFormula, EnergySettings, GoalType, Patient } from '../../types';

const FORMULAS: { id: EnergyFormula; desc: string }[] = [
  { id: 'harris', desc: 'Peso, altura, idade e sexo (1919, revisada 1984). Tende a superestimar em obesos.' },
  { id: 'mifflin', desc: 'Peso, altura, idade e sexo (1990). Boa precisão em adultos, inclusive com sobrepeso.' },
  { id: 'katch', desc: 'Massa magra (370 + 21,6 × MM). Indicada quando a composição corporal é confiável.' },
  { id: 'cunningham', desc: 'Massa magra (500 + 22 × MM). Muito usada para atletas e pessoas treinadas.' },
];

const GOALS: { id: GoalType; label: string }[] = [
  { id: 'deficit', label: 'Déficit' },
  { id: 'manutencao', label: 'Manutenção' },
  { id: 'superavit', label: 'Superávit' },
];

type MacroKey = 'protein' | 'carb' | 'fat';
const MACROS: { key: MacroKey; label: string; kcalPerG: number; color: string; accent: string }[] = [
  { key: 'protein', label: 'Proteína', kcalPerG: 4, color: 'text-prot', accent: '#3B82F6' },
  { key: 'carb', label: 'Carboidrato', kcalPerG: 4, color: 'text-carb', accent: '#F59E0B' },
  { key: 'fat', label: 'Gordura', kcalPerG: 9, color: 'text-fat', accent: '#8B5CF6' },
];

/** Ajusta um macro e compensa nos outros para manter 100% (carboidrato absorve primeiro). */
function rebalance(pct: EnergySettings['macroPct'], key: MacroKey, value: number) {
  const v = Math.max(5, Math.min(80, Math.round(value)));
  const next = { ...pct, [key]: v };
  const order: MacroKey[] = key === 'carb' ? ['fat', 'protein'] : ['carb', key === 'protein' ? 'fat' : 'protein'];
  let diff = 100 - (next.protein + next.carb + next.fat);
  for (const k of order) {
    if (diff === 0) break;
    const target = Math.max(5, Math.min(80, next[k] + diff));
    diff -= target - next[k];
    next[k] = target;
  }
  if (diff !== 0) next[key] += diff;
  return next;
}

export function EnergyTab({ patient: p }: { patient: Patient }) {
  const { updatePatient } = useStore();
  const e = p.energy;
  const set = (patch: Partial<EnergySettings>) => updatePatient(p.id, (pt) => ({ ...pt, energy: { ...pt.energy, ...patch } }));

  const a = latestAssessment(p);
  const age = ageFrom(p.birthDate);
  const weight = a?.weight ?? 70;
  const lean = weight * (1 - (a?.bodyFatPct ?? 25) / 100);
  const result = useMemo(() => computeEnergy(p), [p]);
  const measured = a?.bioimpedance?.measuredBmr;

  const byFormula = FORMULAS.map((f) => ({ ...f, value: bmr(f.id, p.sex, weight, a?.height ?? 170, age, a?.bodyFatPct ?? 25) }));
  const presetFA = ACTIVITY_FACTORS.find((x) => Math.abs(x.value - e.activityFactor) < 0.001);

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <SectionTitle title="Taxa metabólica basal (TMB)"
          hint={`${p.sex === 'F' ? 'Mulher' : 'Homem'}, ${age} anos, ${fmt1(weight)} kg, ${fmt1(a?.height ?? 170)} cm, massa magra ${fmt1(lean)} kg`} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {byFormula.map((f) => (
            <button key={f.id} onClick={() => set({ formula: f.id })}
              className={cx('rounded-xl p-4 text-left ring-1 ring-inset transition',
                e.formula === f.id ? 'bg-teal-50 ring-2 ring-brand' : 'bg-white ring-slate-200 hover:bg-slate-50')}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">{FORMULA_LABEL[f.id]}</span>
                <span className={cx('h-4 w-4 rounded-full border-2', e.formula === f.id ? 'border-brand bg-brand shadow-[inset_0_0_0_2px_white]' : 'border-slate-300')} />
              </div>
              <div className="num mt-2 text-2xl font-semibold tracking-tight">{fmt0(f.value)} <span className="text-xs font-normal text-slate-500">kcal</span></div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{f.desc}</p>
            </button>
          ))}
        </div>
        {measured !== undefined && (
          <p className="mt-3 text-xs text-slate-600">
            <Zap className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-carb" /> TMB medida na bioimpedância: <strong className="num">{fmt0(measured)} kcal</strong>
            {' '}({measured > result.bmr ? '+' : ''}{fmt0(measured - result.bmr)} kcal em relação à fórmula escolhida)
          </p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle title="Fator de atividade (FA)" hint="Multiplica a TMB para chegar ao gasto energético total (GET)" />
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {ACTIVITY_FACTORS.map((f) => (
              <button key={f.value} onClick={() => set({ activityFactor: f.value })}
                className={cx('rounded-lg px-3 py-2 text-left text-xs ring-1 ring-inset transition',
                  presetFA?.value === f.value ? 'bg-teal-50 font-semibold text-brand-hover ring-brand' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
                <span className="num block text-sm">{fmtFA(f.value)}</span>{f.label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <input type="range" min={1} max={2.4} step={0.025} value={e.activityFactor}
              onChange={(ev) => set({ activityFactor: Number(ev.target.value) })} className="flex-1 accent-[#0D9488]" aria-label="Fator de atividade" />
            <NumberField label="FA" value={e.activityFactor} step={0.025} onChange={(v) => v && v >= 1 && v <= 2.5 && set({ activityFactor: v })} className="w-24" />
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Meta" hint="Ajuste sobre o GET" />
          <div className="mb-4 flex rounded-lg bg-slate-100 p-0.5 text-sm font-medium">
            {GOALS.map((g) => (
              <button key={g.id} onClick={() => set({ goal: g.id })}
                className={cx('flex-1 rounded-md py-1.5 transition', e.goal === g.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>{g.label}</button>
            ))}
          </div>
          {e.goal !== 'manutencao' ? (
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex rounded-lg ring-1 ring-slate-200">
                {(['kcal', 'pct'] as const).map((m) => (
                  <button key={m} onClick={() => set({ adjustMode: m, adjustValue: m === 'pct' ? 15 : 400 })}
                    className={cx('h-9 px-3 text-xs font-medium first:rounded-l-lg last:rounded-r-lg', e.adjustMode === m ? 'bg-brand text-white' : 'text-slate-600')}>
                    {m === 'kcal' ? 'kcal' : '%'}
                  </button>
                ))}
              </div>
              <NumberField label={e.goal === 'deficit' ? 'Reduzir' : 'Acrescentar'} unit={e.adjustMode === 'kcal' ? 'kcal' : '%'}
                step={e.adjustMode === 'kcal' ? 50 : 1} value={e.adjustValue} onChange={(v) => set({ adjustValue: v ?? 0 })} className="w-36" />
              <div className="flex gap-1.5 pb-0.5">
                {(e.adjustMode === 'kcal' ? [250, 500, 750] : [10, 15, 20]).map((v) => (
                  <button key={v} onClick={() => set({ adjustValue: v })} className="btn-outline h-8 px-2.5 text-xs">{v}{e.adjustMode === 'pct' ? '%' : ''}</button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Sem ajuste: o VET é igual ao GET.</p>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <div className="num flex flex-wrap items-center justify-center gap-x-4 gap-y-3 text-center sm:justify-between">
          <div><div className="label">TMB</div><div className="text-2xl font-semibold">{fmt0(result.bmr)}</div><div className="text-xs text-slate-500">{FORMULA_LABEL[e.formula]}</div></div>
          <ArrowRight className="h-4 w-4 text-slate-300" />
          <div><div className="label">× FA {fmtFA(e.activityFactor)}</div><div className="text-2xl font-semibold">{fmt0(result.get)}</div><div className="text-xs text-slate-500">GET</div></div>
          <ArrowRight className="h-4 w-4 text-slate-300" />
          <div><div className="label">Ajuste</div>
            <div className={cx('text-2xl font-semibold', result.adjustKcal < 0 ? 'text-red-600' : result.adjustKcal > 0 ? 'text-emerald-600' : '')}>
              {result.adjustKcal > 0 ? '+' : ''}{fmt0(result.adjustKcal)}
            </div><div className="text-xs text-slate-500">kcal/dia</div></div>
          <ArrowRight className="h-4 w-4 text-slate-300" />
          <div className="rounded-xl bg-brand px-5 py-2 text-white"><div className="text-[11px] font-semibold uppercase tracking-wider opacity-80">VET</div>
            <div className="text-3xl font-semibold">{fmt0(result.vet)}</div><div className="text-xs opacity-80">{fmt1(result.vet / weight)} kcal/kg</div></div>
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle title="Distribuição de macronutrientes" hint="Arraste: o carboidrato compensa para fechar 100%" />
        <div className="space-y-5">
          {MACROS.map((m) => {
            const pct = e.macroPct[m.key];
            const kcal = (result.vet * pct) / 100;
            const g = kcal / m.kcalPerG;
            return (
              <div key={m.key} className="grid items-center gap-3 sm:grid-cols-[120px_minmax(0,1fr)_auto]">
                <div className={cx('text-sm font-semibold', m.color)}>{m.label}</div>
                <input type="range" min={5} max={80} value={pct} style={{ accentColor: m.accent }}
                  onChange={(ev) => set({ macroPct: rebalance(e.macroPct, m.key, Number(ev.target.value)) })} aria-label={m.label} />
                <div className="num grid grid-cols-4 gap-3 text-right text-sm">
                  <div><div className="text-[10px] text-slate-400">%</div><div className="font-semibold">{pct}%</div></div>
                  <div><div className="text-[10px] text-slate-400">kcal</div><div>{fmt0(kcal)}</div></div>
                  <div><div className="text-[10px] text-slate-400">gramas</div><div>{fmt0(g)} g</div></div>
                  <div>
                    <div className="text-[10px] text-slate-400">g/kg</div>
                    <input inputMode="decimal" key={`${m.key}-${pct}`} defaultValue={fmt1(g / weight)}
                      onBlur={(ev) => {
                        const n = Number(ev.target.value.replace(',', '.'));
                        if (n > 0) set({ macroPct: rebalance(e.macroPct, m.key, ((n * weight * m.kcalPerG) / result.vet) * 100) });
                      }}
                      onKeyDown={(ev) => ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()}
                      className="num w-12 rounded border border-slate-200 px-1 text-right text-sm focus:border-brand focus:outline-none" aria-label={`${m.label} em g/kg`} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex h-3 overflow-hidden rounded-full">
          {MACROS.map((m) => <div key={m.key} style={{ width: `${e.macroPct[m.key]}%`, background: m.accent }} />)}
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> As metas daqui alimentam a barra Meta x Prescrito da prescrição e a visão do paciente. Fibras: 14 g a cada 1.000 kcal (mínimo 25 g).
        </p>
      </Card>
    </div>
  );
}
