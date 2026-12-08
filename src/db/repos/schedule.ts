// The weekly schedule, stored as versions (see src/lib/schedule.ts for the rules).
import { asc, eq, gt } from 'drizzle-orm';

import { addDays, toLocalDate } from '../../lib/dates';
import { normaliseWeek, sameWeek, versionOn, weekPlanOf, WEEKDAYS, type ScheduleVersion, type Weekday, type WeekPlan } from '../../lib/schedule';
import { scheduleItems, schedules, templates } from '../schema';
import type { AppDb } from '../types';
import type { RepoCtx } from './context';

/** Every version, oldest first. Item names follow the template (renames show); a deleted template keeps its saved name. */
export function loadSchedule(db: AppDb): ScheduleVersion[] {
  const versions = db.select().from(schedules).orderBy(asc(schedules.effectiveFrom)).all();
  if (!versions.length) return [];
  const items = db
    .select({ item: scheduleItems, liveName: templates.name })
    .from(scheduleItems)
    .leftJoin(templates, eq(templates.id, scheduleItems.templateId))
    .orderBy(asc(scheduleItems.weekday), asc(scheduleItems.position))
    .all();
  return versions.map((v) => ({
    effectiveFrom: v.effectiveFrom,
    items: items
      .filter((r) => r.item.scheduleId === v.id)
      .map((r) => ({ weekday: r.item.weekday as Weekday, templateId: r.item.templateId, name: r.liveName ?? r.item.templateName, position: r.item.position })),
  }));
}

/**
 * Saves the plan as the version in force from `today` (replacing a version saved earlier today). Returns false when
 * nothing changed. Runs inside the caller's transaction when there is one.
 */
export function writeSchedule(db: AppDb, week: Partial<Record<number, number[]>>, today: string): boolean {
  const all = db.select({ id: templates.id, name: templates.name }).from(templates).all();
  const names = new Map(all.map((t) => [t.id, t.name]));
  const clean = normaliseWeek(week, new Set(names.keys()));
  const versions = loadSchedule(db);
  const current = versionOn(versions, today);
  if (sameWeek(weekPlanOf(current), clean) && !current?.items.some((i) => i.templateId == null)) return false;

  // A clock moved backwards could leave versions "in the future": the new plan replaces them.
  db.delete(schedules).where(gt(schedules.effectiveFrom, today)).run();
  db.delete(schedules).where(eq(schedules.effectiveFrom, today)).run();
  // Back to exactly the plan before today: no new version needed.
  const before = versionOn(versions, addDays(today, -1));
  const empty = WEEKDAYS.every((d) => clean[d].length === 0);
  if ((before && sameWeek(weekPlanOf(before), clean) && !before.items.some((i) => i.templateId == null)) || (!before && empty)) return true;

  const id = db.insert(schedules).values({ effectiveFrom: today }).returning({ id: schedules.id }).all()[0]!.id;
  for (const d of WEEKDAYS) clean[d].forEach((templateId, position) => db.insert(scheduleItems).values({ scheduleId: id, weekday: d, templateId, templateName: names.get(templateId)!, position }).run());
  return true;
}

/** Before a template is deleted: take it off the current plan from today, so later days aren't judged against it. */
export function dropTemplateFromSchedule(db: AppDb, templateId: number, today: string) {
  const current = versionOn(loadSchedule(db), today);
  if (!current?.items.some((i) => i.templateId === templateId)) return;
  const week = weekPlanOf(current);
  for (const d of WEEKDAYS) week[d] = week[d].filter((id) => id !== templateId);
  writeSchedule(db, week, today);
}

export function scheduleRepo({ db, changed }: RepoCtx) {
  return {
    /** Every version, oldest first. */
    versions: () => loadSchedule(db),

    /** The plan in force today, as template ids per weekday. */
    week(today = toLocalDate()): WeekPlan {
      return weekPlanOf(versionOn(loadSchedule(db), today));
    },

    /** Saves the plan from today on. Past days keep the plan they had. */
    save(week: Partial<Record<number, number[]>>, today = toLocalDate()): boolean {
      const did = db.transaction(() => writeSchedule(db, week, today));
      if (did) changed();
      return did;
    },
  };
}
