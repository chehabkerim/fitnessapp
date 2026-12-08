// Foods (Open Food Facts cache + your own) and the food log (diary entries by date and meal).
import { and, asc, between, desc, eq, isNotNull, max, or, sql } from 'drizzle-orm';

import { addDays } from '../../lib/dates';
import { MEALS, type FoodUnit, type Meal } from '../../lib/domain';
import { nutrientsFor, scaleNutrients, sumNutrients, type FoodInput, type Nutrients } from '../../lib/nutrition';
import { foodEntries, foods, type FoodEntryRow, type FoodRow } from '../schema';
import type { RepoCtx } from './context';

export interface MealLog {
  meal: Meal;
  entries: FoodEntryRow[];
  totals: Nutrients;
}

export interface DayLog {
  date: string;
  meals: MealLog[];
  totals: Nutrients;
  entryCount: number;
}

export class FoodUnitError extends Error {}

const LIST_LIMIT = 30;
const nutrientsOf = (r: Pick<FoodEntryRow, 'kcal' | 'protein' | 'carbs' | 'fat'>): Nutrients => ({ kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat });
const foodValues = (f: FoodInput) => ({
  barcode: f.barcode,
  name: f.name.trim(),
  brand: f.brand?.trim() || null,
  basis: f.basis,
  measure: f.measure,
  servingSize: f.servingSize && f.servingSize > 0 ? f.servingSize : null,
  servingLabel: f.servingLabel?.trim() || null,
  kcal: f.kcal,
  protein: f.protein,
  carbs: f.carbs,
  fat: f.fat,
});

export function foodRepo({ db, changed }: RepoCtx) {
  const get = (id: number): FoodRow | undefined => db.select().from(foods).where(eq(foods.id, id)).get();
  const byBarcode = (barcode: string): FoodRow | undefined => db.select().from(foods).where(eq(foods.barcode, barcode)).get();

  return {
    get,
    byBarcode,

    /** Foods you've used most recently (anything logged at least once). */
    recents: (): FoodRow[] => db.select().from(foods).where(isNotNull(foods.lastUsedAt)).orderBy(desc(foods.lastUsedAt)).limit(LIST_LIMIT).all(),
    favourites: (): FoodRow[] => db.select().from(foods).where(eq(foods.isFavourite, true)).orderBy(asc(foods.name)).all(),
    /** Foods you made in the app. */
    mine: (): FoodRow[] => db.select().from(foods).where(eq(foods.source, 'custom')).orderBy(asc(foods.name)).all(),

    /** Saved foods whose name or brand contains the query (case-insensitive), most used first. */
    search(query: string): FoodRow[] {
      const q = query.trim();
      if (!q) return [];
      const pattern = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
      return db
        .select()
        .from(foods)
        .where(or(sql`${foods.name} like ${pattern} escape '\\'`, sql`${foods.brand} like ${pattern} escape '\\'`))
        .orderBy(desc(foods.useCount), asc(foods.name))
        .limit(LIST_LIMIT)
        .all();
    },

    /** Saves an Open Food Facts product (updating the cached copy if it's there). Returns its id. */
    saveFromOff(input: FoodInput): number {
      const existing = input.barcode ? byBarcode(input.barcode) : undefined;
      if (existing) {
        // Keep your own edits to foods you made; refresh cached products.
        if (existing.source === 'off') db.update(foods).set({ ...foodValues(input), updatedAt: Date.now() }).where(eq(foods.id, existing.id)).run();
        changed();
        return existing.id;
      }
      const [row] = db.insert(foods).values({ ...foodValues(input), source: 'off' }).returning({ id: foods.id }).all();
      changed();
      return row!.id;
    },

    /** A food you make (e.g. from a label or a recipe). The barcode is optional. */
    create(input: FoodInput): number {
      const [row] = db.insert(foods).values({ ...foodValues(input), source: 'custom' }).returning({ id: foods.id }).all();
      changed();
      return row!.id;
    },

    /** Edits a food. Logged entries keep the values they were logged with. */
    update(id: number, input: FoodInput) {
      db.update(foods).set({ ...foodValues(input), source: 'custom', updatedAt: Date.now() }).where(eq(foods.id, id)).run();
      changed();
    },

    setFavourite(id: number, isFavourite: boolean) {
      db.update(foods).set({ isFavourite, updatedAt: Date.now() }).where(eq(foods.id, id)).run();
      changed();
    },

    /** Deletes a food; entries logged with it stay (with their own values). */
    remove(id: number) {
      db.delete(foods).where(eq(foods.id, id)).run();
      changed();
    },
  };
}

export function diaryRepo({ db, changed }: RepoCtx) {
  const entry = (id: number) => db.select().from(foodEntries).where(eq(foodEntries.id, id)).get();
  const nextPosition = (date: string, meal: Meal) =>
    (db.select({ p: max(foodEntries.position) }).from(foodEntries).where(and(eq(foodEntries.date, date), eq(foodEntries.meal, meal))).get()?.p ?? -1) + 1;
  const touchFood = (foodId: number, now: number) =>
    db.update(foods).set({ lastUsedAt: now, useCount: sql`${foods.useCount} + 1` }).where(eq(foods.id, foodId)).run();

  const values = (food: FoodRow, amount: number, unit: FoodUnit) => {
    const n = nutrientsFor(food, amount, unit);
    if (!n) throw new FoodUnitError(`${food.name} can't be logged in ${unit === 'serving' ? 'servings' : unit}.`);
    return { name: food.name, brand: food.brand, amount, unit, ...n };
  };

  return {
    /** Everything logged on a date, by meal, with totals. */
    day(date: string): DayLog {
      const rows = db.select().from(foodEntries).where(eq(foodEntries.date, date)).orderBy(asc(foodEntries.position), asc(foodEntries.id)).all();
      const meals = MEALS.map((meal) => {
        const entries = rows.filter((r) => r.meal === meal);
        return { meal, entries, totals: sumNutrients(entries.map(nutrientsOf)) };
      });
      return { date, meals, totals: sumNutrients(rows.map(nutrientsOf)), entryCount: rows.length };
    },

    get: entry,

    /** Logs an amount of a food. */
    add(input: { date: string; meal: Meal; foodId: number; amount: number; unit: FoodUnit }, now = Date.now()): number {
      const food = db.select().from(foods).where(eq(foods.id, input.foodId)).get();
      if (!food) throw new Error('That food no longer exists.');
      const id = db.transaction(() => {
        const [row] = db
          .insert(foodEntries)
          .values({ date: input.date, meal: input.meal, position: nextPosition(input.date, input.meal), foodId: food.id, ...values(food, input.amount, input.unit) })
          .returning({ id: foodEntries.id })
          .all();
        touchFood(food.id, now);
        return row!.id;
      });
      changed();
      return id;
    },

    /** Logs calories (and macros if you know them) without a food: a restaurant meal, a guess. */
    quickAdd(input: { date: string; meal: Meal; name?: string; kcal: number; protein?: number | null; carbs?: number | null; fat?: number | null }): number {
      const [row] = db
        .insert(foodEntries)
        .values({
          date: input.date,
          meal: input.meal,
          position: nextPosition(input.date, input.meal),
          name: input.name?.trim() || 'Quick add',
          amount: 1,
          unit: 'serving',
          kcal: input.kcal,
          protein: input.protein ?? null,
          carbs: input.carbs ?? null,
          fat: input.fat ?? null,
        })
        .returning({ id: foodEntries.id })
        .all();
      changed();
      return row!.id;
    },

    /**
     * Changes an entry's amount (and unit) or meal. Recalculated from its food when the food still exists;
     * otherwise scaled from its own values (same unit only).
     */
    update(id: number, patch: { amount?: number; unit?: FoodUnit; meal?: Meal }) {
      const e = entry(id);
      if (!e) return;
      const amount = patch.amount ?? e.amount;
      const unit = patch.unit ?? e.unit;
      let next: Partial<FoodEntryRow> = {};
      if (amount !== e.amount || unit !== e.unit) {
        const food = e.foodId != null ? db.select().from(foods).where(eq(foods.id, e.foodId)).get() : undefined;
        if (food) next = values(food, amount, unit);
        else if (unit === e.unit && e.amount > 0) next = { amount, ...scaleNutrients(nutrientsOf(e), amount / e.amount) };
        else throw new FoodUnitError('This entry can only be changed in its own unit.');
      }
      if (patch.meal && patch.meal !== e.meal) Object.assign(next, { meal: patch.meal, position: nextPosition(e.date, patch.meal) });
      db.update(foodEntries).set({ ...next, updatedAt: Date.now() }).where(eq(foodEntries.id, id)).run();
      changed();
    },

    remove(id: number) {
      db.delete(foodEntries).where(eq(foodEntries.id, id)).run();
      changed();
    },

    /** Copies a meal from another day (yesterday by default) to the end of the same meal. Returns how many were copied. */
    copyMeal(toDate: string, meal: Meal, fromDate = addDays(toDate, -1), now = Date.now()): number {
      const source = db.select().from(foodEntries).where(and(eq(foodEntries.date, fromDate), eq(foodEntries.meal, meal))).orderBy(asc(foodEntries.position)).all();
      if (!source.length) return 0;
      db.transaction(() => {
        let position = nextPosition(toDate, meal);
        for (const e of source) {
          db.insert(foodEntries)
            .values({ date: toDate, meal, position: position++, foodId: e.foodId, name: e.name, brand: e.brand, amount: e.amount, unit: e.unit, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat })
            .run();
          if (e.foodId != null) touchFood(e.foodId, now);
        }
      });
      changed();
      return source.length;
    },

    /** Dates in a range (inclusive) with anything logged, for the calendar. */
    datesWithEntries(from: string, to: string): string[] {
      return db
        .selectDistinct({ date: foodEntries.date })
        .from(foodEntries)
        .where(between(foodEntries.date, from, to))
        .all()
        .map((r) => r.date);
    },

    /** Whether a meal has entries on a date (for "Copy yesterday's lunch"). */
    hasMeal: (date: string, meal: Meal) => !!db.select({ id: foodEntries.id }).from(foodEntries).where(and(eq(foodEntries.date, date), eq(foodEntries.meal, meal))).limit(1).get(),
  };
}

