/**
 * @jest-environment node
 */
import type { FoodInput } from '../lib/nutrition';
import { FoodUnitError, validateExport } from './repos';
import { createTestDb } from './testing';

const DAY = '2026-12-08';
const YESTERDAY = '2026-12-07';
const oats: FoodInput = { barcode: '5000000000001', name: 'Porridge oats', brand: 'Mill', basis: 'per100', measure: 'g', servingSize: 40, servingLabel: '40 g', kcal: 375, protein: 13, carbs: 60, fat: 7.5 };
const shake: FoodInput = { barcode: null, name: 'Protein shake', brand: null, basis: 'serving', measure: 'ml', servingSize: null, servingLabel: '1 scoop', kcal: 120, protein: 24, carbs: 3, fat: 1.5 };

async function setup() {
  const t = await createTestDb();
  return { ...t, r: t.repos };
}

describe('foods', () => {
  it('caches Open Food Facts products by barcode and refreshes them', async () => {
    const { r } = await setup();
    const id = r.foods.saveFromOff(oats);
    expect(r.foods.saveFromOff({ ...oats, kcal: 370 })).toBe(id);
    expect(r.foods.byBarcode('5000000000001')).toMatchObject({ id, source: 'off', kcal: 370, servingSize: 40 });
  });

  it('creates, edits, favourites, searches and deletes your own foods', async () => {
    const { r } = await setup();
    const id = r.foods.create(shake);
    r.foods.saveFromOff(oats);
    expect(r.foods.mine().map((f) => f.name)).toEqual(['Protein shake']);
    expect(r.foods.search('PROT').map((f) => f.name)).toEqual(['Protein shake']);
    expect(r.foods.search('mill').map((f) => f.name)).toEqual(['Porridge oats']); // brand matches too
    expect(r.foods.search('100%')).toEqual([]); // wildcards are literal
    r.foods.setFavourite(id, true);
    expect(r.foods.favourites().map((f) => f.id)).toEqual([id]);
    r.foods.update(id, { ...shake, kcal: 130 });
    expect(r.foods.get(id)!.kcal).toBe(130);
    r.foods.remove(id);
    expect(r.foods.get(id)).toBeUndefined();
  });
});

describe('food log', () => {
  it('logs amounts with their nutrition, by meal, with day totals', async () => {
    const { r } = await setup();
    const oatsId = r.foods.saveFromOff(oats);
    const shakeId = r.foods.create(shake);
    r.diary.add({ date: DAY, meal: 'breakfast', foodId: oatsId, amount: 80, unit: 'g' });
    r.diary.add({ date: DAY, meal: 'breakfast', foodId: shakeId, amount: 1, unit: 'serving' });
    r.diary.quickAdd({ date: DAY, meal: 'dinner', name: 'Pizza out', kcal: 900 });

    const day = r.diary.day(DAY);
    expect(day.entryCount).toBe(3);
    expect(day.totals).toEqual({ kcal: 300 + 120 + 900, protein: 10.4 + 24, carbs: 48 + 3, fat: 6 + 1.5 });
    const breakfast = day.meals.find((m) => m.meal === 'breakfast')!;
    expect(breakfast.entries.map((e) => [e.name, e.amount, e.unit, e.kcal])).toEqual([
      ['Porridge oats', 80, 'g', 300],
      ['Protein shake', 1, 'serving', 120],
    ]);
    expect(day.meals.map((m) => m.meal)).toEqual(['breakfast', 'lunch', 'dinner', 'snacks']);
    expect(day.meals.find((m) => m.meal === 'lunch')!.totals.kcal).toBe(0);
    // Used foods become recents
    expect(r.foods.recents().map((f) => f.name).sort()).toEqual(['Porridge oats', 'Protein shake']);
  });

  it('refuses a unit the food has no measure for', async () => {
    const { r } = await setup();
    const shakeId = r.foods.create(shake);
    expect(() => r.diary.add({ date: DAY, meal: 'lunch', foodId: shakeId, amount: 300, unit: 'ml' })).toThrow(FoodUnitError);
  });

  it('keeps logged values when the food is edited or deleted, and can still rescale them', async () => {
    const { r } = await setup();
    const oatsId = r.foods.saveFromOff(oats);
    const entryId = r.diary.add({ date: DAY, meal: 'breakfast', foodId: oatsId, amount: 40, unit: 'g' });
    r.foods.update(oatsId, { ...oats, kcal: 500 });
    expect(r.diary.get(entryId)!.kcal).toBe(150);
    // Changing the amount recalculates from the (edited) food
    r.diary.update(entryId, { amount: 100 });
    expect(r.diary.get(entryId)!.kcal).toBe(500);
    r.foods.remove(oatsId);
    expect(r.diary.get(entryId)).toMatchObject({ foodId: null, name: 'Porridge oats', kcal: 500 });
    r.diary.update(entryId, { amount: 50 });
    expect(r.diary.get(entryId)!.kcal).toBe(250);
    expect(() => r.diary.update(entryId, { unit: 'serving', amount: 1 })).toThrow(FoodUnitError);
  });

  it('moves an entry to another meal, and deletes it', async () => {
    const { r } = await setup();
    const id = r.diary.quickAdd({ date: DAY, meal: 'snacks', kcal: 200 });
    r.diary.update(id, { meal: 'lunch' });
    expect(r.diary.get(id)!.meal).toBe('lunch');
    r.diary.remove(id);
    expect(r.diary.day(DAY).entryCount).toBe(0);
  });

  it("copies yesterday's meal", async () => {
    const { r } = await setup();
    const oatsId = r.foods.saveFromOff(oats);
    r.diary.add({ date: YESTERDAY, meal: 'breakfast', foodId: oatsId, amount: 60, unit: 'g' });
    r.diary.quickAdd({ date: YESTERDAY, meal: 'breakfast', name: 'Coffee', kcal: 40 });
    expect(r.diary.hasMeal(YESTERDAY, 'breakfast')).toBe(true);
    expect(r.diary.copyMeal(DAY, 'breakfast')).toBe(2);
    expect(r.diary.day(DAY).meals[0]!.entries.map((e) => [e.name, e.kcal])).toEqual([
      ['Porridge oats', 225],
      ['Coffee', 40],
    ]);
    expect(r.diary.copyMeal(DAY, 'lunch')).toBe(0);
  });

  it('exports and imports foods and the log; older exports import without them', async () => {
    const { r } = await setup();
    const oatsId = r.foods.saveFromOff(oats);
    r.diary.add({ date: DAY, meal: 'breakfast', foodId: oatsId, amount: 40, unit: 'g' });
    const tables = JSON.parse(JSON.stringify(r.data.exportTables()));
    expect(tables.foods).toHaveLength(1);
    expect(tables.food_entries).toHaveLength(1);
    r.data.resetAll();
    expect(r.diary.day(DAY).entryCount).toBe(0);
    r.data.importTables(validateExport({ format: 'plus-ultra', version: 3, exportedAt: 'now', tables, photos: {} }));
    expect(r.diary.day(DAY).totals.kcal).toBe(150);

    const { foods: _f, food_entries: _e, ...v2 } = tables;
    r.data.importTables(validateExport({ format: 'plus-ultra', version: 2, exportedAt: 'now', tables: v2, photos: {} }));
    expect(r.diary.day(DAY).entryCount).toBe(0);
  });
});
