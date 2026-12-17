import { useEffect, useState } from 'react';

// Roteamento por hash: funciona em hospedagem estática sem regra de fallback.
export type Route =
  | { name: 'dashboard' }
  | { name: 'patients' }
  | { name: 'foods' }
  | { name: 'patient'; id: string; tab: string }
  | { name: 'preview'; id: string };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'pacientes' && parts[1]) {
    if (parts[2] === 'visualizar') return { name: 'preview', id: parts[1] };
    return { name: 'patient', id: parts[1], tab: parts[2] ?? 'prescricao' };
  }
  if (parts[0] === 'pacientes') return { name: 'patients' };
  if (parts[0] === 'alimentos') return { name: 'foods' };
  return { name: 'dashboard' };
}

export const href = {
  dashboard: () => '#/',
  patients: () => '#/pacientes',
  foods: () => '#/alimentos',
  patient: (id: string, tab = 'prescricao') => `#/pacientes/${encodeURIComponent(id)}/${tab}`,
  preview: (id: string) => `#/pacientes/${encodeURIComponent(id)}/visualizar`,
};

export const navigate = (to: string) => {
  window.location.hash = to;
};

export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
