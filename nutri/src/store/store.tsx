import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, Food, Meal, MealItem, Patient } from '../types';
import { BASE_FOODS } from '../data/foods';
import { buildSeed, STATE_VERSION } from '../data/seed';
import { uid } from '../lib/format';
import type { FoodIndex } from '../lib/nutrition';

const STORAGE_KEY = 'nutrios:state';

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed.version === STATE_VERSION && Array.isArray(parsed.patients)) return parsed;
      if (parsed.version === 1 && Array.isArray(parsed.patients)) return migrateV1(parsed);
    }
  } catch {
    // dado corrompido: recomeça com a demonstração
  }
  return buildSeed();
}

/** v1 -> v2: suplementos ganham tipo; pacientes de demonstração recebem dobras, bioimpedância e exames. */
function migrateV1(old: AppState): AppState {
  const seed = buildSeed();
  const seedById = new Map(seed.patients.map((p) => [p.id, p]));
  return {
    ...old,
    version: STATE_VERSION,
    patients: old.patients.map((p) => {
      const demo = seedById.get(p.id);
      const supplements = p.supplements.map((s) => ({ ...s, kind: s.kind ?? 'suplemento' }));
      if (!demo) return { ...p, supplements };
      return {
        ...p,
        supplements: demo.supplements.length > supplements.length ? demo.supplements : supplements,
        assessments: p.assessments.some((a) => a.skinfolds) ? p.assessments : demo.assessments,
        exams: p.exams.length ? p.exams : demo.exams,
        anamnesis: { ...demo.anamnesis, ...Object.fromEntries(Object.entries(p.anamnesis).filter(([, v]) => v)) },
      };
    }),
  };
}

type Updater<T> = (prev: T) => T;

interface Store {
  state: AppState;
  foods: Food[];
  foodIndex: FoodIndex;
  setState: (u: Updater<AppState>) => void;
  updatePatient: (id: string, u: Updater<Patient>) => void;
  resetDemo: () => void;
  savedAt: number;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setRaw] = useState<AppState>(load);
  const [savedAt, setSavedAt] = useState(Date.now());
  const timer = useRef<number>();

  // Grava com pequeno atraso para não travar a digitação nos campos de quantidade.
  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        setSavedAt(Date.now());
      } catch {
        // cota do navegador cheia (ex.: muitas fotos); mantém em memória
      }
    }, 250);
    return () => window.clearTimeout(timer.current);
  }, [state]);

  const setState = useCallback((u: Updater<AppState>) => setRaw(u), []);
  const updatePatient = useCallback(
    (id: string, u: Updater<Patient>) =>
      setRaw((s) => ({ ...s, patients: s.patients.map((p) => (p.id === id ? u(p) : p)) })),
    [],
  );
  const resetDemo = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setRaw(buildSeed());
  }, []);

  const foods = useMemo(() => [...BASE_FOODS, ...state.customFoods], [state.customFoods]);
  const foodIndex = useMemo<FoodIndex>(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const value = useMemo(
    () => ({ state, foods, foodIndex, setState, updatePatient, resetDemo, savedAt }),
    [state, foods, foodIndex, setState, updatePatient, resetDemo, savedAt],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fora do StoreProvider');
  return s;
}

export function usePatient(id: string) {
  const { state } = useStore();
  return state.patients.find((p) => p.id === id);
}

/** Ações da prescrição dietética de um paciente. */
export function usePlanActions(patientId: string) {
  const { updatePatient } = useStore();

  return useMemo(() => {
    const meals = (u: Updater<Meal[]>) =>
      updatePatient(patientId, (p) => ({ ...p, plan: { ...p.plan, meals: u(p.plan.meals) } }));
    const meal = (mealId: string, u: Updater<Meal>) => meals((ms) => ms.map((m) => (m.id === mealId ? u(m) : m)));
    const itemU = (mealId: string, itemId: string, u: Updater<MealItem>) =>
      meal(mealId, (m) => ({ ...m, items: m.items.map((i) => (i.id === itemId ? u(i) : i)) }));

    return {
      setPlanField: (field: 'title' | 'generalNotes' | 'startDate', value: string) =>
        updatePatient(patientId, (p) => ({ ...p, plan: { ...p.plan, [field]: value } })),
      addMeal: (name: string, time: string) =>
        meals((ms) => [...ms, { id: uid(), name, time, items: [], notes: '' }].sort((a, b) => a.time.localeCompare(b.time))),
      updateMeal: (mealId: string, patch: Partial<Meal>) => meal(mealId, (m) => ({ ...m, ...patch })),
      removeMeal: (mealId: string) => meals((ms) => ms.filter((m) => m.id !== mealId)),
      duplicateMeal: (mealId: string) =>
        meals((ms) => {
          const i = ms.findIndex((m) => m.id === mealId);
          if (i < 0) return ms;
          const src = ms[i];
          const copy: Meal = {
            ...src,
            id: uid(),
            name: `${src.name} (cópia)`,
            items: src.items.map((it) => ({ ...it, id: uid(), substitutes: [...it.substitutes] })),
          };
          return [...ms.slice(0, i + 1), copy, ...ms.slice(i + 1)];
        }),
      moveMeal: (mealId: string, dir: -1 | 1) =>
        meals((ms) => {
          const i = ms.findIndex((m) => m.id === mealId);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= ms.length) return ms;
          const next = [...ms];
          [next[i], next[j]] = [next[j], next[i]];
          return next;
        }),
      sortMealsByTime: () => meals((ms) => [...ms].sort((a, b) => a.time.localeCompare(b.time))),
      addItem: (mealId: string, food: Food) => {
        const m = food.measures[0];
        const newItem: MealItem = { id: uid(), foodId: food.id, unit: m ? m.id : 'g', quantity: m ? 1 : 100, substitutes: [] };
        meal(mealId, (x) => ({ ...x, items: [...x.items, newItem] }));
        return newItem.id;
      },
      updateItem: (mealId: string, itemId: string, patch: Partial<MealItem>) => itemU(mealId, itemId, (i) => ({ ...i, ...patch })),
      removeItem: (mealId: string, itemId: string) => meal(mealId, (m) => ({ ...m, items: m.items.filter((i) => i.id !== itemId) })),
      addSubstitute: (mealId: string, itemId: string, foodId: string) =>
        itemU(mealId, itemId, (i) => (i.substitutes.includes(foodId) ? i : { ...i, substitutes: [...i.substitutes, foodId] })),
      removeSubstitute: (mealId: string, itemId: string, foodId: string) =>
        itemU(mealId, itemId, (i) => ({ ...i, substitutes: i.substitutes.filter((s) => s !== foodId) })),
    };
  }, [patientId, updatePatient]);
}
