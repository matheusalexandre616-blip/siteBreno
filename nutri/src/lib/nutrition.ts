import { measureWithQty } from './format';
import type { Allergen, DietPlan, Food, Macros, Meal, MealItem } from '../types';

export const ZERO: Macros = { kcal: 0, protein: 0, carb: 0, fat: 0, fiber: 0 };

export type FoodIndex = Map<string, Food>;

export function itemGrams(item: MealItem, food: Food | undefined) {
  if (!food) return 0;
  if (item.unit === 'g') return item.quantity;
  const m = food.measures.find((x) => x.id === item.unit);
  return m ? m.grams * item.quantity : item.quantity;
}

export function macrosFor(food: Food, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: food.kcal * f,
    protein: food.protein * f,
    carb: food.carb * f,
    fat: food.fat * f,
    fiber: food.fiber * f,
  };
}

export function sum(list: Macros[]): Macros {
  return list.reduce(
    (acc, m) => ({
      kcal: acc.kcal + m.kcal,
      protein: acc.protein + m.protein,
      carb: acc.carb + m.carb,
      fat: acc.fat + m.fat,
      fiber: acc.fiber + m.fiber,
    }),
    { ...ZERO },
  );
}

export function itemMacros(item: MealItem, foods: FoodIndex): Macros {
  const food = foods.get(item.foodId);
  return food ? macrosFor(food, itemGrams(item, food)) : { ...ZERO };
}

export const mealMacros = (meal: Meal, foods: FoodIndex) => sum(meal.items.map((i) => itemMacros(i, foods)));
export const planMacros = (plan: DietPlan, foods: FoodIndex) => sum(plan.meals.map((m) => mealMacros(m, foods)));

/** Gramagem do substituto com as mesmas calorias do item original (arredondada a 5 g). */
export function equivalentGrams(kcal: number, substitute: Food) {
  if (substitute.kcal <= 0) return 0;
  const g = (kcal / substitute.kcal) * 100;
  return g < 20 ? Math.max(1, Math.round(g)) : Math.round(g / 5) * 5;
}

/** Descreve uma gramagem na medida caseira mais legível do alimento. */
export function householdLabel(food: Food, grams: number) {
  let best: { label: string; qty: number; err: number } | null = null;
  for (const m of food.measures) {
    const raw = grams / m.grams;
    const qty = raw >= 1 ? Math.round(raw * 2) / 2 : Math.round(raw * 4) / 4;
    if (qty <= 0) continue;
    const err = Math.abs(qty * m.grams - grams) / grams;
    if (!best || err < best.err) best = { label: m.label, qty, err };
  }
  if (!best || best.err > 0.2) return null;
  return measureWithQty(best.qty, best.label);
}

/** Substitutos sugeridos: mesmo grupo e perfil de macro dominante parecido. */
export function suggestSubstitutes(food: Food, all: Food[], exclude: string[], blocked: Allergen[], limit = 6) {
  const dominant = (f: Food) => {
    const p = f.protein * 4, c = f.carb * 4, g = f.fat * 9;
    return p >= c && p >= g ? 'p' : c >= g ? 'c' : 'g';
  };
  const d = dominant(food);
  return all
    .filter((f) => f.id !== food.id && !exclude.includes(f.id) && f.group === food.group && dominant(f) === d)
    .filter((f) => !f.allergens.some((a) => blocked.includes(a)))
    .slice(0, limit);
}

export const conflicts = (food: Food, blocked: Allergen[]) => food.allergens.filter((a) => blocked.includes(a));
