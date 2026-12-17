import type { Patient, Professional } from '../types';
import { fmtQty, measureWithQty } from './format';
import { equivalentGrams, householdLabel, itemGrams, itemMacros, type FoodIndex } from './nutrition';

/** Linha legível de um item: "2 unidade (100 g) de Ovo..." */
export function describeItem(name: string, measureLabel: string | null, grams: number) {
  const g = `${fmtQty(Math.round(grams))} g`;
  return measureLabel ? `${measureLabel} (${g}) · ${name}` : `${g} · ${name}`;
}

/** Plano em texto simples, para mandar pelo WhatsApp sem depender de servidor. */
export function planToText(p: Patient, foods: FoodIndex, pro: Professional) {
  const lines: string[] = [`*${p.plan.title}*`, `Olá, ${p.name.split(' ')[0]}! Segue seu plano alimentar:`, ''];
  for (const meal of p.plan.meals) {
    lines.push(`*${meal.time} · ${meal.name}*`);
    for (const it of meal.items) {
      const food = foods.get(it.foodId);
      if (!food) continue;
      const grams = itemGrams(it, food);
      const m = it.unit === 'g' ? null : food.measures.find((x) => x.id === it.unit);
      lines.push(`• ${describeItem(food.name, m ? measureWithQty(it.quantity, m.label) : null, grams)}`);
      const kcal = itemMacros(it, foods).kcal;
      for (const sid of it.substitutes) {
        const s = foods.get(sid);
        if (!s) continue;
        const sg = equivalentGrams(kcal, s);
        lines.push(`   ou ${describeItem(s.name, householdLabel(s, sg), sg)}`);
      }
    }
    if (meal.notes) lines.push(`_${meal.notes}_`);
    lines.push('');
  }
  if (p.supplements.length) {
    lines.push('*Suplementação*');
    p.supplements.forEach((s) => lines.push(`• ${s.substance}: ${fmtQty(s.dose)} ${s.unit}, ${s.schedule} (${s.duration})`));
    lines.push('');
  }
  lines.push(`${pro.name} · ${pro.council}`);
  return lines.join('\n');
}

export function whatsappPlanLink(p: Patient, foods: FoodIndex, pro: Professional) {
  return `https://wa.me/${p.phone}?text=${encodeURIComponent(planToText(p, foods, pro))}`;
}
