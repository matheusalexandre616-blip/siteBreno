import { useState } from 'react';
import { FlaskConical, Info, Pill, Plus, ShieldAlert, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { Card, EmptyState, SectionTitle, cx } from '../../components/ui';
import { NumberField } from '../../components/NumberField';
import { useStore } from '../../store/store';
import { ageFrom, uid } from '../../lib/format';
import { analisar } from '../../../../public/clinica/portal/interacoes.js';
import { latestAssessment } from '../../lib/energy';
import type { Patient, Supplement } from '../../types';

type Draft = Omit<Supplement, 'id'>;

interface Protocol {
  name: string;
  desc: string;
  items: (weightKg: number) => Draft[];
}

// Protocolos de partida. Doses usuais da literatura; o profissional revisa caso a caso.
const PROTOCOLS: Protocol[] = [
  {
    name: 'Hipertrofia',
    desc: 'Creatina, whey e cafeína por peso',
    items: (w) => [
      { kind: 'suplemento', substance: 'Creatina monoidratada', dose: 5, unit: 'g', schedule: '1x ao dia, qualquer horário', duration: 'Contínuo', notes: 'Diluir em água ou no shake.' },
      { kind: 'suplemento', substance: 'Whey protein isolado', dose: 30, unit: 'g', schedule: 'Pós-treino', duration: 'Contínuo', notes: 'Completar a meta proteica do dia.' },
      { kind: 'suplemento', substance: 'Cafeína anidra', dose: Math.round((w * 3) / 10) * 10, unit: 'mg', schedule: '30–60 min antes do treino', duration: 'Dias de treino', notes: '3 mg/kg. Evitar após as 18h.' },
    ],
  },
  {
    name: 'Emagrecimento',
    desc: 'Ômega-3, vitamina D e fibra solúvel',
    items: () => [
      { kind: 'suplemento', substance: 'Ômega-3 (EPA+DHA)', dose: 1, unit: 'g', schedule: '1 cápsula no almoço', duration: 'Contínuo', notes: '' },
      { kind: 'suplemento', substance: 'Vitamina D3', dose: 2000, unit: 'UI', schedule: '1x ao dia, com refeição', duration: '90 dias', notes: 'Reavaliar com 25-OH vitamina D.' },
      { kind: 'suplemento', substance: 'Psyllium', dose: 5, unit: 'g', schedule: 'Antes do almoço, com 200 ml de água', duration: '60 dias', notes: '' },
    ],
  },
  {
    name: 'Sono e ansiedade',
    desc: 'Fórmula manipulada noturna',
    items: () => [
      { kind: 'manipulado', substance: 'Magnésio dimalato 300 mg + Glicina 3 g', dose: 1, unit: 'sachê', schedule: '30 min antes de dormir', duration: '60 dias', notes: 'Diluir em 100 ml de água.' },
      { kind: 'manipulado', substance: 'L-teanina 200 mg', dose: 1, unit: 'cápsula', schedule: 'À noite', duration: '60 dias', notes: '' },
    ],
  },
  {
    name: 'Saúde intestinal',
    desc: 'Probiótico e glutamina',
    items: () => [
      { kind: 'manipulado', substance: 'Probiótico (L. acidophilus + B. lactis) 10 bilhões UFC', dose: 1, unit: 'cápsula', schedule: 'Em jejum', duration: '30 dias', notes: '' },
      { kind: 'suplemento', substance: 'L-glutamina', dose: 5, unit: 'g', schedule: 'Em jejum, diluída em água', duration: '30 dias', notes: '' },
    ],
  },
  {
    name: 'Reposição de ferro',
    desc: 'Ferro quelato com vitamina C',
    items: () => [
      { kind: 'manipulado', substance: 'Ferro bisglicinato (ferro elementar)', dose: 30, unit: 'mg', schedule: 'Longe de leite e café, com fruta cítrica', duration: '90 dias', notes: 'Reavaliar ferritina em 90 dias.' },
    ],
  },
];

const UNITS = ['mg', 'g', 'mcg', 'UI', 'ml', 'cápsula', 'sachê', 'gotas', 'scoop'];
const blank: Draft = { kind: 'suplemento', substance: '', dose: 0, unit: 'mg', schedule: '', duration: '', notes: '' };

// mesma checagem usada na prescrição do portal: lembra de conferir, não bloqueia nem substitui a bula
function InteractionCheck({ patient: p }: { patient: Patient }) {
  const alerts = analisar({
    itens: p.supplements.map((s) => ({ nome: s.substance, dose: s.dose ? `${s.dose} ${s.unit}` : '', posologia: s.schedule })),
    medicamentos: p.anamnesis.medications,
    alergias: p.allergies.join(', '),
    condicoes: p.anamnesis.clinical,
    idade: ageFrom(p.birthDate),
  });
  return (
    <Card className="p-5">
      <SectionTitle title="Checagem de interações" hint="Compara com medicamentos, alergias e histórico da anamnese e com o limite diário de adultos (DRI)." />
      {alerts.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><ShieldCheck className="h-4 w-4 text-brand" /> Nenhum alerta na lista do sistema para estes itens.</p>
      ) : (
        <ul className="space-y-2" aria-live="polite">
          {alerts.map((a) => (
            <li key={a.titulo + a.texto} className={cx('flex gap-2.5 rounded-xl px-3.5 py-2.5 text-sm', a.nivel === 'alta' ? 'bg-red-50' : 'bg-amber-50')}>
              <ShieldAlert className={cx('mt-0.5 h-4 w-4 shrink-0', a.nivel === 'alta' ? 'text-red-600' : 'text-amber-600')} />
              <div><p className="font-semibold text-slate-900">{a.titulo}</p><p className="text-slate-600">{a.texto}</p></div>
            </li>
          ))}
        </ul>
      )}
      {!p.anamnesis.medications.trim() && (
        <p className="mt-3 text-xs font-medium text-amber-700">Preencha os medicamentos em uso na Anamnese: a checagem depende disso.</p>
      )}
      <p className="mt-3 text-xs text-slate-500">Lista curta de interações conhecidas. Não substitui a consulta à bula e à literatura: a decisão é do profissional.</p>
    </Card>
  );
}

export function SupplementsTab({ patient: p }: { patient: Patient }) {
  const { updatePatient } = useStore();
  const [showProtocols, setShowProtocols] = useState(false);
  const weight = latestAssessment(p)?.weight ?? 70;

  const list = (u: (s: Supplement[]) => Supplement[]) => updatePatient(p.id, (pt) => ({ ...pt, supplements: u(pt.supplements) }));
  const update = (id: string, patch: Partial<Supplement>) => list((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const add = (drafts: Draft[]) => list((s) => [...s, ...drafts.map((d) => ({ ...d, id: uid() }))]);

  const groups: { kind: Supplement['kind']; title: string; icon: typeof Pill }[] = [
    { kind: 'suplemento', title: 'Suplementos', icon: Pill },
    { kind: 'manipulado', title: 'Manipulados', icon: FlaskConical },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">{p.supplements.length} itens prescritos · aparecem na visão do paciente e no PDF</p>
        <div className="flex gap-2">
          <button className="btn-outline" onClick={() => setShowProtocols((s) => !s)}><Sparkles className="h-4 w-4" /> Inserir protocolo pronto</button>
          <button className="btn-primary" onClick={() => add([{ ...blank }])}><Plus className="h-4 w-4" /> Suplemento</button>
          <button className="btn-outline" onClick={() => add([{ ...blank, kind: 'manipulado', unit: 'cápsula' }])}><FlaskConical className="h-4 w-4" /> Manipulado</button>
        </div>
      </div>

      {showProtocols && (
        <Card className="p-5">
          <SectionTitle title="Protocolos prontos" hint={`Doses calculadas para ${weight.toLocaleString('pt-BR')} kg quando dependem do peso. Revise antes de enviar.`}
            action={<button className="icon-btn" onClick={() => setShowProtocols(false)} aria-label="Fechar"><X className="h-4 w-4" /></button>} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {PROTOCOLS.map((pr) => (
              <button key={pr.name} onClick={() => { add(pr.items(weight)); setShowProtocols(false); }}
                className="rounded-xl p-4 text-left ring-1 ring-inset ring-slate-200 transition hover:bg-teal-50 hover:ring-brand">
                <div className="text-sm font-semibold text-slate-900">{pr.name}</div>
                <div className="mt-0.5 text-xs text-slate-500">{pr.desc}</div>
                <div className="mt-2 text-[11px] font-medium text-brand">+ {pr.items(weight).length} itens</div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {p.supplements.length === 0 && (
        <EmptyState icon={<Pill className="h-5 w-5" />} title="Nenhuma suplementação" text="Adicione itens um a um ou comece por um protocolo pronto." />
      )}

      {groups.map(({ kind, title, icon: Icon }) => {
        const items = p.supplements.filter((s) => (s.kind ?? 'suplemento') === kind);
        if (!items.length) return null;
        return (
          <Card key={kind} className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
              <Icon className={cx('h-4 w-4', kind === 'manipulado' ? 'text-fat' : 'text-brand')} />
              <h2 className="text-sm font-semibold">{title}</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {items.map((s) => (
                <div key={s.id} className="grid gap-3 px-5 py-4 md:grid-cols-12">
                  <label className="block space-y-1 md:col-span-4">
                    <span className="label">{kind === 'manipulado' ? 'Fórmula / ativo' : 'Substância'}</span>
                    <input className="input" value={s.substance} placeholder={kind === 'manipulado' ? 'Ex.: Magnésio dimalato 300 mg' : 'Ex.: Vitamina D3'}
                      onChange={(e) => update(s.id, { substance: e.target.value })} />
                  </label>
                  <NumberField label="Dose" value={s.dose || undefined} step={1} onChange={(v) => update(s.id, { dose: v ?? 0 })} className="md:col-span-1" />
                  <label className="block space-y-1 md:col-span-2">
                    <span className="label">Unidade</span>
                    <select className="input" value={s.unit} onChange={(e) => update(s.id, { unit: e.target.value })}>
                      {(UNITS.includes(s.unit) ? UNITS : [s.unit, ...UNITS]).map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1 md:col-span-3">
                    <span className="label">Horário / posologia</span>
                    <input className="input" value={s.schedule} placeholder="Ex.: 1x ao dia no almoço" onChange={(e) => update(s.id, { schedule: e.target.value })} />
                  </label>
                  <label className="block space-y-1 md:col-span-2">
                    <span className="label">Duração</span>
                    <input className="input" value={s.duration} placeholder="Ex.: 90 dias" onChange={(e) => update(s.id, { duration: e.target.value })} />
                  </label>
                  <label className="block space-y-1 md:col-span-11">
                    <span className="label">Observações</span>
                    <input className="input" value={s.notes} placeholder="Como tomar, interações, veículo da fórmula…" onChange={(e) => update(s.id, { notes: e.target.value })} />
                  </label>
                  <div className="flex items-end justify-end md:col-span-1">
                    <button className="icon-btn hover:text-red-600" title="Remover" onClick={() => list((x) => x.filter((y) => y.id !== s.id))}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        );
      })}

      {p.supplements.some((s) => s.substance.trim()) && <InteractionCheck patient={p} />}

      <p className="flex items-start gap-1.5 text-xs text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Protocolos são pontos de partida com doses usuais. A prescrição de suplementos e manipulados segue a Resolução CFN 656/2020 e é responsabilidade do nutricionista.
      </p>
    </div>
  );
}
