import { useMemo } from 'react';
import {
  Activity, BellRing, CalendarCheck, Droplets, MessageCircle, Play, Scale, TrendingUp, UserPlus, Utensils, type LucideIcon,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../components/Layout';
import { Avatar, Badge, Card, SectionTitle, cx, type Tone } from '../components/ui';
import { useStore } from '../store/store';
import { href, navigate } from '../store/router';
import { MARKER_INDEX, examStatus } from '../lib/exams';
import { daysBetween, fmtDate, relativeTime, todayISO } from '../lib/format';
import type { ActivityEvent, AppointmentStatus } from '../types';

export const STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  agendado: { label: 'Agendado', tone: 'slate' },
  confirmado: { label: 'Confirmado', tone: 'blue' },
  em_atendimento: { label: 'Em atendimento', tone: 'amber' },
  concluido: { label: 'Concluído', tone: 'green' },
};

const ACTIVITY_ICON: Record<ActivityEvent['kind'], { icon: LucideIcon; cls: string }> = {
  refeicao: { icon: Utensils, cls: 'bg-amber-50 text-amber-600' },
  checkin: { icon: CalendarCheck, cls: 'bg-teal-50 text-teal-600' },
  peso: { icon: Scale, cls: 'bg-violet-50 text-violet-600' },
  mensagem: { icon: MessageCircle, cls: 'bg-blue-50 text-blue-600' },
  agua: { icon: Droplets, cls: 'bg-sky-50 text-sky-600' },
};

const CHECKIN_ALERT_DAYS = 7;

function Kpi({ icon: Icon, label, value, hint, tone }: { icon: LucideIcon; label: string; value: string; hint: string; tone: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <span className="text-sm text-slate-500">{label}</span>
        <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', tone)}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="num mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</div>
      <div className="mt-0.5 text-xs text-slate-500">{hint}</div>
    </Card>
  );
}

export function Dashboard() {
  const { state, setState } = useStore();
  const today = todayISO();
  const byId = useMemo(() => new Map(state.patients.map((p) => [p.id, p])), [state.patients]);

  const todays = state.appointments.filter((a) => a.date === today).sort((a, b) => a.time.localeCompare(b.time));
  const done = todays.filter((a) => a.status === 'concluido').length;
  const monthPrefix = today.slice(0, 7);
  const newThisMonth = state.patients.filter((p) => p.createdAt.startsWith(monthPrefix)).length;
  const avgAdherence = state.patients.length
    ? state.patients.reduce((acc, p) => acc + (p.adherence.at(-1)?.pct ?? 0), 0) / state.patients.length
    : 0;
  const late = state.patients
    .map((p) => ({ p, days: daysBetween(p.lastCheckin, today) }))
    .filter((x) => x.days > CHECKIN_ALERT_DAYS)
    .sort((a, b) => b.days - a.days);

  // Adesão média por semana (últimas 8), considerando quem tinha registro naquela semana
  const adherenceSeries = useMemo(() => {
    const weeks = new Map<string, number[]>();
    state.patients.forEach((p) => p.adherence.forEach((a) => weeks.set(a.week, [...(weeks.get(a.week) ?? []), a.pct])));
    return [...weeks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([week, vals]) => ({ week: fmtDate(week), pct: Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) }));
  }, [state.patients]);

  // último resultado de cada marcador fora da faixa do laboratório, com o valor anterior
  const examAlerts = useMemo(() => state.patients.flatMap((p) => {
    const out = [...MARKER_INDEX.values()].flatMap((m) => {
      const [last, prev] = p.exams.filter((e) => e.markerId === m.id).sort((a, b) => b.date.localeCompare(a.date));
      return last && examStatus(m, p.sex, last.value) === 'critico' ? [{ m, last, prev }] : [];
    });
    return out.length ? [{ p, out }] : [];
  }).sort((a, b) => b.out.length - a.out.length), [state.patients]);
  const num = (v: number) => v.toLocaleString('pt-BR');

  const setStatus = (id: string, status: AppointmentStatus) =>
    setState((s) => ({ ...s, appointments: s.appointments.map((a) => (a.id === id ? { ...a, status } : a)) }));

  const start = (id: string, patientId: string) => {
    setStatus(id, 'em_atendimento');
    navigate(href.patient(patientId, 'prescricao'));
  };

  const greeting = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title={`${greeting}, ${state.professional.name.split(' ')[0]}`}
        subtitle={new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
        actions={
          <a href={href.patients()} className="btn-primary">
            <UserPlus className="h-4 w-4" /> Novo paciente
          </a>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={CalendarCheck} label="Consultas hoje" value={String(todays.length)} hint={`${done} concluída${done === 1 ? '' : 's'}`} tone="bg-teal-50 text-brand" />
        <Kpi icon={UserPlus} label="Novos no mês" value={String(newThisMonth)} hint={`${state.patients.length} pacientes ativos`} tone="bg-blue-50 text-prot" />
        <Kpi icon={TrendingUp} label="Adesão média" value={`${Math.round(avgAdherence)}%`} hint="último check-in de cada paciente" tone="bg-amber-50 text-carb" />
        <Kpi icon={BellRing} label="Sem check-in" value={String(late.length)} hint={`há mais de ${CHECKIN_ALERT_DAYS} dias`} tone="bg-red-50 text-alert" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="Agenda de hoje" hint={`${todays.length} atendimentos`} />
          <ul className="divide-y divide-slate-100">
            {todays.map((a) => {
              const p = byId.get(a.patientId);
              if (!p) return null;
              const st = STATUS[a.status];
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap">
                  <div className="num w-12 shrink-0 text-sm font-semibold text-slate-900">{a.time}</div>
                  <a href={href.patient(p.id, 'resumo')} className="flex min-w-0 flex-1 basis-[calc(100%-4.5rem)] items-center gap-3 sm:basis-auto">
                    <Avatar name={p.name} photo={p.photo} size={34} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900 hover:text-brand">{p.name}</span>
                      <span className="block truncate text-xs text-slate-500">{a.kind} · {p.goal}</span>
                    </span>
                  </a>
                  <div className="ml-[3.75rem] flex flex-wrap items-center gap-2 sm:ml-0 sm:flex-nowrap">
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {a.status === 'concluido' ? (
                    <a href={href.patient(p.id, 'resumo')} className="btn-ghost h-8 text-xs">Ver prontuário</a>
                  ) : a.status === 'em_atendimento' ? (
                    <div className="flex gap-1">
                      <a href={href.patient(p.id, 'prescricao')} className="btn-outline h-8 text-xs">Continuar</a>
                      <button onClick={() => setStatus(a.id, 'concluido')} className="btn-ghost h-8 text-xs">Concluir</button>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      {a.status === 'agendado' && (
                        <button onClick={() => setStatus(a.id, 'confirmado')} className="btn-ghost h-8 text-xs">Confirmar</button>
                      )}
                      <button onClick={() => start(a.id, p.id)} className="btn-primary h-8 text-xs">
                        <Play className="h-3.5 w-3.5" /> Iniciar consulta
                      </button>
                    </div>
                  )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Atividade recente" hint="Registros feitos pelos pacientes" />
          <ul className="space-y-3.5">
            {[...state.activity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8).map((ev) => {
              const p = byId.get(ev.patientId);
              const { icon: Icon, cls } = ACTIVITY_ICON[ev.kind];
              return (
                <li key={ev.id} className="flex gap-3">
                  <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', cls)}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="text-slate-700">
                      <a href={p ? href.patient(p.id, 'resumo') : '#/'} className="font-medium text-slate-900 hover:text-brand">
                        {p?.name.split(' ')[0] ?? 'Paciente'}
                      </a>{' '}
                      {ev.text}
                    </p>
                    <p className="text-xs text-slate-400">{relativeTime(ev.at)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="Adesão média ao plano" hint="Check-ins semanais de todos os pacientes" />
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={adherenceSeries} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="adh" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1F5FD6" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#1F5FD6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip formatter={(v) => [`${v}%`, 'Adesão']} contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Area type="monotone" dataKey="pct" stroke="#1F5FD6" strokeWidth={2} fill="url(#adh)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Alertas de check-in" hint={`Pacientes sem check-in há mais de ${CHECKIN_ALERT_DAYS} dias`} />
          {late.length === 0 ? (
            <p className="text-sm text-slate-500">Todos os pacientes estão em dia.</p>
          ) : (
            <ul className="space-y-2.5">
              {late.map(({ p, days }) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar name={p.name} photo={p.photo} size={30} />
                  <a href={href.patient(p.id, 'resumo')} className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 hover:text-brand">
                    {p.name}
                  </a>
                  <Badge tone="red" icon={<Activity className="h-3 w-3" />}>{days} dias</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 lg:col-span-3">
          <SectionTitle title="Exames fora da faixa" hint="Último resultado de cada marcador, pela referência usual de laboratório. Não é diagnóstico." />
          {examAlerts.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum exame registrado está fora da faixa.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {examAlerts.map(({ p, out }) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <a href={href.patient(p.id, 'exames')} className="flex min-w-[12rem] items-center gap-3 text-sm font-medium text-slate-900 hover:text-brand">
                    <Avatar name={p.name} photo={p.photo} size={30} /> {p.name}
                  </a>
                  <div className="flex flex-1 flex-wrap gap-2">
                    {out.map(({ m, last, prev }) => (
                      <Badge key={m.id} tone="red">{m.name}: {num(last.value)} {m.unit}{prev ? ` (antes ${num(prev.value)})` : ''}</Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
