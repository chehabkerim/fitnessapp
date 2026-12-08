// Food log maths, all pure. A food's nutrition is given per its basis (per 100 g/ml, or per serving); an entry
// is an amount in grams/millilitres or servings. Entries store totals, so they never change after logging.
import type { FoodUnit, MeasureUnit, NutritionBasis } from './domain';

export interface Nutrients {
  kcal: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export interface FoodNutrition extends Nutrients {
  basis: NutritionBasis;
  /** g or ml: what the food is measured in. */
  measure: MeasureUnit;
  /** One serving, in the measure (null: unknown). */
  servingSize: number | null;
}

const EPS = 1e-9;
export const KJ_PER_KCAL = 4.184;

/** Units a food can be logged in: its measure when per 100 g/ml or the serving size is known; servings when a serving is defined. */
export function unitsFor(food: Pick<FoodNutrition, 'basis' | 'measure' | 'servingSize'>): FoodUnit[] {
  const hasServing = (food.servingSize ?? 0) > 0;
  if (food.basis === 'per100') return hasServing ? [food.measure, 'serving'] : [food.measure];
  return hasServing ? ['serving', food.measure] : ['serving'];
}

/** The default way to log a food: one serving when it has one, else 100 g/ml. */
export function defaultAmount(food: Pick<FoodNutrition, 'basis' | 'measure' | 'servingSize'>): { amount: number; unit: FoodUnit } {
  return unitsFor(food).includes('serving') ? { amount: 1, unit: 'serving' } : { amount: 100, unit: food.measure };
}

/** Nutrition for an amount of a food, or null when that unit can't be worked out for it. */
export function nutrientsFor(food: FoodNutrition, amount: number, unit: FoodUnit): Nutrients | null {
  if (!(amount >= 0) || !unitsFor(food).includes(unit)) return null;
  // How many "basis units" the amount is: hundreds of g/ml, or servings.
  let factor: number;
  if (food.basis === 'per100') factor = unit === 'serving' ? (food.servingSize! * amount) / 100 : amount / 100;
  else factor = unit === 'serving' ? amount : amount / food.servingSize!;
  return scaleNutrients(food, factor);
}

export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  const s = (v: number | null) => (v == null ? null : v * factor);
  return { kcal: n.kcal * factor, protein: s(n.protein), carbs: s(n.carbs), fat: s(n.fat) };
}

/** Sum of entries. A macro is null only when no entry has it. */
export function sumNutrients(list: Nutrients[]): Nutrients {
  const add = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : a + b);
  return list.reduce<Nutrients>((t, n) => ({ kcal: t.kcal + n.kcal, protein: add(t.protein, n.protein), carbs: add(t.carbs, n.carbs), fat: add(t.fat, n.fat) }), {
    kcal: 0,
    protein: null,
    carbs: null,
    fat: null,
  });
}

/** Share of energy from each macro (protein and carbs 4 kcal/g, fat 9 kcal/g), as fractions; null when there are no macros. */
export function macroSplit(n: Nutrients): { protein: number; carbs: number; fat: number } | null {
  const p = (n.protein ?? 0) * 4;
  const c = (n.carbs ?? 0) * 4;
  const f = (n.fat ?? 0) * 9;
  const total = p + c + f;
  return total > EPS ? { protein: p / total, carbs: c / total, fat: f / total } : null;
}

/** Whole kcal: 249.6 → "250". */
export const formatKcal = (kcal: number) => Math.round(kcal + EPS).toLocaleString('en-GB');

/** Grams of a macro: one decimal under 10, whole above ("4.5", "23"); "–" when unknown. */
export function formatGrams(g: number | null): string {
  if (g == null) return '–';
  if (g < 10) {
    const r = Math.round(g * 10 + EPS) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }
  return String(Math.round(g + EPS));
}

/** "150 g", "250 ml", "1 serving", "1.5 servings" (with the serving label when there is one: "2 × 1 bar"). */
export function formatAmount(amount: number, unit: FoodUnit, servingLabel?: string | null): string {
  const n = Number.isInteger(amount) ? String(amount) : String(Math.round(amount * 100) / 100);
  if (unit !== 'serving') return `${n} ${unit}`;
  if (servingLabel && !/^\d/.test(servingLabel)) return amount === 1 ? servingLabel : `${n} × ${servingLabel}`;
  return `${n} ${amount === 1 ? 'serving' : 'servings'}`;
}

/** Parses a serving size like "30 g", "1 bar (40 g)", "250ml", "1 cup (240 mL)" into an amount and unit. */
export function parseServingSize(text: string | null | undefined): { size: number; measure: MeasureUnit } | null {
  if (!text) return null;
  const all = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(g|gr|grams?|ml|mL|cl|l)\b/gi)];
  const m = all[all.length - 1];
  if (!m) return null;
  const value = Number(m[1]!.replace(',', '.'));
  const unit = m[2]!.toLowerCase();
  if (!(value > 0)) return null;
  if (unit === 'cl') return { size: value * 10, measure: 'ml' };
  if (unit === 'l') return { size: value * 1000, measure: 'ml' };
  return { size: value, measure: unit === 'ml' ? 'ml' : 'g' };
}

// ── Open Food Facts ──────────────────────────────────────────────────────────────────────────────────

/** A food ready to save, from Open Food Facts or a form. */
export interface FoodInput extends FoodNutrition {
  barcode: string | null;
  name: string;
  brand: string | null;
  servingLabel: string | null;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * Normalises an Open Food Facts product (the `product` object of the product API, or a search hit) into a food.
 * Uses the per-100 g/ml values when present, else per-serving ones. Energy in kJ is converted when kcal is missing.
 * Returns null when there's no name or no energy value: such a product can't be logged without editing.
 */
export function foodFromOff(product: unknown, barcode?: string): FoodInput | null {
  if (typeof product !== 'object' || product == null) return null;
  const p = product as Record<string, unknown>;
  const n = (typeof p.nutriments === 'object' && p.nutriments != null ? p.nutriments : {}) as Record<string, unknown>;
  // Names: the main one, then the product's own language, English, any other language, then a stand-in
  // (a product with nutrition is still loggable; you can rename it under Edit food).
  const lc = str(p.lc) ?? str(p.lang);
  const anyLang = Object.keys(p)
    .filter((k) => /^product_name_[a-z]{2}$/.test(k))
    .map((k) => str(p[k]))
    .find(Boolean);
  const brandName = str(p.brands)?.split(',')[0]?.trim() ?? null;
  const code = str(p.code) ?? barcode ?? null;
  const name =
    str(p.product_name) ??
    (lc ? str(p[`product_name_${lc}`]) : null) ??
    str(p.product_name_en) ??
    anyLang ??
    str(p.abbreviated_product_name) ??
    str(p.generic_name) ??
    (brandName ? `${brandName} product` : code ? `Product ${code}` : null);
  if (!name) return null;

  const energy = (suffix: string) => num(n[`energy-kcal${suffix}`]) ?? (num(n[`energy-kj${suffix}`]) ?? num(n[`energy${suffix}`])) ?? null;
  const kcalFrom = (suffix: string) => {
    const kcal = num(n[`energy-kcal${suffix}`]);
    if (kcal != null) return kcal;
    const kj = num(n[`energy-kj${suffix}`]) ?? num(n[`energy${suffix}`]);
    return kj == null ? null : kj / KJ_PER_KCAL;
  };
  const per100 = energy('_100g') != null;
  const suffix = per100 ? '_100g' : '_serving';
  const kcal = kcalFrom(suffix);
  if (kcal == null) return null;

  const servingText = str(p.serving_size);
  const parsed = parseServingSize(servingText);
  const servingQty = num(p.serving_quantity);
  const qtyUnit = str(p.serving_quantity_unit)?.toLowerCase();
  const measure: MeasureUnit = qtyUnit === 'ml' || (!qtyUnit && parsed?.measure === 'ml') ? 'ml' : 'g';
  const servingSize = servingQty && servingQty > 0 ? servingQty : (parsed?.size ?? null);
  // Per-serving values are only usable when a serving is defined (it always is when OFF gives *_serving values).
  const brand = brandName;

  return {
    barcode: code,
    name,
    brand,
    basis: per100 ? 'per100' : 'serving',
    measure,
    servingSize,
    servingLabel: servingText,
    kcal,
    protein: num(n[`proteins${suffix}`]),
    carbs: num(n[`carbohydrates${suffix}`]),
    fat: num(n[`fat${suffix}`]),
  };
}

/**
 * Expands an 8-digit UPC-E code (number system 0 or 1) to its 12-digit UPC-A form, which is how Open Food Facts
 * stores those products. Returns null for anything that isn't UPC-E shaped.
 */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [ns, d1, d2, d3, d4, d5, d6, check] = code.split('') as [string, string, string, string, string, string, string, string];
  const body =
    d6 === '0' || d6 === '1' || d6 === '2'
      ? `${d1}${d2}${d6}0000${d3}${d4}${d5}`
      : d6 === '3'
        ? `${d1}${d2}${d3}00000${d4}${d5}`
        : d6 === '4'
          ? `${d1}${d2}${d3}${d4}00000${d5}`
          : `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${ns}${body}${check}`;
}

/** Normalises a barcode: digits only; 12-digit UPC-A gets the leading 0 it has as EAN-13. */
export function normaliseBarcode(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  if (d.length < 6 || d.length > 14) return null;
  return d.length === 12 ? `0${d}` : d;
}
