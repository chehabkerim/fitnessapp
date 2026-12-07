// Gym log import (pure). Reads the JSON export of a free-text gym log and plans the workouts to create:
// one workout per session, one workout exercise per logged exercise and canonical exercise, one set per variant.
// Shape: { units: "kg", sessions: [{ date, day, note, exercises: [{ done, pr, raw, variants: [{ name, weight_kg, reps }] }] }] }
import { exerciseForName, normalizeName, type Canonical } from './canonical';

export class GymLogError extends Error {}

export interface PlannedSet {
  weightKg: number;
  reps: number | null;
  completed: boolean;
}

export interface PlannedEntry {
  exercise: Canonical;
  /** The logged name of the first variant (or the raw line when there were no variants). */
  loggedName: string;
  raw: string | null;
  done: boolean;
  pr: boolean;
  /** Variants with a weight, in logged order (variants without a weight are skipped). */
  sets: PlannedSet[];
}

export interface PlannedSession {
  /** Stable per session: date plus its position among that date's sessions, so re-importing skips it. */
  importKey: string;
  date: string;
  name: string | null;
  notes: string | null;
  /** Local 18:00 on the date (plus a minute per earlier session that day); the log has no times. */
  startedAt: number;
  entries: PlannedEntry[];
}

export interface GymLogPlan {
  sessions: PlannedSession[];
  /** Variants left out because they had no weight. */
  skippedVariants: number;
  /** Logged names that matched no canonical exercise and became their own exercise. */
  unmapped: string[];
}

const LB = 0.45359237;
const WEEKDAY = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v != null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function toReps(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseInt(v.match(/\d+/)?.[0] ?? '', 10) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function toWeight(v: unknown, factor: number): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * factor * 1000) / 1000 : null;
}

/** Validates the file and plans every session (nothing is written here). Throws GymLogError on a bad shape. */
export function planGymLog(data: unknown): GymLogPlan {
  if (!isObject(data) || !Array.isArray(data.sessions)) throw new GymLogError('This file isn’t a gym log: it has no "sessions" list.');
  const units = typeof data.units === 'string' ? data.units.toLowerCase() : 'kg';
  if (!['kg', 'lb', 'lbs'].includes(units)) throw new GymLogError(`Unknown units "${String(data.units)}".`);
  const factor = units === 'kg' ? 1 : LB;

  const perDate = new Map<string, number>();
  const unmapped = new Set<string>();
  let skippedVariants = 0;
  const sessions: PlannedSession[] = data.sessions.map((raw, i) => {
    if (!isObject(raw)) throw new GymLogError(`Session ${i + 1} isn’t an object.`);
    const date = typeof raw.date === 'string' ? raw.date.slice(0, 10) : '';
    if (!DATE.test(date)) throw new GymLogError(`Session ${i + 1} has no valid date.`);
    const index = perDate.get(date) ?? 0;
    perDate.set(date, index + 1);
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const day = text(raw.day);

    const entries: PlannedEntry[] = [];
    for (const ex of Array.isArray(raw.exercises) ? raw.exercises : []) {
      if (!isObject(ex)) continue;
      const done = ex.done === true;
      const pr = ex.pr === true;
      const rawLine = text(ex.raw);
      const variants = (Array.isArray(ex.variants) ? ex.variants : []).filter(isObject);
      // Group variants by the exercise they map to, keeping the logged order.
      const groups = new Map<string, PlannedEntry>();
      for (const v of variants) {
        const name = text(v.name) ?? rawLine;
        if (!name) continue;
        const exercise = exerciseForName(name);
        const weightKg = toWeight(v.weight_kg, factor);
        if (weightKg == null) skippedVariants++;
        let entry = groups.get(exercise.key);
        if (!entry) {
          entry = { exercise, loggedName: name, raw: rawLine, done, pr, sets: [] };
          groups.set(exercise.key, entry);
        }
        if (weightKg != null) entry.sets.push({ weightKg, reps: toReps(v.reps), completed: done });
      }
      // Nothing usable in the variants: keep the exercise as planned (it still counts for completion).
      if (!groups.size && rawLine) {
        const exercise = exerciseForName(rawLine);
        groups.set(exercise.key, { exercise, loggedName: rawLine, raw: rawLine, done, pr, sets: [] });
      }
      for (const e of groups.values()) {
        if (e.exercise.key.startsWith('log:')) unmapped.add(normalizeName(e.loggedName));
        entries.push(e);
      }
    }

    return {
      importKey: `gym-log:${date}:${index}`,
      date,
      name: day && !WEEKDAY.test(day) ? day : null,
      notes: text(raw.note),
      startedAt: new Date(y, m - 1, d, 18, index).getTime(),
      entries,
    };
  });

  return { sessions, skippedVariants, unmapped: [...unmapped].sort() };
}
