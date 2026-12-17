import { memo, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Repeat, StickyNote, Trash2, TriangleAlert, X } from 'lucide-react';
import { useStore, usePlanActions } from '../../store/store';
import { fmt0, fmt1, fmtQty } from '../../lib/format';
import {
  conflicts, equivalentGrams, householdLabel, itemGrams, itemMacros, macrosFor, mealMacros, suggestSubstitutes,
} from '../../lib/nutrition';
import { ALLERGEN_LABEL } from '../../data/foods';
import { cx } from '../../components/ui';
import { FoodSearch } from './FoodSearch';
import type { Allergen, Meal, MealItem } from '../../types';

/** Campo numérico que aceita vírgula e não perde o que está sendo digitado. */
function QtyInput({ value, onChange, step }: { value: number; onChange: (n: number) => void; step: number }) {
  const [text, setText] = useState(fmtQty(value));
  useEffect(() => {
    setText((t) => (Number(t.replace(',', '.')) === value ? t : fmtQty(value)));
  }, [value]);
  return (
    <input
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d.,]/g, '');
        setText(t);
        const n = Number(t.replace(',', '.'));
        if (t !== '' && Number.isFinite(n)) onChange(n);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const n = Math.max(0, +(value + (e.key === 'ArrowUp' ? step : -step)).toFixed(2));
          onChange(n);
        }
      }}
      onBlur={() => setText(fmtQty(value))}
      className="input num h-8 w-16 px-2 text-right"
      aria-label="Quantidade"
    />
  );
}

const ItemRow = memo(function ItemRow({ patientId, mealId, item, blocked }: { patientId: string; mealId: string; item: MealItem; blocked: Allergen[] }) {
  const { foodIndex, foods } = useStore();
  const actions = usePlanActions(patientId);
  const [subsOpen, setSubsOpen] = useState(false);
  const food = foodIndex.get(item.foodId);
  if (!food) return null;

  const grams = itemGrams(item, food);
  const m = itemMacros(item, foodIndex);
  const bad = conflicts(food, blocked);

  const changeUnit = (unit: string) => {
    if (unit === 'g') return actions.updateItem(mealId, item.id, { unit, quantity: Math.round(grams) });
    const measure = food.measures.find((x) => x.id === unit)!;
    const qty = Math.max(0.5, Math.round((grams / measure.grams) * 2) / 2);
    actions.updateItem(mealId, item.id, { unit, quantity: qty });
  };

  const suggestions = suggestSubstitutes(food, foods, item.substitutes, blocked);

  return (
    <>
      <tr className={cx('group', bad.length > 0 && 'bg-red-50/40')}>
        <td className="py-2 pl-4 pr-2">
          <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
            <span className="truncate">{food.name}</span>
            {bad.length > 0 && (
              <span title={`Contém ${bad.map((b) => ALLERGEN_LABEL[b]).join(', ')}`} className="inline-flex shrink-0 items-center gap-0.5 rounded bg-red-100 px-1 text-[10px] font-semibold text-red-700">
                <TriangleAlert className="h-3 w-3" /> {bad.map((b) => ALLERGEN_LABEL[b]).join(', ')}
              </span>
            )}
          </div>
          {item.unit !== 'g' && <div className="num text-[11px] text-slate-500">{fmtQty(Math.round(grams))} g</div>}
        </td>
        <td className="px-1 py-2">
          <div className="flex items-center gap-1">
            <QtyInput value={item.quantity} step={item.unit === 'g' ? 5 : 0.5} onChange={(n) => actions.updateItem(mealId, item.id, { quantity: n })} />
            <select value={item.unit} onChange={(e) => changeUnit(e.target.value)} className="input h-8 w-28 truncate px-2 text-xs sm:w-36" aria-label="Medida">
              {food.measures.map((ms) => <option key={ms.id} value={ms.id}>{ms.label} ({fmtQty(ms.grams)} g)</option>)}
              <option value="g">gramas</option>
            </select>
          </div>
        </td>
        <td className="num px-2 py-2 text-right text-sm font-semibold text-slate-900">{fmt0(m.kcal)}</td>
        <td className="num hidden px-2 py-2 text-right text-sm text-prot sm:table-cell">{fmt1(m.protein)}</td>
        <td className="num hidden px-2 py-2 text-right text-sm text-carb sm:table-cell">{fmt1(m.carb)}</td>
        <td className="num hidden px-2 py-2 text-right text-sm text-fat sm:table-cell">{fmt1(m.fat)}</td>
        <td className="py-2 pl-1 pr-3">
          <div className="flex justify-end gap-0.5">
            <button onClick={() => setSubsOpen((o) => !o)} title="Substituições"
              className={cx('icon-btn relative', (subsOpen || item.substitutes.length > 0) && 'text-brand')}>
              <Repeat className="h-4 w-4" />
              {item.substitutes.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
                  {item.substitutes.length}
                </span>
              )}
            </button>
            <button onClick={() => actions.removeItem(mealId, item.id)} title="Remover" className="icon-btn hover:text-red-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </td>
      </tr>
      {subsOpen && (
        <tr>
          <td colSpan={7} className="px-4 pb-3">
            <div className="rounded-lg border border-teal-100 bg-teal-50/40 p-3">
              <div className="mb-2 flex items-center justify-between">
                <div className="text-xs font-semibold text-teal-800">
                  Substituições de {food.name.split(',')[0]} · equivalência por {fmt0(m.kcal)} kcal
                </div>
                <button className="icon-btn h-6 w-6" onClick={() => setSubsOpen(false)} aria-label="Fechar"><X className="h-3.5 w-3.5" /></button>
              </div>
              {item.substitutes.length > 0 && (
                <ul className="mb-2 divide-y divide-teal-100/70 rounded-md bg-white ring-1 ring-teal-100">
                  {item.substitutes.map((sid) => {
                    const s = foodIndex.get(sid);
                    if (!s) return null;
                    const g = equivalentGrams(m.kcal, s);
                    const sm = macrosFor(s, g);
                    const house = householdLabel(s, g);
                    const sBad = conflicts(s, blocked);
                    return (
                      <li key={sid} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-xs">
                        <span className="min-w-0 flex-1 font-medium text-slate-800">
                          {s.name}
                          {sBad.length > 0 && <span className="ml-1 text-red-600">({sBad.map((b) => ALLERGEN_LABEL[b]).join(', ')})</span>}
                        </span>
                        <span className="num text-slate-600">{house ? `${house} · ` : ''}{fmtQty(g)} g</span>
                        <span className="num whitespace-nowrap text-right text-slate-500">
                          {fmt0(sm.kcal)} kcal · <span className="text-prot">P {fmt1(sm.protein)}</span> · <span className="text-carb">C {fmt1(sm.carb)}</span> · <span className="text-fat">G {fmt1(sm.fat)}</span>
                        </span>
                        <button className="icon-btn h-6 w-6 hover:text-red-600" onClick={() => actions.removeSubstitute(mealId, item.id, sid)} aria-label="Remover substituição">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {suggestions.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Sugestões do mesmo grupo:</span>
                  {suggestions.map((s) => (
                    <button key={s.id} onClick={() => actions.addSubstitute(mealId, item.id, s.id)}
                      className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50">
                      + {s.name.split(',')[0]} <span className="num text-slate-400">{fmtQty(equivalentGrams(m.kcal, s))} g</span>
                    </button>
                  ))}
                </div>
              )}
              <FoodSearch compact blocked={blocked} exclude={[food.id, ...item.substitutes]} placeholder="Buscar outro substituto"
                onPick={(f) => actions.addSubstitute(mealId, item.id, f.id)} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
});

export function MealCard({
  patientId, meal, index, total, blocked,
}: { patientId: string; meal: Meal; index: number; total: number; blocked: Allergen[] }) {
  const { foodIndex } = useStore();
  const a = usePlanActions(patientId);
  const [notesOpen, setNotesOpen] = useState(!!meal.notes);
  const totals = mealMacros(meal, foodIndex);

  const remove = () => {
    if (meal.items.length === 0 || window.confirm(`Remover a refeição "${meal.name}" e seus ${meal.items.length} alimentos?`)) a.removeMeal(meal.id);
  };

  return (
    <section className="card">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <input type="time" value={meal.time} onChange={(e) => a.updateMeal(meal.id, { time: e.target.value })}
          className="input num h-8 w-[104px] px-2 text-sm font-semibold" aria-label="Horário" />
        <input value={meal.name} onChange={(e) => a.updateMeal(meal.id, { name: e.target.value })}
          className="h-8 min-w-0 flex-1 rounded-md border border-transparent px-2 text-[15px] font-semibold text-slate-900 hover:border-slate-200 focus:border-brand focus:outline-none"
          aria-label="Nome da refeição" />
        <div className="num flex items-center gap-2 text-xs">
          <span className="rounded-md bg-slate-900 px-2 py-1 font-semibold text-white">{fmt0(totals.kcal)} kcal</span>
          <span className="hidden text-prot sm:inline">P {fmt0(totals.protein)}g</span>
          <span className="hidden text-carb sm:inline">C {fmt0(totals.carb)}g</span>
          <span className="hidden text-fat sm:inline">G {fmt0(totals.fat)}g</span>
        </div>
        <div className="flex items-center">
          <button className={cx('icon-btn', notesOpen && 'text-brand')} onClick={() => setNotesOpen((o) => !o)} title="Observações"><StickyNote className="h-4 w-4" /></button>
          <button className="icon-btn" onClick={() => a.moveMeal(meal.id, -1)} disabled={index === 0} title="Subir"><ArrowUp className="h-4 w-4" /></button>
          <button className="icon-btn" onClick={() => a.moveMeal(meal.id, 1)} disabled={index === total - 1} title="Descer"><ArrowDown className="h-4 w-4" /></button>
          <button className="icon-btn" onClick={() => a.duplicateMeal(meal.id)} title="Duplicar refeição"><Copy className="h-4 w-4" /></button>
          <button className="icon-btn hover:text-red-600" onClick={remove} title="Remover refeição"><Trash2 className="h-4 w-4" /></button>
        </div>
      </header>

      {meal.items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] sm:min-w-[560px]">
            <thead>
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 [&>th]:pb-1 [&>th]:pt-2.5">
                <th className="pl-4 text-left">Alimento</th>
                <th className="px-1 text-left">Quantidade</th>
                <th className="px-2 text-right">Kcal</th>
                <th className="hidden px-2 text-right sm:table-cell">P (g)</th>
                <th className="hidden px-2 text-right sm:table-cell">C (g)</th>
                <th className="hidden px-2 text-right sm:table-cell">G (g)</th>
                <th className="pr-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meal.items.map((it) => <ItemRow key={it.id} patientId={patientId} mealId={meal.id} item={it} blocked={blocked} />)}
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-3 px-4 py-3">
        <FoodSearch blocked={blocked} onPick={(f) => a.addItem(meal.id, f)} />
        {notesOpen && (
          <textarea value={meal.notes} onChange={(e) => a.updateMeal(meal.id, { notes: e.target.value })} rows={2}
            placeholder="Observações da refeição: modo de preparo, dicas, temperos…"
            className="input h-auto min-h-[64px] resize-y py-2" />
        )}
      </div>
    </section>
  );
}
