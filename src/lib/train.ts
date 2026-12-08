import { daysBetween, weekStart } from './dates';
import { hasSchedule, nextPlannedDay, planOn, remainingPlan, type ScheduleVersion } from './schedule';

export interface TemplateRef {
  id: number;
  name: string;
  position: number;
}

export interface FinishedRef {
  templateId: number | null;
  name: string | null;
  date: string; // YYYY-MM-DD
  startedAt: number;
}

export interface TemplateUsage<T extends TemplateRef> {
  template: T;
  lastDone: string | null;
}

/**
 * Orders templates for the Train screen: "Up next" first = the template done least recently
 * (never-done templates first, in template order), then the rest in the same order.
 * A finished workout counts for a template by its template id, or by name when it was a repeat.
 */
export function orderByUpNext<T extends TemplateRef>(templates: T[], finished: FinishedRef[]): TemplateUsage<T>[] {
  const lastDone = (t: T) =>
    finished
      .filter((w) => w.templateId === t.id || (w.templateId == null && w.name === t.name))
      .reduce<string | null>((max, w) => (max == null || w.date > max ? w.date : max), null);
  return templates
    .map((template) => ({ template, lastDone: lastDone(template) }))
    .sort((a, b) => {
      if (a.lastDone !== b.lastDone) {
        if (a.lastDone == null) return -1;
        if (b.lastDone == null) return 1;
        return a.lastDone < b.lastDone ? -1 : 1;
      }
      return a.template.position - b.template.position || a.template.id - b.template.id;
    });
}

/** "Last done today", "Last done yesterday", "Last done 4 days ago", "Not done yet". */
export function lastDoneLabel(lastDone: string | null, today: string): string {
  if (lastDone == null) return 'Not done yet';
  const days = Math.max(0, daysBetween(lastDone, today));
  if (days === 0) return 'Last done today';
  if (days === 1) return 'Last done yesterday';
  return `Last done ${days} days ago`;
}

export interface WeekTotals {
  workouts: number;
  volume: number;
  sets: number;
}

/** Totals for the Monday-start week containing `today`. */
export function weekTotals(rows: { date: string; volume: number; setsCompleted: number }[], today: string): WeekTotals {
  const start = weekStart(today);
  return rows
    .filter((r) => r.date >= start && r.date <= today)
    .reduce((t, r) => ({ workouts: t.workouts + 1, volume: t.volume + r.volume, sets: t.sets + r.setsCompleted }), { workouts: 0, volume: 0, sets: 0 });
}

export type TrainPlan<T extends TemplateRef> =
  /** No schedule: the template done least recently is up next. */
  | { kind: 'free'; upNext: TemplateUsage<T> | null; others: TemplateUsage<T>[] }
  /** Something planned today and not done yet; `alsoToday` more of today's plan lead the others. */
  | { kind: 'today'; upNext: TemplateUsage<T>; alsoToday: number; others: TemplateUsage<T>[] }
  /** Today's plan is done, or today is a rest day; the next planned day's templates lead the others. */
  | { kind: 'done' | 'rest'; next: { date: string; names: string[] } | null; others: TemplateUsage<T>[] };

/** What Train shows: the schedule (when there is one) decides what's up next. */
export function trainPlan<T extends TemplateRef>(templates: T[], finished: FinishedRef[], versions: ScheduleVersion[], today: string): TrainPlan<T> {
  const ordered = orderByUpNext(templates, finished);
  if (!hasSchedule(versions, today)) return { kind: 'free', upNext: ordered[0] ?? null, others: ordered.slice(1) };

  const usage = new Map(ordered.map((u) => [u.template.id, u]));
  const known = (p: { templateId: number | null }) => p.templateId != null && usage.has(p.templateId);
  const lead = (ids: number[]) => {
    const first = [...new Set(ids)].map((id) => usage.get(id)!);
    return [...first, ...ordered.filter((u) => !first.includes(u))];
  };

  const plan = planOn(versions, today).filter(known);
  const remaining = remainingPlan(plan, finished.filter((w) => w.date === today));
  if (remaining.length) {
    const [first, ...rest] = lead(remaining.map((p) => p.templateId!));
    return { kind: 'today', upNext: first!, alsoToday: remaining.length - 1, others: rest };
  }
  const nextDay = nextPlannedDay(versions, today);
  const nextItems = nextDay?.items.filter(known) ?? [];
  return {
    kind: plan.length ? 'done' : 'rest',
    next: nextDay && nextItems.length ? { date: nextDay.date, names: nextItems.map((p) => usage.get(p.templateId!)!.template.name) } : null,
    others: lead(nextItems.map((p) => p.templateId!)),
  };
}
