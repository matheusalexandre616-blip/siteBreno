import { useMemo, useState } from 'react';
import { ArrowLeft, Droplets, Pill, Printer, Send, ShoppingCart, Sparkles } from 'lucide-react';
import { usePatient, useStore } from '../../store/store';
import { href } from '../../store/router';
import { fmt0, fmtDate, fmtQty, measureWithQty } from '../../lib/format';
import { computeEnergy, waterGoalMl } from '../../lib/energy';
import { equivalentGrams, householdLabel, itemGrams, itemMacros, mealMacros } from '../../lib/nutrition';
import { whatsappPlanLink } from '../../lib/share';
import { FOOD_GROUPS } from '../../data/foods';
import { cx } from '../../components/ui';
import type { Food, FoodGroup } from '../../types';

function qtyLabel(grams: number) {
  return grams >= 1000 ? `${fmtQty(Math.round(grams / 100) / 10)} kg` : `${fmtQty(Math.round(grams / 10) * 10 || Math.round(grams))} g`;
}

export function PatientPreview({ id }: { id: string }) {
  const p = usePatient(id);
  const { foodIndex, state } = useStore();
  const [showKcal, setShowKcal] = useState(true);
  const [days, setDays] = useState(7);

  const shopping = useMemo(() => {
    if (!p) return [];
    const totals = new Map<string, number>();
    p.plan.meals.forEach((m) => m.items.forEach((it) => {
      const f = foodIndex.get(it.foodId);
      if (f) totals.set(f.id, (totals.get(f.id) ?? 0) + itemGrams(it, f));
    }));
    const byGroup = new Map<FoodGroup, { food: Food; grams: number }[]>();
    totals.forEach((g, fid) => {
      const food = foodIndex.get(fid)!;
      byGroup.set(food.group, [...(byGroup.get(food.group) ?? []), { food, grams: g * days }]);
    });
    return FOOD_GROUPS.filter((g) => byGroup.has(g)).map((g) => ({
      group: g,
      items: byGroup.get(g)!.sort((a, b) => a.food.name.localeCompare(b.food.name)),
    }));
  }, [p, foodIndex, days]);

  if (!p) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        Paciente não encontrado. <a className="text-brand underline" href={href.patients()}>Voltar</a>
      </div>
    );
  }

  const energy = computeEnergy(p);
  const water = waterGoalMl(energy.weight);
  const first = p.name.split(' ')[0];
  const pro = state.professional;

  return (
    <div className="min-h-screen bg-slate-100 pb-10 print:bg-white print:pb-0">
      <div className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-4 py-2.5">
          <a href={href.patient(p.id, 'prescricao')} className="btn-ghost -ml-2"><ArrowLeft className="h-4 w-4" /> Voltar à prescrição</a>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={showKcal} onChange={(e) => setShowKcal(e.target.checked)} className="accent-[#0D9488]" />
              Mostrar calorias
            </label>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="input h-8 w-auto text-xs" aria-label="Período da lista de compras">
              <option value={7}>Compras: 7 dias</option>
              <option value={15}>Compras: 15 dias</option>
              <option value={30}>Compras: 30 dias</option>
            </select>
            {p.phone && (
              <a href={whatsappPlanLink(p, foodIndex, pro)} target="_blank" rel="noreferrer" className="btn-outline h-8 text-xs"><Send className="h-3.5 w-3.5" /> WhatsApp</a>
            )}
            <button onClick={() => window.print()} className="btn-primary h-8 text-xs"><Printer className="h-3.5 w-3.5" /> Imprimir / salvar PDF</button>
          </div>
        </div>
      </div>

      <article className="print-sheet mx-auto mt-4 max-w-3xl bg-white px-5 py-7 shadow-card sm:mt-6 sm:rounded-2xl sm:px-10 sm:py-10">
        {/* Cabeçalho */}
        <header className="flex flex-col-reverse gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-brand-hover">
              <Sparkles className="h-3 w-3" /> Plano alimentar
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Olá, {first}!</h1>
            <p className="mt-1 text-sm text-slate-600">{p.plan.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">Válido a partir de {fmtDate(p.plan.startDate, { day: '2-digit', month: 'long', year: 'numeric' })}</p>
          </div>
          <div className="text-xs text-slate-500 sm:text-right">
            <div className="text-sm font-semibold text-slate-900">{pro.name}</div>
            <div>Nutricionista · {pro.council}</div>
          </div>
        </header>

        {/* Metas */}
        <section className="avoid-break mt-6">
          <h2 className="label mb-3">Suas metas diárias</h2>
          <div className={cx('num grid gap-2', showKcal ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4')}>
            {showKcal && <Goal label="Energia" value={fmt0(energy.vet)} unit="kcal" cls="bg-teal-50 text-brand-hover" />}
            <Goal label="Proteína" value={fmt0(energy.targets.protein)} unit="g" cls="bg-blue-50 text-blue-700" />
            <Goal label="Carboidrato" value={fmt0(energy.targets.carb)} unit="g" cls="bg-amber-50 text-amber-700" />
            <Goal label="Gordura" value={fmt0(energy.targets.fat)} unit="g" cls="bg-violet-50 text-violet-700" />
            <Goal label="Água" value={fmtQty(water / 1000)} unit="L" cls="bg-sky-50 text-sky-700" icon={<Droplets className="h-3.5 w-3.5" />} />
          </div>
        </section>

        {/* Refeições */}
        <section className="mt-8">
          <h2 className="label mb-3">Suas refeições</h2>
          <div className="space-y-4">
            {p.plan.meals.map((m) => {
              const mm = mealMacros(m, foodIndex);
              return (
                <div key={m.id} className="avoid-break overflow-hidden rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5">
                    <div className="flex items-baseline gap-3">
                      <span className="num rounded-md bg-brand px-2 py-0.5 text-xs font-semibold text-white">{m.time}</span>
                      <h3 className="text-[15px] font-semibold text-slate-900">{m.name}</h3>
                    </div>
                    {showKcal && <span className="num text-xs text-slate-500">{fmt0(mm.kcal)} kcal</span>}
                  </div>
                  <ul className="divide-y divide-slate-100 px-4">
                    {m.items.map((it) => {
                      const f = foodIndex.get(it.foodId);
                      if (!f) return null;
                      const g = itemGrams(it, f);
                      const measure = it.unit === 'g' ? null : f.measures.find((x) => x.id === it.unit);
                      const kcal = itemMacros(it, foodIndex).kcal;
                      return (
                        <li key={it.id} className="py-2.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-sm text-slate-900">
                              <span className="font-medium">{measure ? measureWithQty(it.quantity, measure.label) : `${fmtQty(Math.round(g))} g`}</span>
                              <span className="text-slate-600"> de {f.name.toLowerCase()}</span>
                            </span>
                            {measure && <span className="num shrink-0 text-xs text-slate-400">{fmtQty(Math.round(g))} g</span>}
                          </div>
                          {it.substitutes.length > 0 && (
                            <div className="mt-1 text-xs text-slate-500">
                              <span className="font-semibold text-brand-hover">Pode trocar por: </span>
                              {it.substitutes.map((sid) => {
                                const s = foodIndex.get(sid);
                                if (!s) return null;
                                const sg = equivalentGrams(kcal, s);
                                const house = householdLabel(s, sg);
                                return `${s.name.toLowerCase()} (${house ? `${house}, ` : ''}${fmtQty(sg)} g)`;
                              }).filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {m.notes && <p className="border-t border-slate-100 bg-amber-50/50 px-4 py-2 text-xs text-slate-700">💡 {m.notes}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {p.plan.generalNotes && (
          <section className="avoid-break mt-8 rounded-xl bg-teal-50/60 px-5 py-4">
            <h2 className="label mb-1.5 text-brand-hover">Orientações gerais</h2>
            <p className="whitespace-pre-line text-sm text-slate-700">{p.plan.generalNotes}</p>
          </section>
        )}

        {p.supplements.length > 0 && (
          <section className="avoid-break mt-8">
            <h2 className="label mb-3 flex items-center gap-1.5"><Pill className="h-3.5 w-3.5" /> Suplementação</h2>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr className="[&>th]:px-4 [&>th]:py-2 [&>th]:font-medium"><th>Suplemento</th><th>Dose</th><th>Quando</th><th className="hidden sm:table-cell">Duração</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {p.supplements.map((s) => (
                    <tr key={s.id} className="align-top [&>td]:px-4 [&>td]:py-2.5">
                      <td><div className="font-medium text-slate-900">{s.substance}{s.kind === 'manipulado' && <span className="ml-1.5 rounded bg-violet-50 px-1 text-[10px] font-semibold text-violet-700">manipulado</span>}</div>{s.notes && <div className="text-xs text-slate-500">{s.notes}</div>}</td>
                      <td className="num whitespace-nowrap">{fmtQty(s.dose)} {s.unit}</td>
                      <td className="text-slate-700">{s.schedule}<div className="text-xs text-slate-500 sm:hidden">{s.duration}</div></td>
                      <td className="hidden text-slate-700 sm:table-cell">{s.duration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {shopping.length > 0 && (
          <section className="page-break mt-8">
            <h2 className="label mb-3 flex items-center gap-1.5"><ShoppingCart className="h-3.5 w-3.5" /> Lista de compras · {days} dias</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {shopping.map(({ group, items }) => (
                <div key={group} className="avoid-break">
                  <h3 className="mb-1.5 text-xs font-semibold text-slate-900">{group}</h3>
                  <ul className="space-y-1">
                    {items.map(({ food, grams }) => (
                      <li key={food.id} className="flex items-center gap-2 text-sm">
                        <span className="h-3.5 w-3.5 shrink-0 rounded border border-slate-300" />
                        <span className="flex-1 text-slate-700">{food.name}</span>
                        <span className="num text-xs font-medium text-slate-500">{qtyLabel(grams)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-slate-400">Quantidades em peso pronto para consumo; alimentos cozidos rendem mais que o peso cru.</p>
          </section>
        )}

        <footer className="mt-10 border-t border-slate-200 pt-4 text-center text-[11px] text-slate-400">
          {pro.name} · Nutricionista · {pro.council} · Plano individual: não compartilhe nem use sem orientação.
        </footer>
      </article>
    </div>
  );
}

function Goal({ label, value, unit, cls, icon }: { label: string; value: string; unit: string; cls: string; icon?: React.ReactNode }) {
  return (
    <div className={cx('rounded-xl px-3 py-2.5', cls)}>
      <div className="flex items-center gap-1 text-[11px] font-medium opacity-80">{icon}{label}</div>
      <div className="mt-0.5 text-xl font-semibold tracking-tight">{value} <span className="text-xs font-medium opacity-70">{unit}</span></div>
    </div>
  );
}
