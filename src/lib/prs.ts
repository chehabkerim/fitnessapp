// Personal records. One rule for the whole app (the PLUS ULTRA moment, set-row tags, the summary, badges and
// Progress): a completed working set is a PR when it beats the previous best weight, or matches it with more
// reps. "Better" respects the exercise's direction: heavier for most lifts, lighter for assisted ones.
// History is per series: when the working weight jumps more than 40% between sessions (new equipment or setup),
// a new series starts and its first session is the new baseline. An exercise's first session is always a baseline.
import type { Direction, ExerciseKind, SetValues } from './domain';
import { isWorkingSet } from './volume';

export interface PrExercise extends ExerciseKind {
  direction?: Direction;
}

export type PrKind = 'weight' | 'reps' | 'duration';

export interface PrResult {
  kind: PrKind;
  /** The new best: kg as entered for weight, a rep count, or seconds. */
  value: number;
  /** The best it beat, in the same unit. */
  previous: number;
  /** For reps records: the weight both were done at (kg as entered). */
  weightKg: number | null;
}

const EPS = 1e-6;
/** Working weight moving more than this between sessions starts a new series. */
export const SETUP_CHANGE = 0.4;

const direction = (ex: PrExercise): Direction => ex.direction ?? 'higher';
const isWeighted = (ex: PrExercise) => ex.logType === 'weight_reps' || ex.logType === 'bodyweight_added';
/** true when `a` is better than `b` for this exercise. */
const beats = (a: number, b: number, ex: PrExercise) => (direction(ex) === 'lower' ? a < b - EPS : a > b + EPS);

/** The weight a set counts at, or null when it has none. No added weight counts as 0; so does no assistance. */
export function prWeight(s: Pick<SetValues, 'weightKg'>, ex: PrExercise): number | null {
  if (ex.logType === 'bodyweight_added') return s.weightKg ?? 0;
  if (s.weightKg == null) return null;
  if (s.weightKg <= 0 && direction(ex) === 'higher') return null;
  return s.weightKg;
}

export interface BestSet {
  weightKg: number | null;
  reps: number | null;
  durationSec: number | null;
}

/** `best` improved by one set (unchanged when the set isn't a better working set). */
function improve(best: BestSet | null, s: SetValues, ex: PrExercise): BestSet | null {
  if (!isWorkingSet(s)) return best;
  if (ex.logType === 'duration') {
    return (s.durationSec ?? 0) > 0 && (!best || s.durationSec! > best.durationSec!) ? { weightKg: null, reps: null, durationSec: s.durationSec } : best;
  }
  if (ex.logType === 'reps') {
    return (s.reps ?? 0) > 0 && (!best || s.reps! > best.reps!) ? { weightKg: null, reps: s.reps, durationSec: null } : best;
  }
  const w = prWeight(s, ex);
  if (w == null || !((s.reps ?? 0) > 0)) return best;
  return !best || beats(w, best.weightKg!, ex) || (Math.abs(w - best.weightKg!) < EPS && s.reps! > best.reps!) ? { weightKg: w, reps: s.reps, durationSec: null } : best;
}

/** The best working set by the PR rule: best weight, then most reps at it (reps-only: most reps; holds: longest). */
export function bestSet(sets: SetValues[], ex: PrExercise): BestSet | null {
  return sets.reduce<BestSet | null>((b, s) => improve(b, s, ex), null);
}

/** Does `set` beat `prev` (the best so far)? */
function beatsBest(set: SetValues, prev: BestSet, ex: PrExercise): PrResult | null {
  if (!isWorkingSet(set)) return null;
  if (ex.logType === 'duration') {
    const v = set.durationSec ?? 0;
    return v > prev.durationSec! ? { kind: 'duration', value: v, previous: prev.durationSec!, weightKg: null } : null;
  }
  if (ex.logType === 'reps') {
    const v = set.reps ?? 0;
    return v > prev.reps! ? { kind: 'reps', value: v, previous: prev.reps!, weightKg: null } : null;
  }
  const w = prWeight(set, ex);
  const reps = set.reps ?? 0;
  if (w == null || reps <= 0) return null;
  if (beats(w, prev.weightKg!, ex)) return { kind: 'weight', value: w, previous: prev.weightKg!, weightKg: w };
  if (Math.abs(w - prev.weightKg!) < EPS && reps > prev.reps!) return { kind: 'reps', value: reps, previous: prev.reps!, weightKg: w };
  return null;
}

/**
 * Is `set` a PR against `history` (earlier completed sets of the same exercise, in the current series)?
 * Returns what it beat, or null. Empty history = baseline, never a PR.
 */
export function detectPR(set: SetValues, history: SetValues[], ex: PrExercise): PrResult | null {
  const prev = bestSet(history, ex);
  return prev ? beatsBest(set, prev, ex) : null;
}

/** Flags against a known best (null: baseline session, nothing flagged). */
function flagsFrom(sets: SetValues[], prev: BestSet | null, ex: PrExercise): Map<number, PrResult> {
  const flags = new Map<number, PrResult>();
  if (!prev) return flags;
  let running: BestSet = prev;
  for (const s of sets) {
    if (!isWorkingSet(s)) continue;
    const r = beatsBest(s, running, ex);
    if (r && s.id != null) flags.set(s.id, r);
    running = improve(running, s, ex) ?? running;
  }
  return flags;
}

/**
 * Live flags: each working set checked against history plus the sets before it in this workout.
 * With no history the whole session is the baseline, so nothing is flagged.
 */
export function prFlags(sets: SetValues[], history: SetValues[], ex: PrExercise): Map<number, PrResult> {
  return flagsFrom(sets, bestSet(history, ex), ex);
}

/** A finished session's record for one exercise: its best set against the best before it (null: no PR). */
export function sessionRecord(sets: SetValues[], history: SetValues[], ex: PrExercise): PrResult | null {
  if (prFlags(sets, history, ex).size === 0) return null;
  const now = bestSet(sets, ex)!;
  const before = bestSet(history, ex)!;
  if (ex.logType === 'duration') return { kind: 'duration', value: now.durationSec!, previous: before.durationSec!, weightKg: null };
  if (ex.logType === 'reps') return { kind: 'reps', value: now.reps!, previous: before.reps!, weightKg: null };
  if (beats(now.weightKg!, before.weightKg!, ex)) return { kind: 'weight', value: now.weightKg!, previous: before.weightKg!, weightKg: now.weightKg };
  return { kind: 'reps', value: now.reps!, previous: before.reps!, weightKg: now.weightKg };
}

/** "Heaviest weight", "Least assistance", "Most reps at this weight", "Most reps", "Longest hold". */
export function prLabel(r: Pick<PrResult, 'kind'>, ex: PrExercise): string {
  if (r.kind === 'duration') return 'Longest hold';
  if (r.kind === 'reps') return ex.logType === 'reps' ? 'Most reps' : 'Most reps at this weight';
  return direction(ex) === 'lower' ? 'Least assistance' : 'Heaviest weight';
}

// ── Series ──────────────────────────────────────────────────────────────────────────────────────────

/** Working weight of one session: the first completed working set that has a weight (null: none, or unweighted). */
export function workingWeight(sets: SetValues[], ex: PrExercise): number | null {
  if (!isWeighted(ex)) return null;
  for (const s of sets) {
    if (!isWorkingSet(s)) continue;
    const w = prWeight(s, ex);
    if (w != null) return w;
  }
  return null;
}

/** A jump of more than 40% from the previous session's working weight: a new setup, not progress. */
export const isSetupChange = (prev: number, next: number) => prev > 0 && Math.abs(next - prev) / prev > SETUP_CHANGE;

/**
 * PR history for an exercise: the sets of its current series. `past` holds earlier sessions (oldest first),
 * each the exercise's sets in one finished workout. `currentWeight` is this session's working weight so far;
 * when it is itself a setup change, the history is empty and this session becomes the baseline.
 */
export function seriesHistory(past: SetValues[][], ex: PrExercise, currentWeight: number | null = null): SetValues[] {
  let start = 0;
  let prev: number | null = null;
  past.forEach((sets, i) => {
    const w = workingWeight(sets, ex);
    if (w == null) return;
    if (prev != null && isSetupChange(prev, w)) start = i;
    prev = w;
  });
  if (currentWeight != null && prev != null && isSetupChange(prev, currentWeight)) return [];
  return past.slice(start).flat();
}

// ── Replay ──────────────────────────────────────────────────────────────────────────────────────────

export interface PrReplayWorkout {
  id: number;
  startedAt: number;
  entries: { exerciseId: number; exercise: PrExercise; sets: SetValues[] }[];
}

export interface WorkoutPrs {
  /** Exercises trained (≥ 1 completed working set). */
  trained: Set<number>;
  /** Exercises that set a weight or reps PR (holds don't count towards PR totals). */
  prs: Set<number>;
}

/**
 * Replays finished workouts in start order and reports, per workout, which exercises set a PR. Incremental
 * (a running best per exercise and series), so it stays fast over years of history.
 */
export function replayPRs(workouts: PrReplayWorkout[]): Map<number, WorkoutPrs> {
  const running = new Map<number, { lastWeight: number | null; best: BestSet | null }>(); // exerciseId → current series
  const out = new Map<number, WorkoutPrs>();
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt || a.id - b.id)) {
    // The same exercise can appear twice in a workout (an imported log): its sets count as one session.
    const byExercise = new Map<number, { exercise: PrExercise; sets: SetValues[] }>();
    for (const e of w.entries) {
      const cur = byExercise.get(e.exerciseId) ?? { exercise: e.exercise, sets: [] };
      cur.sets.push(...e.sets.filter(isWorkingSet));
      byExercise.set(e.exerciseId, cur);
    }
    const result: WorkoutPrs = { trained: new Set(), prs: new Set() };
    for (const [id, { exercise, sets }] of byExercise) {
      if (!sets.length) continue;
      result.trained.add(id);
      const state = running.get(id) ?? { lastWeight: null, best: null };
      const weight = workingWeight(sets, exercise);
      // A setup change makes this session the baseline of a new series.
      const newSeries = weight != null && state.lastWeight != null && isSetupChange(state.lastWeight, weight);
      const prev = newSeries ? null : state.best;
      const flagged = [...flagsFrom(sets.map((s, i) => ({ ...s, id: i })), prev, exercise).values()];
      if (flagged.some((r) => r.kind !== 'duration')) result.prs.add(id);
      running.set(id, { lastWeight: weight ?? state.lastWeight, best: sets.reduce((b, s) => improve(b, s, exercise), prev) });
    }
    out.set(w.id, result);
  }
  return out;
}
