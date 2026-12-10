/**
 * @jest-environment node
 */
import { validateExport, WeightInputError } from './repos';
import { createTestDb } from './testing';

describe('body weight log', () => {
  it('keeps one weigh-in per day, oldest first', async () => {
    const { repos: r } = await createTestDb();
    expect(r.weight.all()).toEqual([]);
    r.weight.log('2026-12-10', 78.4);
    r.weight.log('2026-12-08', 79);
    r.weight.log('2026-12-10', 78.2); // weighed again: replaces this morning's
    expect(r.weight.all()).toEqual([
      { date: '2026-12-08', kg: 79 },
      { date: '2026-12-10', kg: 78.2 },
    ]);
    expect(r.weight.on('2026-12-10')).toEqual({ date: '2026-12-10', kg: 78.2 });
    expect(r.weight.on('2026-12-09')).toBeNull();
  });

  it('edits, moves and removes weigh-ins', async () => {
    const { repos: r } = await createTestDb();
    r.weight.log('2026-12-08', 79);
    r.weight.log('2026-12-09', 78.8);
    r.weight.update('2026-12-09', { date: '2026-12-09', kg: 78.6 });
    expect(r.weight.on('2026-12-09')?.kg).toBe(78.6);
    // Moving onto a day that has one replaces it.
    r.weight.update('2026-12-09', { date: '2026-12-08', kg: 78.5 });
    expect(r.weight.all()).toEqual([{ date: '2026-12-08', kg: 78.5 }]);
    r.weight.remove('2026-12-08');
    expect(r.weight.all()).toEqual([]);
  });

  it('refuses typos and bad dates', async () => {
    const { repos: r } = await createTestDb();
    expect(() => r.weight.log('2026-12-10', 7.8)).toThrow(WeightInputError);
    expect(() => r.weight.log('2026-12-10', 780)).toThrow(WeightInputError);
    expect(() => r.weight.log('10/12/2026', 78)).toThrow(WeightInputError);
    expect(() => r.weight.log('2026-12-10', Number.NaN)).toThrow(WeightInputError);
    expect(r.weight.all()).toEqual([]);
  });

  it('travels in exports, imports older exports without it, and is cleared by reset', async () => {
    const { repos: r } = await createTestDb();
    r.weight.log('2026-12-10', 78.4);
    const tables = r.data.exportTables();
    expect(tables.body_weights).toHaveLength(1);

    const { repos: other } = await createTestDb();
    other.data.importTables(validateExport({ format: 'plus-ultra', version: 5, exportedAt: 'now', tables, photos: {} }));
    expect(other.weight.all()).toEqual([{ date: '2026-12-10', kg: 78.4 }]);

    const { body_weights: _, ...older } = tables;
    other.data.importTables(validateExport({ format: 'plus-ultra', version: 4, exportedAt: 'now', tables: older, photos: {} }));
    expect(other.weight.all()).toEqual([]);

    r.data.resetAll();
    expect(r.weight.all()).toEqual([]);
  });
});
