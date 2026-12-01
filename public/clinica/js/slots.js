// Cálculo de horários (usado no navegador, em modo demonstração, e no servidor).
import { CLINICA, SERVICOS, REGRAS_AGENDA } from "./clinica.js";

const pad = n => String(n).padStart(2, "0");
const toMin = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export const instante = (data, hora) => new Date(`${data}T${hora}:00${CLINICA.utcOffset}`);
export const diaSemana = data => new Date(`${data}T12:00:00${CLINICA.utcOffset}`).getUTCDay();

export function diasDoMes(mes) {
  const [y, m] = mes.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${pad(i + 1)}`);
}

// horários possíveis de um dia, antes de olhar a agenda Google
export function candidatos(prof, servicoId, data, agora = new Date(), regras = REGRAS_AGENDA) {
  const dur = SERVICOS[servicoId].min;
  const janelas = (prof.semana || {})[diaSemana(data)] || [];
  const min = agora.getTime() + regras.antecedenciaMinHoras * 3600e3;
  const max = agora.getTime() + regras.diasAFrente * 86400e3;
  const out = [];
  for (const [ini, fim] of janelas) {
    for (let m = toMin(ini); m + dur <= toMin(fim); m += regras.passoMin) {
      const t = instante(data, fromMin(m)).getTime();
      if (t >= min && t <= max) out.push(fromMin(m));
    }
  }
  return out;
}

export function semConflito(data, horas, dur, ocupados) {
  return horas.filter(h => {
    const s = instante(data, h).getTime(), e = s + dur * 60e3;
    return !ocupados.some(b => s < Date.parse(b.end) && e > Date.parse(b.start));
  });
}

// mês inteiro: { "AAAA-MM-DD": ["08:00", ...] }
export function mesDisponivel(prof, servicoId, mes, ocupados = [], agora = new Date()) {
  const dur = SERVICOS[servicoId].min;
  const dias = {};
  for (const d of diasDoMes(mes)) {
    const livres = semConflito(d, candidatos(prof, servicoId, d, agora), dur, ocupados);
    if (livres.length) dias[d] = livres;
  }
  return dias;
}
