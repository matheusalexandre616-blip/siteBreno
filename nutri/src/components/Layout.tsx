import { useState, type ReactNode } from 'react';
import { Apple, ChevronsLeft, ChevronsRight, LayoutDashboard, Menu, RotateCcw, Users, X } from 'lucide-react';
import { useStore } from '../store/store';
import { href, type Route } from '../store/router';
import { cx } from './ui';

const NAV = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: href.dashboard() },
  { key: 'patients', label: 'Pacientes', icon: Users, to: href.patients() },
  { key: 'foods', label: 'Alimentos (TACO)', icon: Apple, to: href.foods() },
] as const;

function activeKey(r: Route) {
  if (r.name === 'patient' || r.name === 'preview' || r.name === 'patients') return 'patients';
  return r.name;
}

function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 22V10l14 12V10" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-tight text-slate-900">NutriOS</span>
          <span className="block text-[11px] text-slate-500">Consultório de nutrição</span>
        </span>
      )}
    </div>
  );
}

export function Layout({ route, children }: { route: Route; children: ReactNode }) {
  const { state, setState, resetDemo } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = state.ui.sidebarCollapsed;
  const active = activeKey(route);

  const toggle = () => setState((s) => ({ ...s, ui: { ...s.ui, sidebarCollapsed: !s.ui.sidebarCollapsed } }));
  const reset = () => {
    if (window.confirm('Restaurar os dados de demonstração? As alterações feitas neste navegador serão apagadas.')) resetDemo();
  };

  const nav = (compact: boolean) => (
    <nav className="flex flex-1 flex-col gap-1">
      {NAV.map(({ key, label, icon: Icon, to }) => (
        <a
          key={key}
          href={to}
          onClick={() => setMobileOpen(false)}
          title={compact ? label : undefined}
          className={cx(
            'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition',
            active === key ? 'bg-teal-50 text-brand-hover' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            compact && 'justify-center px-0',
          )}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active === key ? 2.25 : 1.9} />
          {!compact && label}
        </a>
      ))}
    </nav>
  );

  const footer = (compact: boolean) => (
    <div className="border-t border-slate-200 pt-3">
      {!compact && (
        <div className="mb-2 px-2.5">
          <div className="truncate text-sm font-medium text-slate-900">{state.professional.name}</div>
          <div className="text-xs text-slate-500">{state.professional.council}</div>
        </div>
      )}
      <button onClick={reset} title="Restaurar demonstração" className={cx('btn-ghost w-full text-xs', compact ? 'px-0' : 'justify-start px-2.5')}>
        <RotateCcw className="h-4 w-4" />
        {!compact && 'Restaurar demonstração'}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* Barra lateral (desktop) */}
      <aside
        className={cx(
          'no-print fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200 bg-white px-3 py-4 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[68px]' : 'w-60',
        )}
      >
        <div className={cx('mb-6 flex items-center', collapsed ? 'justify-center' : 'justify-between px-1')}>
          <Logo compact={collapsed} />
        </div>
        {nav(collapsed)}
        {footer(collapsed)}
        <button
          onClick={toggle}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="absolute -right-3 top-6 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-slate-900"
        >
          {collapsed ? <ChevronsRight className="h-3.5 w-3.5" /> : <ChevronsLeft className="h-3.5 w-3.5" />}
        </button>
      </aside>

      {/* Topo (celular e tablet) */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <Logo />
        <button className="icon-btn" onClick={() => setMobileOpen(true)} aria-label="Abrir menu">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white px-3 py-4 shadow-xl">
            <div className="mb-6 flex items-center justify-between px-1">
              <Logo />
              <button className="icon-btn" onClick={() => setMobileOpen(false)} aria-label="Fechar menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav(false)}
            {footer(false)}
          </div>
        </div>
      )}

      <main className={cx('transition-[padding] duration-200', collapsed ? 'lg:pl-[68px]' : 'lg:pl-60')}>{children}</main>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
