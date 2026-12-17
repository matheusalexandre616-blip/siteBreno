import { useMemo, useState } from 'react';
import { Activity, Plus, Ruler, Trash2, Zap } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, SectionTitle, cx } from '../../components/ui';
import { NumberField } from '../../components/NumberField';
import { useStore } from '../../store/store';
import { ageFrom, fmt1, fmtDate, todayISO, uid } from '../../lib/format';
import { bmiClass } from '../../lib/energy';
import {
  PROTOCOL_INFO, PROTOCOL_LABEL, SITE_LABEL, composition, protocolSites, whrRisk,
} from '../../lib/anthropometry';
import type { Assessment, Patient, SkinfoldProtocol } from '../../types';

const PROTOCOLS: SkinfoldProtocol[] = ['pollock3', 'pollock7', 'faulkner', 'petroski', 'guedes'];
const CIRCS = [
  ['cintura', 'Cintura'], ['quadril', 'Quadril'], ['braco', 'Braço'], ['coxa', 'Coxa'], ['panturrilha', 'Panturrilha'],
] as const;
const CIRC_COLORS = ['#1F5FD6', '#8B5CF6', '#3B82F6', '#F59E0B', '#64748B'];
const tooltipStyle = { borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 };
const axis = { tick: { fontSize: 11, fill: '#64748B' }, axisLine: false, tickLine: false } as const;

function ResultRow({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <span className="text-sm text-slate-600">{label}</span>
      <span className="text-right">
        <span className={cx('num font-semibold', strong ? 'text-lg text-brand-hover' : 'text-sm text-slate-900')}>{value}</span>
        {sub && <span className="block text-[11px] text-slate-500">{sub}</span>}
      </span>
    </div>
  );
}

export function AssessmentTab({ patient: p }: { patient: Patient }) {
  const { updatePatient } = useStore();
  const sorted = useMemo(() => [...p.assessments].sort((a, b) => a.date.localeCompare(b.date)), [p.assessments]);
  const [selectedId, setSelectedId] = useState(sorted.at(-1)?.id);
  const a = sorted.find((x) => x.id === selectedId) ?? sorted.at(-1);

  const ageAt = (x: Assessment) => ageFrom(p.birthDate, new Date(x.date + 'T12:00:00'));

  /** Atualiza a avaliação e mantém o % de gordura igual ao calculado pelas dobras, quando completas. */
  const update = (patch: Partial<Assessment>) => {
    if (!a) return;
    updatePatient(p.id, (pt) => ({
      ...pt,
      assessments: pt.assessments.map((x) => {
        if (x.id !== a.id) return x;
        const next = { ...x, ...patch };
        const c = composition(next, pt.sex, ageFrom(pt.birthDate, new Date(next.date + 'T12:00:00')));
        return c.sum !== null && c.fatPct !== null ? { ...next, bodyFatPct: +c.fatPct.toFixed(1) } : next;
      }),
    }));
  };

  const addAssessment = () => {
    const last = sorted.at(-1);
    const fresh: Assessment = {
      id: uid(),
      date: todayISO(),
      weight: last?.weight ?? 70,
      height: last?.height ?? 170,
      bodyFatPct: last?.bodyFatPct ?? 0,
      protocol: last?.protocol ?? 'pollock7',
      skinfolds: {},
      circumferences: {},
    };
    updatePatient(p.id, (pt) => ({ ...pt, assessments: [...pt.assessments, fresh] }));
    setSelectedId(fresh.id);
  };

  const removeAssessment = () => {
    if (!a || sorted.length <= 1) return;
    if (!window.confirm(`Excluir a avaliação de ${fmtDate(a.date, { day: '2-digit', month: 'long', year: 'numeric' })}?`)) return;
    updatePatient(p.id, (pt) => ({ ...pt, assessments: pt.assessments.filter((x) => x.id !== a.id) }));
    setSelectedId(undefined);
  };

  const history = useMemo(() => sorted.map((x) => {
    const c = composition(x, p.sex, ageAt(x));
    return {
      id: x.id,
      date: fmtDate(x.date),
      peso: x.weight,
      gordura: c.fatPct,
      massaMagra: c.leanMass,
      massaGorda: c.fatMass,
      imc: c.bmi,
      rcq: c.whr,
      ...x.circumferences,
    };
  }), [sorted, p.sex]);

  if (!a) {
    return <button className="btn-primary" onClick={addAssessment}><Plus className="h-4 w-4" /> Primeira avaliação</button>;
  }

  const comp = composition(a, p.sex, ageAt(a));
  const sites = a.protocol ? protocolSites(a.protocol, p.sex) : [];
  const fold = (site: string, v: number | undefined) => update({ skinfolds: { ...a.skinfolds, [site]: v } });
  const circ = (k: string, v: number | undefined) => update({ circumferences: { ...a.circumferences, [k]: v } });
  const bia = (k: string, v: number | undefined) => update({ bioimpedance: { ...a.bioimpedance, [k]: v } });
  const fatShare = comp.fatPct !== null ? Math.min(100, Math.max(0, comp.fatPct)) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-1.5 overflow-x-auto pb-1">
          {sorted.map((x) => (
            <button key={x.id} onClick={() => setSelectedId(x.id)}
              className={cx('num shrink-0 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition',
                x.id === a.id ? 'bg-brand text-white ring-brand' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
              {fmtDate(x.date, { day: '2-digit', month: 'short', year: '2-digit' })}
            </button>
          ))}
        </div>
        <button className="btn-outline h-8 text-xs" onClick={removeAssessment} disabled={sorted.length <= 1}><Trash2 className="h-3.5 w-3.5" /> Excluir</button>
        <button className="btn-primary h-8 text-xs" onClick={addAssessment}><Plus className="h-3.5 w-3.5" /> Nova avaliação</button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5">
            <SectionTitle title="Dados da avaliação" hint={`${ageAt(a)} anos na data da avaliação`} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block space-y-1">
                <span className="label">Data</span>
                <input type="date" className="input num" value={a.date} onChange={(e) => e.target.value && update({ date: e.target.value })} />
              </label>
              <NumberField label="Peso" unit="kg" value={a.weight} onChange={(v) => v && update({ weight: v })} />
              <NumberField label="Altura" unit="cm" step={0.5} value={a.height} onChange={(v) => v && update({ height: v })} />
              <NumberField label="% gordura" unit="%" hint={comp.sum !== null ? 'pelas dobras' : 'manual / BIA'}
                value={a.bodyFatPct || undefined} onChange={(v) => update({ bodyFatPct: v ?? 0 })} />
            </div>
          </Card>

          <Card className="p-5">
            <SectionTitle title="Dobras cutâneas" hint="Em milímetros, média de 3 medidas do lado direito" />
            <div className="mb-3 flex flex-wrap gap-1.5">
              {PROTOCOLS.map((pr) => (
                <button key={pr} onClick={() => update({ protocol: pr })}
                  className={cx('rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition',
                    a.protocol === pr ? 'bg-teal-50 text-brand-hover ring-brand' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
                  {PROTOCOL_LABEL[pr]}
                </button>
              ))}
            </div>
            {a.protocol && <p className="mb-4 text-xs text-slate-500">{PROTOCOL_INFO[a.protocol]} Dobras usadas para {p.sex === 'F' ? 'mulheres' : 'homens'}:</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {sites.map((s) => (
                <NumberField key={s} label={SITE_LABEL[s]} unit="mm" step={0.5} value={a.skinfolds?.[s]} onChange={(v) => fold(s, v)} />
              ))}
            </div>
            {comp.missing.length > 0 && sites.length > 0 && (
              <p className="mt-3 text-xs text-amber-700">Preencha {comp.missing.map((s) => SITE_LABEL[s].toLowerCase()).join(', ')} para calcular a densidade e o % de gordura.</p>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <SectionTitle title="Circunferências" hint="Em centímetros" action={<Ruler className="h-4 w-4 text-slate-400" />} />
              <div className="grid grid-cols-2 gap-3">
                {CIRCS.map(([k, label]) => (
                  <NumberField key={k} label={label} unit="cm" step={0.5} value={a.circumferences?.[k]} onChange={(v) => circ(k, v)} />
                ))}
              </div>
            </Card>
            <Card className="p-5">
              <SectionTitle title="Bioimpedância" hint="Valores do laudo do aparelho" action={<Zap className="h-4 w-4 text-carb" />} />
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Gordura visceral" unit="nível" step={1} value={a.bioimpedance?.visceralFat} onChange={(v) => bia('visceralFat', v)} />
                <NumberField label="Água corporal" unit="%" value={a.bioimpedance?.waterPct} onChange={(v) => bia('waterPct', v)} />
                <NumberField label="TMB medida" unit="kcal" step={10} value={a.bioimpedance?.measuredBmr} onChange={(v) => bia('measuredBmr', v)} />
                <NumberField label="Idade metabólica" unit="anos" step={1} value={a.bioimpedance?.metabolicAge} onChange={(v) => bia('metabolicAge', v)} />
              </div>
            </Card>
          </div>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-[60px] xl:self-start">
          <Card className="p-5">
            <SectionTitle title="Resultados" hint="Calculados em tempo real" action={<Activity className="h-4 w-4 text-brand" />} />
            {fatShare !== null && (
              <div className="mb-3">
                <div className="flex h-3 overflow-hidden rounded-full">
                  <div className="bg-fat/80" style={{ width: `${fatShare}%` }} />
                  <div className="flex-1 bg-brand" />
                </div>
                <div className="num mt-1 flex justify-between text-[11px] text-slate-500">
                  <span>Gordura {fmt1(fatShare)}%</span><span>Massa magra {fmt1(100 - fatShare)}%</span>
                </div>
              </div>
            )}
            <div className="divide-y divide-slate-100">
              <ResultRow label="% de gordura" value={comp.fatPct !== null ? `${fmt1(comp.fatPct)}%` : '–'} strong
                sub={comp.sum !== null && a.protocol ? PROTOCOL_LABEL[a.protocol] : 'informado manualmente'} />
              <ResultRow label="Massa gorda" value={comp.fatMass !== null ? `${fmt1(comp.fatMass)} kg` : '–'} />
              <ResultRow label="Massa magra" value={comp.leanMass !== null ? `${fmt1(comp.leanMass)} kg` : '–'} />
              <ResultRow label="IMC" value={fmt1(comp.bmi)} sub={bmiClass(comp.bmi)} />
              <ResultRow label="RCQ" value={comp.whr !== null ? comp.whr.toFixed(2).replace('.', ',') : '–'}
                sub={comp.whr !== null ? whrRisk(comp.whr, p.sex) : 'informe cintura e quadril'} />
              <ResultRow label="Soma das dobras" value={comp.sum !== null ? `${fmt1(comp.sum)} mm` : '–'} />
              <ResultRow label="Densidade corporal" value={comp.density !== null ? `${comp.density.toFixed(4).replace('.', ',')} g/ml` : '–'}
                sub={a.protocol === 'faulkner' ? 'Faulkner estima o % direto' : comp.density !== null ? 'Siri: %G = 495/D − 450' : undefined} />
            </div>
            {a.bioimpedance?.visceralFat !== undefined && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone={a.bioimpedance.visceralFat >= 10 ? 'red' : 'green'}>Visceral {a.bioimpedance.visceralFat}</Badge>
                {a.bioimpedance.metabolicAge !== undefined && (
                  <Badge tone={a.bioimpedance.metabolicAge > ageAt(a) ? 'amber' : 'green'}>Idade metabólica {a.bioimpedance.metabolicAge}</Badge>
                )}
              </div>
            )}
          </Card>
        </aside>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle title="% de gordura e massas" hint="Todas as avaliações" />
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 5, right: 0, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="date" {...axis} />
                <YAxis yAxisId="kg" {...axis} unit=" kg" width={58} domain={['auto', 'auto']} />
                <YAxis yAxisId="pct" orientation="right" {...axis} unit="%" width={40} domain={['auto', 'auto']} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [n === '% Gordura' ? `${fmt1(Number(v))}%` : `${fmt1(Number(v))} kg`, n]} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Line yAxisId="kg" name="Massa magra" dataKey="massaMagra" stroke="#1F5FD6" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
                <Line yAxisId="kg" name="Massa gorda" dataKey="massaGorda" stroke="#A78BFA" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                <Line yAxisId="pct" name="% Gordura" dataKey="gordura" stroke="#8B5CF6" strokeDasharray="5 4" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle title="Circunferências" hint="Evolução em cm" />
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="date" {...axis} />
                <YAxis {...axis} unit=" cm" width={58} domain={['auto', 'auto']} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [`${fmt1(Number(v))} cm`, n]} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                {CIRCS.map(([k, label], i) => (
                  <Line key={k} name={label} dataKey={k} stroke={CIRC_COLORS[i]} strokeWidth={2} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3"><h2 className="text-sm font-semibold">Comparativo das avaliações</h2></div>
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50/60 text-left text-xs text-slate-500">
              <tr className="[&>th]:px-4 [&>th]:py-2 [&>th]:font-medium">
                <th>Data</th><th className="text-right">Peso</th><th className="text-right">IMC</th><th className="text-right">% G</th>
                <th className="text-right">M. magra</th><th className="text-right">M. gorda</th><th className="text-right">Cintura</th>
                <th className="text-right">Quadril</th><th className="text-right">RCQ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...history].reverse().map((h) => (
                <tr key={h.id} onClick={() => setSelectedId(h.id)}
                  className={cx('cursor-pointer [&>td]:px-4 [&>td]:py-2.5', h.id === a.id ? 'bg-teal-50/60' : 'hover:bg-slate-50')}>
                  <td className="font-medium">{h.date}</td>
                  <td className="text-right">{fmt1(h.peso)} kg</td>
                  <td className="text-right">{fmt1(h.imc)}</td>
                  <td className="text-right">{h.gordura !== null ? `${fmt1(h.gordura)}%` : '–'}</td>
                  <td className="text-right">{h.massaMagra !== null ? fmt1(h.massaMagra) : '–'}</td>
                  <td className="text-right">{h.massaGorda !== null ? fmt1(h.massaGorda) : '–'}</td>
                  <td className="text-right">{h.cintura ? fmt1(h.cintura) : '–'}</td>
                  <td className="text-right">{h.quadril ? fmt1(h.quadril) : '–'}</td>
                  <td className="text-right">{h.rcq !== null ? h.rcq.toFixed(2).replace('.', ',') : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
