const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmt0 = (n: number) => nf0.format(Math.round(n));
export const fmt1 = (n: number) => nf1.format(n);
/** Número com casas decimais apenas quando necessário (ex.: 1, 1,5). */
export const fmtQty = (n: number) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(n);

export const todayISO = () => toISO(new Date());

export function toISO(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) {
  return new Date(iso.length <= 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR', opts).replace('.', '');
}

export function daysBetween(fromISO: string, toISOStr: string) {
  const a = new Date(fromISO.slice(0, 10) + 'T12:00:00').getTime();
  const b = new Date(toISOStr.slice(0, 10) + 'T12:00:00').getTime();
  return Math.round((b - a) / 86_400_000);
}

export function ageFrom(birthISO: string, ref = new Date()) {
  const b = new Date(birthISO + 'T12:00:00');
  let age = ref.getFullYear() - b.getFullYear();
  const m = ref.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < b.getDate())) age--;
  return age;
}

export function relativeTime(iso: string, now = new Date()) {
  const diff = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (diff < 1) return 'agora';
  if (diff < 60) return `há ${diff} min`;
  const h = Math.round(diff / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function normalize(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

const PLURAL_ADJ = new Set(['média', 'médio', 'cheia', 'americano', 'drenada']);
const pluralWord = (w: string) =>
  w.endsWith('ão') ? w.slice(0, -2) + 'ões' : /[rz]$/.test(w) ? w + 'es' : w.endsWith('l') ? w.slice(0, -1) + 'is' : /s$/.test(w) ? w : w + 's';

/** "2 colher de sopa cheia" -> "2 colheres de sopa cheias". Medidas "meia unidade" ficam iguais. */
export function measureWithQty(qty: number, label: string) {
  if (qty <= 1 || label.startsWith('meia')) return `${fmtQty(qty)} ${label}`;
  const [main, paren] = label.split(' (');
  const words = main.split(' ');
  words[0] = pluralWord(words[0]);
  const last = words.length - 1;
  if (last > 0 && PLURAL_ADJ.has(words[last])) words[last] = pluralWord(words[last]);
  return `${fmtQty(qty)} ${words.join(' ')}${paren ? ` (${paren}` : ''}`;
}

/** Fator de atividade com até 3 casas (ex.: 1,375). */
export const fmtFA = (n: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(n);
