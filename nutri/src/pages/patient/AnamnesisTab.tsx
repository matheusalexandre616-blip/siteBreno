import { Bed, ClipboardList, HeartPulse, Pill, Sparkles, Soup, Timer, TriangleAlert, Waves } from 'lucide-react';
import { Card, SectionTitle, cx } from '../../components/ui';
import { useStore } from '../../store/store';
import type { Anamnesis, Patient } from '../../types';

type TextKey = Exclude<keyof Anamnesis, 'bristol'>;

const SECTIONS: { key: TextKey; title: string; icon: typeof Bed; placeholder: string; chips: string[] }[] = [
  { key: 'clinical', title: 'Histórico clínico', icon: HeartPulse, placeholder: 'Doenças, cirurgias, histórico familiar, queixas principais…',
    chips: ['Hipertensão', 'Diabetes tipo 2', 'Hipotireoidismo', 'SOP', 'Refluxo', 'Histórico familiar de DCV', 'Gestante'] },
  { key: 'lifestyle', title: 'Estilo de vida', icon: Timer, placeholder: 'Rotina de trabalho, atividade física (tipo, frequência, horário), álcool, tabagismo…',
    chips: ['Sedentário', 'Musculação 3x/semana', 'Corrida', 'Trabalha em turnos', 'Consome álcool aos fins de semana', 'Fumante'] },
  { key: 'sleep', title: 'Sono', icon: Bed, placeholder: 'Horas por noite, horário de dormir e acordar, qualidade, despertares…',
    chips: ['Dorme menos de 6 h', 'Acorda durante a noite', 'Acorda cansado(a)', 'Ronco', 'Usa telas antes de dormir'] },
  { key: 'bowel', title: 'Intestino', icon: Waves, placeholder: 'Frequência evacuatória, esforço, gases, distensão…',
    chips: ['Evacua todo dia', 'Constipação', 'Gases frequentes', 'Distensão abdominal', 'Dor ao evacuar'] },
  { key: 'eatingHabits', title: 'Hábitos alimentares', icon: Soup, placeholder: 'Preferências, aversões, quem cozinha, refeições fora, beliscos, compulsão, ingestão de água…',
    chips: ['Pula o café da manhã', 'Belisca entre refeições', 'Come fora no almoço', 'Bebe pouca água', 'Episódios de compulsão', 'Vegetariano(a)'] },
  { key: 'medications', title: 'Medicamentos e suplementos em uso', icon: Pill, placeholder: 'Nome, dose e horário. Inclua anticoncepcional e fitoterápicos.',
    chips: ['Anticoncepcional oral', 'Metformina', 'Levotiroxina', 'Omeprazol', 'Antidepressivo'] },
];

const BRISTOL: { type: 1 | 2 | 3 | 4 | 5 | 6 | 7; text: string; shape: string }[] = [
  { type: 1, text: 'Caroços duros separados', shape: '● ● ●' },
  { type: 2, text: 'Formato de salsicha, encaroçado', shape: '⬬⬬⬬' },
  { type: 3, text: 'Salsicha com rachaduras', shape: '▬▬▬' },
  { type: 4, text: 'Liso e macio, como cobra', shape: '━━━' },
  { type: 5, text: 'Pedaços macios com bordas nítidas', shape: '◖ ◗ ◖' },
  { type: 6, text: 'Pedaços pastosos, bordas irregulares', shape: '≈≈≈' },
  { type: 7, text: 'Totalmente líquido', shape: '〰〰' },
];

function bristolReading(t?: number) {
  if (!t) return null;
  if (t <= 2) return { text: 'Sugere constipação / trânsito lento', tone: 'text-amber-700 bg-amber-50' };
  if (t <= 4) return { text: 'Formato ideal', tone: 'text-emerald-700 bg-emerald-50' };
  if (t === 5) return { text: 'Tendência a falta de fibras', tone: 'text-amber-700 bg-amber-50' };
  return { text: 'Sugere diarreia / trânsito acelerado', tone: 'text-red-700 bg-red-50' };
}

export function AnamnesisTab({ patient: p }: { patient: Patient }) {
  const { updatePatient } = useStore();
  const an = p.anamnesis;
  const set = (patch: Partial<Anamnesis>) => updatePatient(p.id, (pt) => ({ ...pt, anamnesis: { ...pt.anamnesis, ...patch } }));
  const appendChip = (key: TextKey, chip: string) => {
    const cur = an[key].trim();
    if (cur.toLowerCase().includes(chip.toLowerCase())) return;
    set({ [key]: cur ? `${cur.replace(/[.;]$/, '')}; ${chip}.` : `${chip}.` });
  };

  const reading = bristolReading(an.bristol);
  const filled = SECTIONS.filter((s) => an[s.key].trim()).length + (an.bristol ? 1 : 0) + (an.recall24h.trim() ? 1 : 0);
  const total = SECTIONS.length + 2;

  // Pontos de atenção montados a partir do que já foi preenchido
  const alerts: string[] = [];
  if (p.allergies.length) alerts.push(`Restrições: ${p.allergies.join(', ')}`);
  if (an.bristol && (an.bristol <= 2 || an.bristol >= 6)) alerts.push(`Bristol tipo ${an.bristol}: ${reading?.text.toLowerCase()}`);
  if (/menos de 6|5 ?h|4 ?h|insônia|acorda cansad/i.test(an.sleep)) alerts.push('Sono insuficiente ou não reparador');
  if (/compuls/i.test(an.eatingHabits)) alerts.push('Relato de compulsão alimentar');
  if (an.medications.trim() && !/^nenhum/i.test(an.medications.trim())) alerts.push(`Medicamentos: ${an.medications.trim()}`);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        {SECTIONS.map(({ key, title, icon: Icon, placeholder, chips }) => (
          <Card key={key} className="p-5">
            <div className="mb-2 flex items-center gap-2">
              <Icon className="h-4 w-4 text-brand" />
              <h2 className="text-sm font-semibold">{title}</h2>
            </div>
            <textarea className="input h-auto min-h-[72px] resize-y py-2" placeholder={placeholder} value={an[key]}
              onChange={(e) => set({ [key]: e.target.value })} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <button key={c} onClick={() => appendChip(key, c)}
                  className="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 ring-1 ring-slate-200 hover:bg-teal-50 hover:text-brand-hover hover:ring-teal-200">+ {c}</button>
              ))}
            </div>
            {key === 'bowel' && (
              <div className="mt-4">
                <div className="label mb-2">Escala de Bristol</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {BRISTOL.map((b) => (
                    <button key={b.type} onClick={() => set({ bristol: an.bristol === b.type ? undefined : b.type })}
                      className={cx('rounded-lg p-2 text-left ring-1 ring-inset transition',
                        an.bristol === b.type ? 'bg-teal-50 ring-2 ring-brand' : 'bg-white ring-slate-200 hover:bg-slate-50')}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Tipo {b.type}</span>
                        <span className="text-[10px] text-amber-800/70">{b.shape}</span>
                      </div>
                      <div className="mt-1 text-[11px] leading-snug text-slate-500">{b.text}</div>
                    </button>
                  ))}
                </div>
                {reading && <div className={cx('mt-2 inline-block rounded-md px-2 py-1 text-xs font-medium', reading.tone)}>{reading.text}</div>}
              </div>
            )}
          </Card>
        ))}

        <Card className="p-5">
          <div className="mb-2 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-brand" />
            <h2 className="text-sm font-semibold">Recordatório 24 horas</h2>
          </div>
          <p className="mb-2 text-xs text-slate-500">Uma refeição por linha, com horário, alimentos e quantidades.</p>
          <textarea className="input h-auto min-h-[140px] resize-y py-2 font-mono text-[13px]" value={an.recall24h}
            placeholder={'07h: café com leite (1 xícara), pão francês com manteiga\n12h30: arroz (4 colheres), feijão (1 concha), frango grelhado…'}
            onChange={(e) => set({ recall24h: e.target.value })} />
        </Card>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-[60px] xl:self-start">
        <Card className="p-5">
          <SectionTitle title="Preenchimento" hint={`${filled} de ${total} seções`} />
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(filled / total) * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Tudo é salvo automaticamente enquanto você digita.</p>
        </Card>
        <Card className="p-5">
          <SectionTitle title="Pontos de atenção" hint="Gerados a partir da anamnese" action={<Sparkles className="h-4 w-4 text-brand" />} />
          {alerts.length ? (
            <ul className="space-y-2">
              {alerts.map((a) => (
                <li key={a} className="flex gap-2 text-sm text-slate-700"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />{a}</li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">Nada a destacar por enquanto.</p>}
        </Card>
      </aside>
    </div>
  );
}
