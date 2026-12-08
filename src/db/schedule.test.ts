/**
 * @jest-environment node
 */
import { planOn } from '../lib/schedule';
import { validateExport } from './repos';
import { createTestDb } from './testing';

// 2026-12-07 is a Monday.
const MON = '2026-12-07';
const WED = '2026-12-09';

async function setup() {
  const t = await createTestDb();
  const [backChest, arms] = t.repos.templates.list().map((d) => d.template);
  return { ...t, r: t.repos, backChest: backChest!, arms: arms! };
}

describe('weekly schedule', () => {
  it('saves a plan from today, keeping earlier days on the plan they had', async () => {
    const { r, raw, backChest, arms } = await setup();
    expect(r.schedule.save({ 1: [backChest.id], 4: [arms.id] }, MON)).toBe(true);
    expect(r.schedule.week(MON)[1]).toEqual([backChest.id]);

    // Same plan again: nothing to save.
    expect(r.schedule.save({ 1: [backChest.id], 4: [arms.id] }, WED)).toBe(false);

    // A change on Wednesday starts a new version; Monday keeps its plan.
    r.schedule.save({ 1: [arms.id], 3: [backChest.id, arms.id] }, WED);
    const versions = r.schedule.versions();
    expect(versions.map((v) => v.effectiveFrom)).toEqual([MON, WED]);
    expect(planOn(versions, MON).map((p) => p.name)).toEqual(['Back & Chest']);
    expect(planOn(versions, '2026-12-14').map((p) => p.name)).toEqual(['Arms']);
    expect(planOn(versions, WED).map((p) => p.name)).toEqual(['Back & Chest', 'Arms']);

    // Edits later the same day replace that day's version.
    r.schedule.save({ 5: [arms.id] }, WED);
    expect(r.schedule.versions().map((v) => v.effectiveFrom)).toEqual([MON, WED]);
    expect(raw.exec('select count(*) from schedule_items')[0]!.values[0]![0]).toBe(3);

    // Going back to the earlier plan the same day drops the extra version.
    r.schedule.save({ 1: [backChest.id], 4: [arms.id] }, WED);
    expect(r.schedule.versions().map((v) => v.effectiveFrom)).toEqual([MON]);
  });

  it('ignores unknown templates and repeats, and stores nothing for an empty first plan', async () => {
    const { r, arms } = await setup();
    expect(r.schedule.save({ 2: [arms.id, arms.id, 999] }, MON)).toBe(true);
    expect(r.schedule.week(MON)[2]).toEqual([arms.id]);
    r.schedule.save({}, MON);
    expect(r.schedule.versions()).toEqual([]);
  });

  it('follows renames, and takes a deleted template off the plan from that day only', async () => {
    const { r, backChest, arms } = await setup();
    r.schedule.save({ 1: [backChest.id], 4: [arms.id] }, '2026-11-30');
    r.templates.save({ id: arms.id, name: 'Big Arms', items: r.templates.get(arms.id)!.items.map((i) => ({ ...i.item })) });
    expect(planOn(r.schedule.versions(), '2026-12-10').map((p) => p.name)).toEqual(['Big Arms']);

    r.templates.remove(arms.id, WED);
    const versions = r.schedule.versions();
    // The Thursday before still had Big Arms planned (kept by name); from Wednesday on it's gone.
    expect(planOn(versions, '2026-12-03')).toEqual([{ weekday: 4, templateId: null, name: 'Big Arms', position: 0 }]);
    expect(planOn(versions, '2026-12-10')).toEqual([]);
    expect(r.schedule.week(WED)[1]).toEqual([backChest.id]);
  });

  it('is exported, imported and reset; older exports import without it', async () => {
    const { r, arms } = await setup();
    r.schedule.save({ 6: [arms.id] }, MON);
    const tables = JSON.parse(JSON.stringify(r.data.exportTables()));
    expect(tables.schedules).toHaveLength(1);
    expect(tables.schedule_items).toHaveLength(1);
    r.data.resetAll();
    expect(r.schedule.versions()).toEqual([]);
    r.data.importTables(validateExport({ format: 'plus-ultra', version: 4, exportedAt: 'now', tables, photos: {} }));
    expect(r.schedule.week(MON)[6]).toEqual([arms.id]);

    const { schedules: _s, schedule_items: _i, ...v3 } = tables;
    r.data.importTables(validateExport({ format: 'plus-ultra', version: 3, exportedAt: 'now', tables: v3, photos: {} }));
    expect(r.schedule.versions()).toEqual([]);
  });
});

describe('food dates', () => {
  it('lists dates with anything logged in a range', async () => {
    const { r } = await setup();
    r.diary.quickAdd({ date: '2026-12-01', meal: 'lunch', name: 'Sandwich', kcal: 400 });
    r.diary.quickAdd({ date: '2026-12-01', meal: 'dinner', name: 'Pasta', kcal: 600 });
    r.diary.quickAdd({ date: '2026-12-20', meal: 'lunch', name: 'Soup', kcal: 200 });
    r.diary.quickAdd({ date: '2027-01-02', meal: 'lunch', name: 'Soup', kcal: 200 });
    expect(r.diary.datesWithEntries('2026-12-01', '2026-12-31').sort()).toEqual(['2026-12-01', '2026-12-20']);
  });
});
