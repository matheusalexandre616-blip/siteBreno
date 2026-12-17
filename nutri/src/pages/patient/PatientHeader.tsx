import { useRef } from 'react';
import { Camera, FileDown, Send, Target, TriangleAlert } from 'lucide-react';
import { Avatar, Badge, Stat } from '../../components/ui';
import { useStore } from '../../store/store';
import { whatsappPlanLink } from '../../lib/share';
import { href } from '../../store/router';
import { ageFrom, fmt1 } from '../../lib/format';
import { bmi, bmiClass, latestAssessment } from '../../lib/energy';
import type { Patient } from '../../types';

/** Reduz a foto para 192 px antes de guardar no localStorage. */
function resizeImage(file: File, size = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export function PatientHeader({ patient: p }: { patient: Patient }) {
  const { updatePatient, state, foodIndex } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const a = latestAssessment(p);
  const imc = a ? bmi(a.weight, a.height) : null;

  const onPhoto = async (file?: File) => {
    if (!file) return;
    const photo = await resizeImage(file);
    updatePatient(p.id, (x) => ({ ...x, photo }));
  };

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <button onClick={() => fileRef.current?.click()} className="group relative shrink-0 rounded-full" title="Trocar foto">
            <Avatar name={p.name} photo={p.photo} size={56} />
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-900/40 text-white opacity-0 transition group-hover:opacity-100">
              <Camera className="h-4 w-4" />
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">{p.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
              <span>{ageFrom(p.birthDate)} anos</span>
              <span className="inline-flex items-center gap-1 font-medium text-brand-hover">
                <Target className="h-3.5 w-3.5" /> {p.goal}
              </span>
            </div>
            {p.allergies.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {p.allergies.map((x) => (
                  <Badge key={x} tone="red" icon={<TriangleAlert className="h-3 w-3" />} className="font-semibold">{x}</Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="grid grid-cols-3 gap-5 rounded-xl bg-slate-50 px-4 py-2.5 ring-1 ring-inset ring-slate-200">
            <Stat label="Peso" value={a ? `${fmt1(a.weight)} kg` : '–'} />
            <Stat label="IMC" value={imc ? fmt1(imc) : '–'} sub={imc ? bmiClass(imc) : undefined} />
            <Stat label="% Gordura" value={a ? `${fmt1(a.bodyFatPct)}%` : '–'} />
          </div>
          <div className="flex gap-2">
            <a href={href.preview(p.id)} className="btn-primary">
              <FileDown className="h-4 w-4" /> Exportar PDF
            </a>
            <a
              href={p.phone ? whatsappPlanLink(p, foodIndex, state.professional) : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!p.phone}
              title={p.phone ? 'Enviar o plano em texto pelo WhatsApp' : 'Cadastre o WhatsApp do paciente para enviar'}
              className={p.phone ? 'btn-outline' : 'btn-outline pointer-events-none opacity-50'}
            >
              <Send className="h-4 w-4" /> Enviar
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
