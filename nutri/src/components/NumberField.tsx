import { useEffect, useState } from 'react';
import { fmtQty } from '../lib/format';
import { cx } from './ui';

/** Campo numérico em pt-BR (aceita vírgula). undefined = vazio. */
export function NumberField({
  label, value, onChange, unit, step = 0.1, className, hint, min = 0,
}: {
  label: string;
  value: number | undefined;
  onChange: (n: number | undefined) => void;
  unit?: string;
  step?: number;
  className?: string;
  hint?: string;
  min?: number;
}) {
  const show = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? '' : fmtQty(v));
  const [text, setText] = useState(show(value));
  useEffect(() => {
    setText((t) => (t !== '' && Number(t.replace(',', '.')) === value ? t : show(value)));
  }, [value]);

  return (
    <label className={cx('block space-y-1', className)}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="label truncate">{label}</span>
        {hint && <span className="truncate text-[10px] text-slate-400">{hint}</span>}
      </span>
      <span className="relative block">
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d.,]/g, '');
            setText(t);
            if (t === '') return onChange(undefined);
            const n = Number(t.replace(',', '.'));
            if (Number.isFinite(n)) onChange(n);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const base = value ?? 0;
              onChange(Math.max(min, +(base + (e.key === 'ArrowUp' ? step : -step)).toFixed(2)));
            }
          }}
          onBlur={() => setText(show(value))}
          className={cx('input num text-right', unit ? 'pr-11' : '')}
        />
        {unit && <span className="pointer-events-none absolute right-3 top-2 text-xs text-slate-400">{unit}</span>}
      </span>
    </label>
  );
}
