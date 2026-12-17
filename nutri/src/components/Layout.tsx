import { useState, type ReactNode } from 'react';
import { Apple, ArrowLeft, ChevronsLeft, ChevronsRight, LayoutDashboard, Menu, RotateCcw, Users, X } from 'lucide-react';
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

// Marca no padrão do portal Corpus Connect: logo da clínica + selo do módulo
function Logo({ compact, dark = true }: { compact?: boolean; dark?: boolean }) {
  if (compact) return <img src="/clinica/img/icone.svg" alt="Clínica Corpus" className="h-9 w-9 rounded-xl" />;
  return (
    <div className="leading-tight">
      <img src={dark ? '/clinica/img/logo-corpus-branca.svg' : '/clinica/img/logo-corpus.svg'} alt="Clínica Corpus" className="h-10 w-auto" />
      {dark && <span className="tag-bege mt-3 block">NutriOS · Consultório</span>}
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
            'flex h-10 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium transition',
            active === key ? 'bg-white/[.12] font-semibold text-white shadow-[inset_3px_0_0_#E2C59A]' : 'text-white/70 hover:bg-white/[.07] hover:text-white',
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
    <div className="mt-3 border-t border-white/[.12] pt-3">
      {!compact && (
        <div className="mb-2 px-3">
          <div className="truncate text-sm font-semibold text-white">{state.professional.name}</div>
          <div className="text-xs text-white/55">{state.professional.council}</div>
        </div>
      )}
      <a href="/clinica/profissional/dashboard/" title="Voltar ao portal Corpus"
        className={cx('btn w-full text-xs text-white/75 hover:bg-white/[.08] hover:text-white', compact ? 'px-0' : 'justify-start px-3')}>
        <ArrowLeft className="h-4 w-4" />
        {!compact && 'Voltar ao portal Corpus'}
      </a>
      <button onClick={reset} title="Restaurar demonstração" className={cx('btn w-full text-xs text-white/60 hover:bg-white/[.08] hover:text-white', compact ? 'px-0' : 'justify-start px-3')}>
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
          'no-print fixed inset-y-0 left-0 z-30 hidden flex-col bg-gradient-to-b from-corpus-esc2 to-corpus-esc3 px-3 py-5 text-white transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <div className={cx('mb-7 flex items-center', collapsed ? 'justify-center' : 'justify-between px-2')}>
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
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-corpus-fundo/85 px-4 backdrop-blur lg:hidden">
        <Logo dark={false} />
        <button className="icon-btn" onClick={() => setMobileOpen(true)} aria-label="Abrir menu">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-corpus-esc3/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-gradient-to-b from-corpus-esc2 to-corpus-esc3 px-3 py-5 text-white shadow-xl">
            <div className="mb-7 flex items-center justify-between px-2">
              <Logo />
              <button className="icon-btn text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setMobileOpen(false)} aria-label="Fechar menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav(false)}
            {footer(false)}
          </div>
        </div>
      )}

      <main className={cx('transition-[padding] duration-200', collapsed ? 'lg:pl-[72px]' : 'lg:pl-64')}>{children}</main>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
