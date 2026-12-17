import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, FlaskConical, Info, Minus, Plus, Trash2, X } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, EmptyState, SectionTitle, cx } from '../../components/ui';
import { NumberField } from '../../components/NumberField';
import { useStore } from '../../store/store';
import { fmtDate, todayISO, uid } from '../../lib/format';
import { MARKERS, MARKER_INDEX, STATUS_META, examStatus, rangeLabel, type MarkerDef } from '../../lib/exams';
import type { ExamResult, ExamStatus, Patient } from '../../types';

const fmtV = (v: number, d: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d > 1 ? 2 : 0 });
const GROUPS = [...new Set(MARKERS.map((m) => m.group))];

function NewExamForm({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const { updatePatient } = useStore();
  const [date, setDate] = useState(todayISO());
  const [values, setValues] = useState<Record<string, number | undefined>>({});
  const filled = Object.values(values).filter((v) => v !== undefined).length;

  const save = () => {
    const results: ExamResult[] = Object.entries(values)
      .filter((e): e is [string, number] => e[1] !== undefined)
      .map(([markerId, value]) => ({ id: uid(), date, markerId, value }));
    updatePatient(patient.id, (p) => ({
      ...p,
      // Mesmo marcador na mesma data: o novo valor substitui o antigo
      exams: [...p.exams.filter((x) => !(x.date === date && values[x.markerId] !== undefined)), ...results],
    }));
    onClose();
  };

  return (
    <Card className="p-5">
      <SectionTitle title="Registrar resultados" hint="Preencha só os marcadores do laudo; os demais ficam em branco"
        action={<button className="icon-btn" onClick={onClose} aria-label="Fechar"><X className="h-4 w-4" /></button>} />
      <label className="mb-4 block w-44 space-y-1">
        <span className="label">Data da coleta</span>
        <input type="date" className="input num" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="space-y-4">
        {GROUPS.map((g) => (
          <div key={g}>
            <div className="mb-2 text-xs font-semibold text-slate-900">{g}</div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {MARKERS.filter((m) => m.group === g).map((m) => (
                <NumberField key={m.id} label={m.name} unit={m.unit} step={m.decimals ? 0.1 : 1} value={values[m.id]}
                  onChange={(v) => setValues((s) => ({ ...s, [m.id]: v }))} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn-primary" disabled={!filled || !date} onClick={save}>Salvar {filled ? `${filled} resultado${filled > 1 ? 's' : ''}` : ''}</button>
      </div>
    </Card>
  );
}

function MarkerChart({ m, patient }: { m: MarkerDef; patient: Patient }) {
  const data = patient.exams
    .filter((e) => e.markerId === m.id)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: fmtDate(e.date, { day: '2-digit', month: 'short', year: '2-digit' }), value: e.value }));
  const f = m.functional[patient.sex];
  const l = m.lab[patient.sex];
  const values = data.map((d) => d.value);
  const lo = Math.min(...values, f.min ?? Infinity, l.min ?? Infinity);
  const hi = Math.max(...values, f.max ?? -Infinity, l.max ?? -Infinity);
  const pad = (hi - lo) * 0.15 || 1;
  const domain: [number, number] = [Math.max(0, +(lo - pad).toFixed(2)), +(hi + pad).toFixed(2)];

  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="#F1F5F9" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <YAxis domain={domain} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={50} />
          <ReferenceArea y1={l.min ?? domain[0]} y2={l.max ?? domain[1]} fill="#F59E0B" fillOpacity={0.07} />
          <ReferenceArea y1={f.min ?? domain[0]} y2={f.max ?? domain[1]} fill="#10B981" fillOpacity={0.14} />
          <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} formatter={(v) => [`${fmtV(Number(v), m.decimals)} ${m.unit}`, m.name]} />
          <Line dataKey="value" stroke="#1F5FD6" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ExamsTab({ patient: p }: { patient: Patient }) {
  const { updatePatient } = useStore();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const rows = useMemo(() => MARKERS.map((m) => {
    const list = p.exams.filter((e) => e.markerId === m.id).sort((a, b) => b.date.localeCompare(a.date));
    const last = list[0];
    const prev = list[1];
    return { m, last, prev, status: last ? examStatus(m, p.sex, last.value) : null };
  }), [p.exams, p.sex]);

  const dates = [...new Set(p.exams.map((e) => e.date))].sort().reverse();
  const counts = rows.reduce((acc, r) => (r.status ? { ...acc, [r.status]: (acc[r.status] ?? 0) + 1 } : acc), {} as Partial<Record<ExamStatus, number>>);
  const sel = selected ? MARKER_INDEX.get(selected) : null;

  const removeDate = (d: string) => {
    if (window.confirm(`Excluir todos os resultados de ${fmtDate(d, { day: '2-digit', month: 'long', year: 'numeric' })}?`)) {
      updatePatient(p.id, (pt) => ({ ...pt, exams: pt.exams.filter((e) => e.date !== d) }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['otimo', 'atencao', 'critico'] as const).map((s) => (
            <div key={s} className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200">
              <span className={cx('h-2 w-2 rounded-full', STATUS_META[s].dot)} />
              <span className="text-slate-600">{STATUS_META[s].label}</span>
              <span className="num font-semibold">{counts[s] ?? 0}</span>
            </div>
          ))}
        </div>
        {!adding && <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Registrar exames</button>}
      </div>

      {adding && <NewExamForm patient={p} onClose={() => setAdding(false)} />}

      {p.exams.length === 0 && !adding ? (
        <EmptyState icon={<FlaskConical className="h-5 w-5" />} title="Nenhum exame registrado" text="Registre os resultados do laudo para comparar com a referência do laboratório e a faixa funcional."
          action={<button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Registrar exames</button>} />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="num w-full min-w-[820px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/60 text-left text-xs text-slate-500">
                  <tr className="[&>th]:px-4 [&>th]:py-2.5 [&>th]:font-medium">
                    <th>Marcador</th><th className="text-right">Último resultado</th><th className="text-right">Anterior</th>
                    <th>Referência laboratorial</th><th>Faixa ideal funcional</th><th>Status</th>
                  </tr>
                </thead>
                {GROUPS.map((g) => (
                  <tbody key={g} className="divide-y divide-slate-100">
                    <tr><td colSpan={6} className="bg-slate-50/40 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g}</td></tr>
                    {rows.filter((r) => r.m.group === g).map(({ m, last, prev, status }) => {
                      const delta = last && prev ? last.value - prev.value : 0;
                      const Trend = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
                      const prevStatus = prev ? examStatus(m, p.sex, prev.value) : null;
                      const rank = { otimo: 0, atencao: 1, critico: 2 } as const;
                      const better = status && prevStatus ? rank[status] < rank[prevStatus] : false;
                      const worse = status && prevStatus ? rank[status] > rank[prevStatus] : false;
                      return (
                        <tr key={m.id} onClick={() => last && setSelected(m.id === selected ? null : m.id)}
                          className={cx('[&>td]:px-4 [&>td]:py-2.5', last ? 'cursor-pointer hover:bg-slate-50' : 'text-slate-400', selected === m.id && 'bg-teal-50/60')}>
                          <td className="font-medium text-slate-900">{m.name}</td>
                          <td className="text-right">
                            {last ? (
                              <>
                                <span className="font-semibold">{fmtV(last.value, m.decimals)}</span> <span className="text-xs text-slate-500">{m.unit}</span>
                                <div className="text-[11px] text-slate-400">{fmtDate(last.date, { day: '2-digit', month: 'short', year: '2-digit' })}</div>
                              </>
                            ) : '–'}
                          </td>
                          <td className="text-right">
                            {prev ? (
                              <span className="inline-flex items-center gap-1 text-slate-600">
                                {fmtV(prev.value, m.decimals)}
                                <Trend className={cx('h-3.5 w-3.5', better ? 'text-emerald-600' : worse ? 'text-red-600' : 'text-slate-400')} />
                              </span>
                            ) : '–'}
                          </td>
                          <td className="text-slate-600">{rangeLabel(m.lab[p.sex], m.decimals)} <span className="text-xs text-slate-400">{m.unit}</span></td>
                          <td className="text-emerald-700">{rangeLabel(m.functional[p.sex], m.decimals)} <span className="text-xs text-slate-400">{m.unit}</span></td>
                          <td>{status ? <Badge tone={STATUS_META[status].tone}>{STATUS_META[status].label}</Badge> : <span className="text-xs">sem dado</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          </Card>

          {sel && (
            <Card className="p-5">
              <SectionTitle title={`${sel.name} ao longo do tempo`} hint="Faixa verde: ideal funcional · faixa amarela: referência do laboratório"
                action={<button className="icon-btn" onClick={() => setSelected(null)} aria-label="Fechar"><X className="h-4 w-4" /></button>} />
              <MarkerChart m={sel} patient={p} />
            </Card>
          )}

          <Card className="p-5">
            <SectionTitle title="Coletas registradas" />
            <ul className="divide-y divide-slate-100">
              {dates.map((d) => (
                <li key={d} className="flex items-center justify-between py-2 text-sm">
                  <span className="num">{fmtDate(d, { day: '2-digit', month: 'long', year: 'numeric' })}</span>
                  <span className="flex items-center gap-3">
                    <span className="text-xs text-slate-500">{p.exams.filter((e) => e.date === d).length} marcadores</span>
                    <button className="icon-btn hover:text-red-600" title="Excluir coleta" onClick={() => removeDate(d)}><Trash2 className="h-4 w-4" /></button>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <p className="flex items-start gap-1.5 text-xs text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Ótimo: dentro da faixa funcional. Atenção: fora da faixa funcional, mas dentro da referência do laboratório. Crítico: fora da referência do laboratório. As referências variam por método e laboratório; confira sempre o laudo.
      </p>
    </div>
  );
}
