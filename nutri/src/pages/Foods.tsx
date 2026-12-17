import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PageHeader } from '../components/Layout';
import { Badge, Card, cx } from '../components/ui';
import { useStore } from '../store/store';
import { ALLERGEN_LABEL, FOOD_GROUPS } from '../data/foods';
import { fmt0, fmt1, fmtQty, normalize } from '../lib/format';
import type { FoodGroup } from '../types';

export function Foods() {
  const { foods } = useStore();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<FoodGroup | 'all'>('all');

  const list = useMemo(() => {
    const n = normalize(q);
    return foods.filter((f) => (group === 'all' || f.group === group) && (!n || normalize(f.name).includes(n)));
  }, [foods, q, group]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader title="Base de alimentos" subtitle={`${foods.length} alimentos · valores por 100 g (TACO 4ª ed., aproximados)`} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className="input pl-9" placeholder="Buscar alimento" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['all', ...FOOD_GROUPS] as const).map((g) => (
            <button key={g} onClick={() => setGroup(g)}
              className={cx('whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition', group === g ? 'bg-brand text-white ring-brand' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>
              {g === 'all' ? 'Todos' : g}
            </button>
          ))}
        </div>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[760px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/60 text-left">
              <tr className="[&>th]:px-4 [&>th]:py-2.5 [&>th]:font-medium [&>th]:text-slate-500">
                <th>Alimento</th><th className="text-right">Kcal</th>
                <th className="text-right text-prot">Prot. (g)</th><th className="text-right text-carb">Carb. (g)</th>
                <th className="text-right text-fat">Gord. (g)</th><th className="text-right">Fibras (g)</th><th>Medidas caseiras</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((f) => (
                <tr key={f.id} className="[&>td]:px-4 [&>td]:py-2.5">
                  <td>
                    <div className="font-medium text-slate-900">{f.name}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      <span className="text-xs text-slate-500">{f.group}</span>
                      {f.source !== 'TACO' && <Badge>{f.source}</Badge>}
                      {f.allergens.map((a) => <Badge key={a} tone="red">{ALLERGEN_LABEL[a]}</Badge>)}
                    </div>
                  </td>
                  <td className="text-right font-medium">{fmt0(f.kcal)}</td>
                  <td className="text-right">{fmt1(f.protein)}</td>
                  <td className="text-right">{fmt1(f.carb)}</td>
                  <td className="text-right">{fmt1(f.fat)}</td>
                  <td className="text-right">{fmt1(f.fiber)}</td>
                  <td className="text-xs text-slate-600">{f.measures.map((m) => `${m.label} (${fmtQty(m.grams)} g)`).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
