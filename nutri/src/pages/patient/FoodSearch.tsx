import { useMemo, useRef, useState } from 'react';
import { Plus, Search, TriangleAlert } from 'lucide-react';
import { useStore } from '../../store/store';
import { fmt0, fmt1, normalize } from '../../lib/format';
import { conflicts } from '../../lib/nutrition';
import { ALLERGEN_LABEL } from '../../data/foods';
import { cx } from '../../components/ui';
import type { Allergen, Food } from '../../types';

const NONE: string[] = [];

/** Busca instantânea na base de alimentos (sem acento, por qualquer palavra). */
export function useFoodSearch(query: string, limit = 8, exclude: string[] = NONE) {
  const { foods } = useStore();
  return useMemo(() => {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return foods
      .map((f) => {
        const n = normalize(f.name);
        if (!terms.every((t) => n.includes(t))) return null;
        const score = (n.startsWith(terms[0]) ? 0 : 1) + n.length / 100;
        return { f, score };
      })
      .filter((x): x is { f: Food; score: number } => !!x && !exclude.includes(x.f.id))
      .sort((a, b) => a.score - b.score)
      .slice(0, limit)
      .map((x) => x.f);
  }, [foods, query, limit, exclude]);
}

export function FoodSearch({
  onPick, blocked, placeholder = 'Adicionar alimento: digite para buscar (ex.: arroz, frango, aveia)', exclude = NONE, compact,
}: {
  onPick: (f: Food) => void;
  blocked: Allergen[];
  placeholder?: string;
  exclude?: string[];
  compact?: boolean;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useFoodSearch(q, 8, exclude);

  const pick = (f: Food) => {
    onPick(f);
    setQ('');
    setHi(0);
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <Search className={cx('pointer-events-none absolute left-3 text-slate-400', compact ? 'top-2 h-3.5 w-3.5' : 'top-2.5 h-4 w-4')} />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === 'Enter' && results[hi]) { e.preventDefault(); pick(results[hi]); }
          else if (e.key === 'Escape') { setQ(''); setOpen(false); }
        }}
        placeholder={placeholder}
        className={cx('input border-dashed bg-slate-50/50 hover:bg-white focus:bg-white', compact ? 'h-8 pl-8 text-xs' : 'pl-9')}
      />
      {open && q && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {results.length === 0 ? (
            <div className="px-3 py-3 text-sm text-slate-500">Nenhum alimento encontrado para “{q}”.</div>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((f, i) => {
                const bad = conflicts(f, blocked);
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHi(i)}
                      onClick={() => pick(f)}
                      className={cx('flex w-full items-center gap-3 px-3 py-2 text-left', i === hi ? 'bg-teal-50' : 'hover:bg-slate-50')}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-900">
                          {f.name}
                          {bad.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-red-50 px-1 text-[10px] font-semibold text-red-600">
                              <TriangleAlert className="h-3 w-3" /> {bad.map((b) => ALLERGEN_LABEL[b]).join(', ')}
                            </span>
                          )}
                        </div>
                        <div className="num text-xs text-slate-500">
                          100 g: {fmt0(f.kcal)} kcal ·{' '}
                          <span className="text-prot">P {fmt1(f.protein)}</span> ·{' '}
                          <span className="text-carb">C {fmt1(f.carb)}</span> ·{' '}
                          <span className="text-fat">G {fmt1(f.fat)}</span>
                        </div>
                      </div>
                      <Plus className="h-4 w-4 shrink-0 text-brand" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500">↑ ↓ para navegar · Enter para adicionar · Esc para limpar</div>
        </div>
      )}
    </div>
  );
}
