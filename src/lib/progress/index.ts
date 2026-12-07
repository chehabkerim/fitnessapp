// Progress calculations, all pure. Input: finished workouts (HistoryWorkout). Weights are kg as entered
// (per dumbbell for dumbbell exercises), the same numbers you log.
import { isSetupChange, replayPRs, workingWeight } from '../prs';
import { muscleGroupOf, type MuscleGroup, type Units } from '../domain';
import { fromKg } from '../units';
import { isWorkingSet } from '../volume';
import type { HistoryExercise, HistoryWorkout } from './types';

export * from './types';

/** Lifts with fewer sessions than this are left out (too little to show progress). */
export const MIN_SESSIONS = 4;
/** "Lifts up 50%+" tile threshold. */
export const BIG_GAIN = 0.5;

export interface LiftPoint {
  workoutId: number;
  date: string;
  startedAt: number;
  /** Working weight: the first logged set of the lift in that session. */
  weightKg: number;
  reps: number | null;
  /** Series index: a jump of more than 40% from the previous session starts a new series (new setup). */
  series: number;
}

export interface LiftStats {
  exercise: HistoryExercise;
  group: MuscleGroup;
  points: LiftPoint[];
  sessions: number;
  /** Start, best and gain come from the current series; a setup change isn't counted as progress. */
  seriesCount: number;
  start: LiftPoint;
  best: LiftPoint;
  last: LiftPoint;
  /** best vs start as a fraction (0.5 = +50%); for assisted lifts, how much the assistance came down. */
  gain: number;
  /** The last logged working weight is worse than the best. */
  lastBelowBest: boolean;
}

const EPS = 1e-6;
const better = (a: number, b: number, lower: boolean) => (lower ? a < b - EPS : a > b + EPS);
const ordered = (ws: HistoryWorkout[]) => [...ws].sort((a, b) => a.startedAt - b.startedAt || a.id - b.id);
/** A completed exercise: a completed working set, or marked done in an imported log. */
export const isDoneEntry = (e: Pick<HistoryWorkout['entries'][number], 'sets' | 'loggedDone'>) => e.loggedDone === true || e.sets.some(isWorkingSet);
const isDone = isDoneEntry;

/** Working-weight points per lift, oldest first, split into series at 40% jumps. */
export function liftPoints(workouts: HistoryWorkout[]): Map<number, { exercise: HistoryExercise; points: LiftPoint[] }> {
  const out = new Map<number, { exercise: HistoryExercise; points: LiftPoint[] }>();
  for (const w of ordered(workouts)) {
    // An exercise can appear in several entries of one workout: its first logged set counts.
    const seen = new Set<number>();
    for (const e of w.entries) {
      if (seen.has(e.exerciseId)) continue;
      const weight = workingWeight(e.sets, e.exercise);
      if (weight == null) continue;
      seen.add(e.exerciseId);
      const first = e.sets.find((s) => isWorkingSet(s) && s.weightKg != null) ?? e.sets.find(isWorkingSet);
      const lift = out.get(e.exerciseId) ?? { exercise: e.exercise, points: [] };
      const prev = lift.points[lift.points.length - 1];
      const series = !prev ? 0 : isSetupChange(prev.weightKg, weight) ? prev.series + 1 : prev.series;
      lift.points.push({ workoutId: w.id, date: w.date, startedAt: w.startedAt, weightKg: weight, reps: first?.reps ?? null, series });
      out.set(e.exerciseId, lift);
    }
  }
  return out;
}

/** Start, best, last and gain for one lift (null when it has no points). */
export function liftStats(exercise: HistoryExercise, points: LiftPoint[]): LiftStats | null {
  if (!points.length) return null;
  const lower = exercise.direction === 'lower';
  const last = points[points.length - 1]!;
  const current = points.filter((p) => p.series === last.series);
  const start = current[0]!;
  // Best: best weight, then most reps at it; ties go to the earliest.
  const best = current.reduce((b, p) => (better(p.weightKg, b.weightKg, lower) || (Math.abs(p.weightKg - b.weightKg) < EPS && (p.reps ?? 0) > (b.reps ?? 0)) ? p : b));
  const gain = start.weightKg > 0 ? (lower ? start.weightKg - best.weightKg : best.weightKg - start.weightKg) / start.weightKg : 0;
  return {
    exercise,
    group: muscleGroupOf(exercise.primaryMuscles),
    points,
    sessions: points.length,
    seriesCount: last.series + 1,
    start,
    best,
    last,
    gain,
    lastBelowBest: better(best.weightKg, last.weightKg, lower),
  };
}

/** Every lift with enough sessions to show (MIN_SESSIONS), by muscle group then name. */
export function lifts(workouts: HistoryWorkout[], minSessions = MIN_SESSIONS): LiftStats[] {
  const groups: MuscleGroup[] = ['Chest', 'Back', 'Shoulders', 'Triceps', 'Biceps', 'Legs', 'Core', 'Other'];
  return [...liftPoints(workouts).values()]
    .map(({ exercise, points }) => liftStats(exercise, points))
    .filter((l): l is LiftStats => l != null && l.sessions >= minSessions)
    .sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.exercise.name.localeCompare(b.exercise.name));
}

/** Session days: workout days with at least one completed exercise. */
export function sessionDays(workouts: HistoryWorkout[]): Set<string> {
  return new Set(workouts.filter((w) => w.entries.some(isDone)).map((w) => w.date));
}

/** Planned and done exercises: done = at least one completed working set; planned = the workout's plan. */
export function completion(workouts: HistoryWorkout[]): { done: number; planned: number; rate: number | null } {
  let done = 0;
  let planned = 0;
  for (const w of workouts) {
    const d = w.entries.filter(isDone).length;
    done += d;
    planned += Math.max(w.plannedExercises ?? 0, w.entries.length, d);
  }
  return { done, planned, rate: planned ? done / planned : null };
}

export interface MonthRollup {
  /** YYYY-MM */
  month: string;
  sessions: number;
  completion: number | null;
  prs: number;
  legDays: number;
}

/** Per-month sessions, completion, PRs and leg days, from the first month with a workout to the last. */
export function monthlyRollups(workouts: HistoryWorkout[], prCounts: Map<number, number> = prsPerWorkout(workouts)): MonthRollup[] {
  const ws = ordered(workouts);
  if (!ws.length) return [];
  const byMonth = new Map<string, HistoryWorkout[]>();
  for (const w of ws) byMonth.set(w.date.slice(0, 7), [...(byMonth.get(w.date.slice(0, 7)) ?? []), w]);
  const months: string[] = [];
  for (let m = ws[0]!.date.slice(0, 7); m <= ws[ws.length - 1]!.date.slice(0, 7); m = nextMonth(m)) months.push(m);
  return months.map((month) => {
    const list = byMonth.get(month) ?? [];
    const legDays = new Set(list.filter((w) => w.entries.some((e) => isDone(e) && muscleGroupOf(e.exercise.primaryMuscles) === 'Legs')).map((w) => w.date));
    return {
      month,
      sessions: sessionDays(list).size,
      completion: completion(list).rate,
      prs: list.reduce((n, w) => n + (prCounts.get(w.id) ?? 0), 0),
      legDays: legDays.size,
    };
  });
}

const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};

/** PRs per workout: exercises that beat their previous best (detectPR), replayed in order. */
export function prsPerWorkout(workouts: HistoryWorkout[]): Map<number, number> {
  return new Map([...replayPRs(workouts)].map(([id, r]) => [id, r.prs.size]));
}

export interface ProgressSummary {
  /** Every finished workout counted (false: show the empty state). */
  hasWorkouts: boolean;
  year: number;
  yearSessions: number;
  yearPrs: number;
  sessions: number;
  prs: number;
  completion: number | null;
  lifts: LiftStats[];
  /** Lifts sorted by gain, biggest first. */
  gains: LiftStats[];
  bigGainers: number;
  months: MonthRollup[];
}

/** Everything the Progress screen shows. `today` is YYYY-MM-DD (the header covers its calendar year). */
export function buildProgress(workouts: HistoryWorkout[], today: string): ProgressSummary {
  const prCounts = prsPerWorkout(workouts);
  const year = Number(today.slice(0, 4));
  const thisYear = workouts.filter((w) => w.date.startsWith(`${year}-`));
  const ls = lifts(workouts);
  const gains = [...ls].sort((a, b) => b.gain - a.gain || a.exercise.name.localeCompare(b.exercise.name));
  const sum = (ws: HistoryWorkout[]) => ws.reduce((n, w) => n + (prCounts.get(w.id) ?? 0), 0);
  return {
    hasWorkouts: workouts.length > 0,
    year,
    yearSessions: sessionDays(thisYear).size,
    yearPrs: sum(thisYear),
    sessions: sessionDays(workouts).size,
    prs: sum(workouts),
    completion: completion(workouts).rate,
    lifts: ls,
    gains,
    bigGainers: ls.filter((l) => l.gain >= BIG_GAIN - EPS).length,
    months: monthlyRollups(workouts, prCounts),
  };
}

/** "211 sessions and 106 PRs this year. Biggest jump: Preacher Curl, up 176%." */
export function headerSentence(p: Pick<ProgressSummary, 'yearSessions' | 'yearPrs' | 'gains'>): string {
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
  const base = `${plural(p.yearSessions, 'session', 'sessions')} and ${plural(p.yearPrs, 'PR', 'PRs')} this year.`;
  const top = p.gains[0];
  return top && top.gain > 0 ? `${base} Biggest jump: ${top.exercise.name}, up ${formatGain(top.gain)}.` : base;
}

/** 1.7625 → "176%"; negative gains keep their sign ("−5%"). */
export function formatGain(gain: number): string {
  const pct = Math.round(gain * 100);
  return pct < 0 ? `−${Math.abs(pct)}%` : `${pct}%`;
}

/** Progress shows one decimal, in the user's units: 66.25 kg → "66.3" (round half up). */
export function formatProgressWeight(kg: number, units: Units): string {
  const r = Math.round(fromKg(kg, units) * 10 + EPS) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
