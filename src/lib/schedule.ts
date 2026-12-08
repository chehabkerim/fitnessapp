// The weekly schedule: which templates are planned on which weekday, and how each calendar day turned out.
// Pure functions; the repository (src/db/repos/schedule.ts) stores the versions.

import { addDays, parseLocalDate, weekStart } from './dates';

/** Monday = 1 … Sunday = 7. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
export const WEEKDAY_NAMES: Record<Weekday, string> = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday' };
export const WEEKDAY_SHORT: Record<Weekday, string> = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' };

export interface PlannedItem {
  weekday: Weekday;
  /** null once the template was deleted (the day keeps its name). */
  templateId: number | null;
  name: string;
  position: number;
}

/** A schedule version: the plan from `effectiveFrom` until the next version starts. */
export interface ScheduleVersion {
  effectiveFrom: string; // YYYY-MM-DD
  items: PlannedItem[];
}

/** Template ids per weekday, in order: what the builder edits and saves. */
export type WeekPlan = Record<Weekday, number[]>;

export function weekdayOf(date: string): Weekday {
  return (((parseLocalDate(date).getDay() + 6) % 7) + 1) as Weekday;
}

export function emptyWeek(): WeekPlan {
  return { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
}

/** The version in force on a date (versions in any order); null before the first one. */
export function versionOn(versions: ScheduleVersion[], date: string): ScheduleVersion | null {
  let found: ScheduleVersion | null = null;
  for (const v of versions) if (v.effectiveFrom <= date && (!found || v.effectiveFrom > found.effectiveFrom)) found = v;
  return found;
}

/** What was (or is) planned on a date, in order. Empty: a rest day, or no schedule then. */
export function planOn(versions: ScheduleVersion[], date: string): PlannedItem[] {
  const v = versionOn(versions, date);
  if (!v) return [];
  const day = weekdayOf(date);
  return v.items.filter((i) => i.weekday === day).sort((a, b) => a.position - b.position);
}

/** The builder's view of a version: template ids per weekday (deleted templates left out). */
export function weekPlanOf(version: ScheduleVersion | null): WeekPlan {
  const week = emptyWeek();
  if (!version) return week;
  for (const i of [...version.items].sort((a, b) => a.position - b.position)) if (i.templateId != null) week[i.weekday].push(i.templateId);
  return week;
}

export function isEmptyWeek(week: WeekPlan): boolean {
  return WEEKDAYS.every((d) => week[d].length === 0);
}

export function sameWeek(a: WeekPlan, b: WeekPlan): boolean {
  return WEEKDAYS.every((d) => a[d].length === b[d].length && a[d].every((id, i) => b[d][i] === id));
}

/** A clean plan: known templates only, each at most once a day. */
export function normaliseWeek(week: Partial<Record<number, number[]>>, known: Set<number>): WeekPlan {
  const out = emptyWeek();
  for (const d of WEEKDAYS) out[d] = [...new Set(week[d] ?? [])].filter((id) => known.has(id));
  return out;
}

/** Whether any version plans anything: the schedule is in use. */
export function hasSchedule(versions: ScheduleVersion[], today: string): boolean {
  const v = versionOn(versions, today);
  return !!v && v.items.some((i) => i.templateId != null);
}

/** The next day after `from` (within a week) with planned templates, under the current plan. */
export function nextPlannedDay(versions: ScheduleVersion[], from: string): { date: string; items: PlannedItem[] } | null {
  for (let i = 1; i <= 7; i++) {
    const date = addDays(from, i);
    const items = planOn(versions, date).filter((p) => p.templateId != null);
    if (items.length) return { date, items };
  }
  return null;
}

/** "Tomorrow", "Thursday", or "next Monday" (a week from today). */
export function relativeDayLabel(date: string, today: string): string {
  if (date === addDays(today, 1)) return 'Tomorrow';
  const name = WEEKDAY_NAMES[weekdayOf(date)];
  return date === addDays(today, 7) ? `Next ${name}` : name;
}

/** How a calendar day turned out. */
export type DayKind = 'trained' | 'missed' | 'planned' | 'rest';

/**
 * trained: a finished workout that day (any workout counts); missed: a past day with something planned and no
 * workout; planned: today or later with something planned; rest: nothing planned (or no schedule then).
 */
export function dayKind(date: string, today: string, plannedCount: number, workouts: number): DayKind {
  if (workouts > 0) return 'trained';
  if (plannedCount === 0) return 'rest';
  return date < today ? 'missed' : 'planned';
}

/** Which planned templates are still to do on a day, given what was finished (by template, or by name for repeats). */
export function remainingPlan<T extends { templateId: number | null; name: string }>(plan: T[], done: { templateId: number | null; name: string | null }[]): T[] {
  const left = [...done];
  return plan.filter((p) => {
    const i = left.findIndex((w) => (p.templateId != null && w.templateId === p.templateId) || (w.templateId == null && w.name === p.name));
    if (i < 0) return true;
    left.splice(i, 1);
    return false;
  });
}

/** "2026-12" → the month's days as a Monday-start grid, padded with nulls to whole weeks. */
export function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const lead = weekdayOf(first) - 1;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export interface CalendarDay {
  date: string;
  kind: DayKind;
  workouts: number;
  planned: string[]; // template names planned that day
  food: boolean; // anything logged in the food log
  today: boolean;
}

export interface CalendarInput {
  versions: ScheduleVersion[];
  /** Finished workouts per date. */
  workoutsByDate: Map<string, number>;
  foodDates: Set<string>;
  today: string;
}

export function calendarDay(date: string, input: CalendarInput): CalendarDay {
  const planned = planOn(input.versions, date)
    // From today on, a deleted template is no longer planned; past days keep what was planned then.
    .filter((p) => date < input.today || p.templateId != null)
    .map((p) => p.name);
  const workouts = input.workoutsByDate.get(date) ?? 0;
  return { date, kind: dayKind(date, input.today, planned.length, workouts), workouts, planned, food: input.foodDates.has(date), today: date === input.today };
}

export function calendarMonth(month: string, input: CalendarInput): (CalendarDay | null)[] {
  return monthGrid(month).map((d) => (d ? calendarDay(d, input) : null));
}

export interface MonthSummary {
  workouts: number;
  /** Planned days up to today, and how many of them were trained. */
  plannedDays: number;
  plannedTrained: number;
}

export function monthSummary(days: (CalendarDay | null)[], today: string): MonthSummary {
  const out: MonthSummary = { workouts: 0, plannedDays: 0, plannedTrained: 0 };
  for (const d of days) {
    if (!d) continue;
    out.workouts += d.workouts;
    // Today counts once it's trained; an untrained today isn't missed yet.
    if (d.planned.length && (d.date < today || (d.date === today && d.workouts > 0))) {
      out.plannedDays += 1;
      if (d.workouts > 0) out.plannedTrained += 1;
    }
  }
  return out;
}

export interface Attendance {
  /** Days trained this week (Monday to Sunday), and the week's planned training days (0: no schedule). */
  week: { trained: number; planned: number };
  /** Days trained this calendar month, and ever. */
  month: number;
  total: number;
}

/** Counted in days, not workouts: two workouts in a day are one day trained. */
export function attendance(input: CalendarInput): Attendance {
  const start = weekStart(input.today);
  const week = { trained: 0, planned: 0 };
  for (let i = 0; i < 7; i++) {
    const d = calendarDay(addDays(start, i), input);
    if (d.workouts > 0) week.trained += 1;
    if (d.planned.length) week.planned += 1;
  }
  const month = input.today.slice(0, 7);
  let inMonth = 0;
  let total = 0;
  for (const [date, n] of input.workoutsByDate) {
    if (n <= 0) continue;
    total += 1;
    if (date.startsWith(month)) inMonth += 1;
  }
  return { week, month: inMonth, total };
}
