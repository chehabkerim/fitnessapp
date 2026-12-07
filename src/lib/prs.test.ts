import type { ExerciseKind, SetValues } from './domain';
import { bestSet, detectPR, isSetupChange, prFlags, prLabel, replayPRs, seriesHistory, sessionRecord, workingWeight, type PrExercise } from './prs';

const set = (id: number, weightKg: number | null, reps: number | null, extra: Partial<SetValues> = {}): SetValues => ({
  id, weightKg, reps, durationSec: null, isWarmup: false, completedAt: 1, ...extra,
});
const machine: PrExercise = { logType: 'weight_reps', loadMode: 'total' };
const dumbbell: PrExercise = { logType: 'weight_reps', loadMode: 'per_dumbbell' };
const assisted: PrExercise = { logType: 'weight_reps', loadMode: 'total', direction: 'lower' };
const dips: PrExercise = { logType: 'bodyweight_added', loadMode: 'total' };
const plank: ExerciseKind = { logType: 'duration', loadMode: 'total' };

describe('detectPR', () => {
  const history = [set(1, 60, 8), set(2, 60, 10), set(3, 55, 12)];

  it('fires on a heavier weight', () => {
    expect(detectPR(set(9, 62.5, 6), history, machine)).toEqual({ kind: 'weight', value: 62.5, previous: 60, weightKg: 62.5 });
  });

  it('fires on the same weight with more reps', () => {
    expect(detectPR(set(9, 60, 11), history, machine)).toEqual({ kind: 'reps', value: 11, previous: 10, weightKg: 60 });
  });

  it('does not fire on a repeat, fewer reps, or a lighter weight with more reps', () => {
    expect(detectPR(set(9, 60, 10), history, machine)).toBeNull();
    expect(detectPR(set(9, 60, 9), history, machine)).toBeNull();
    expect(detectPR(set(9, 57.5, 15), history, machine)).toBeNull();
  });

  it('never fires on the first session (empty history is the baseline)', () => {
    expect(detectPR(set(9, 100, 10), [], machine)).toBeNull();
  });

  it('ignores warm-ups and incomplete sets, in history and in the candidate', () => {
    const h = [set(1, 100, 5, { isWarmup: true }), set(2, 50, 8), set(3, 90, 5, { completedAt: null })];
    expect(bestSet(h, machine)).toEqual({ weightKg: 50, reps: 8, durationSec: null });
    expect(detectPR(set(9, 55, 8, { isWarmup: true }), h, machine)).toBeNull();
    expect(detectPR(set(9, 55, 8, { completedAt: null }), h, machine)).toBeNull();
    expect(detectPR(set(9, 55, 8), h, machine)?.kind).toBe('weight');
  });

  it('keeps per-dumbbell weights as entered', () => {
    expect(detectPR(set(9, 25, 8), [set(1, 22.5, 10)], dumbbell)).toMatchObject({ value: 25, previous: 22.5 });
  });

  it('treats less assistance as better for assisted lifts (direction lower)', () => {
    const h = [set(1, 40, 8), set(2, 35, 6)];
    expect(bestSet(h, assisted)).toMatchObject({ weightKg: 35, reps: 6 });
    expect(detectPR(set(9, 30, 5), h, assisted)).toEqual({ kind: 'weight', value: 30, previous: 35, weightKg: 30 });
    expect(detectPR(set(9, 35, 7), h, assisted)).toMatchObject({ kind: 'reps', value: 7 });
    expect(detectPR(set(9, 40, 12), h, assisted)).toBeNull();
    expect(prLabel({ kind: 'weight' }, assisted)).toBe('Least assistance');
    expect(prLabel({ kind: 'weight' }, machine)).toBe('Heaviest weight');
  });

  it('counts no added weight as 0 for bodyweight + added', () => {
    expect(detectPR(set(9, null, 12), [set(1, null, 10)], dips)).toMatchObject({ kind: 'reps', value: 12, weightKg: 0 });
    expect(detectPR(set(9, 5, 6), [set(1, null, 10)], dips)).toMatchObject({ kind: 'weight', value: 5, previous: 0 });
  });

  it('uses longest hold for timed exercises', () => {
    const hold = (id: number, sec: number) => set(id, null, null, { durationSec: sec });
    expect(detectPR(hold(9, 70), [hold(1, 60)], plank)).toMatchObject({ kind: 'duration', value: 70, previous: 60 });
    expect(prLabel({ kind: 'duration' }, plank)).toBe('Longest hold');
  });
});

describe('prFlags and sessionRecord', () => {
  it('flags the set that breaks the record live, but not a repeat of it in the same session', () => {
    const flags = prFlags([set(10, 22.5, 10), set(11, 25, 8), set(12, 25, 8), set(13, 25, 9)], [set(1, 22.5, 10)], dumbbell);
    expect(flags.has(10)).toBe(false);
    expect(flags.get(11)?.kind).toBe('weight');
    expect(flags.has(12)).toBe(false);
    expect(flags.get(13)).toMatchObject({ kind: 'reps', value: 9, previous: 8 });
  });

  it('summarises a session as one record against the best before it', () => {
    expect(sessionRecord([set(10, 25, 8), set(11, 25, 9)], [set(1, 22.5, 10)], dumbbell)).toEqual({ kind: 'weight', value: 25, previous: 22.5, weightKg: 25 });
    expect(sessionRecord([set(10, 22.5, 10)], [set(1, 22.5, 10)], dumbbell)).toBeNull();
    expect(sessionRecord([set(10, 22.5, 10)], [], dumbbell)).toBeNull();
  });
});

describe('setup changes (40% rule)', () => {
  it('splits when the working weight moves more than 40% from the previous session', () => {
    expect(isSetupChange(26, 40)).toBe(true); // flat press: +54%, a new machine
    expect(isSetupChange(50, 70)).toBe(false); // exactly 40%
    expect(isSetupChange(50, 70.5)).toBe(true);
    expect(isSetupChange(50, 29)).toBe(true); // −42%
    expect(isSetupChange(40, 26)).toBe(false); // −35%: a deload, same setup
  });

  it('takes the working weight from the first completed working set', () => {
    expect(workingWeight([set(1, 20, 12, { isWarmup: true }), set(2, 40, 8), set(3, 45, 6)], machine)).toBe(40);
    expect(workingWeight([set(1, null, 10)], { logType: 'reps', loadMode: 'total' })).toBeNull();
  });

  it('starts PR history again after a setup change', () => {
    const past = [[set(1, 24, 10)], [set(2, 26, 10)], [set(3, 40, 8)], [set(4, 42, 8)]];
    expect(seriesHistory(past, machine).map((s) => s.weightKg)).toEqual([40, 42]);
    // A session that is itself a jump from the last one is a baseline.
    expect(seriesHistory(past, machine, 80)).toEqual([]);
    expect(seriesHistory(past, machine, 44).length).toBe(2);
  });

  it('does not count the first session of a new setup as a PR (replay)', () => {
    const w = (id: number, weight: number, reps = 8) => ({ id, startedAt: id, entries: [{ exerciseId: 1, exercise: machine, sets: [set(id * 10, weight, reps)] }] });
    const r = replayPRs([w(1, 24), w(2, 26), w(3, 40), w(4, 42), w(5, 42), w(6, 42, 9)]);
    expect([...r.values()].map((x) => x.prs.size)).toEqual([0, 1, 0, 1, 0, 1]);
  });
});

describe('replayPRs', () => {
  const entry = (exerciseId: number, ...sets: SetValues[]) => ({ exerciseId, exercise: machine, sets });

  it('counts one PR per exercise per workout and agrees with detectPR', () => {
    const r = replayPRs([
      { id: 1, startedAt: 1, entries: [entry(1, set(1, 50, 8)), entry(2, set(2, 30, 10))] },
      { id: 2, startedAt: 2, entries: [entry(1, set(3, 52.5, 8), set(4, 55, 6)), entry(2, set(5, 30, 10))] },
      { id: 3, startedAt: 3, entries: [entry(1, set(6, 55, 7)), entry(2, set(7, 30, 11))] },
    ]);
    expect([...r.get(1)!.prs]).toEqual([]);
    expect([...r.get(2)!.prs]).toEqual([1]);
    expect([...r.get(3)!.prs].sort()).toEqual([1, 2]);
    expect(r.get(3)!.trained.size).toBe(2);
  });

  it('merges an exercise logged twice in one workout into one session', () => {
    const r = replayPRs([
      { id: 1, startedAt: 1, entries: [entry(1, set(1, 50, 8))] },
      { id: 2, startedAt: 2, entries: [entry(1, set(2, 52.5, 8)), entry(1, set(3, 55, 8))] },
    ]);
    expect(r.get(2)!.prs.size).toBe(1);
  });

  it('replays in start order whatever order it is given', () => {
    const r = replayPRs([
      { id: 2, startedAt: 20, entries: [entry(1, set(2, 60, 8))] },
      { id: 1, startedAt: 10, entries: [entry(1, set(1, 50, 8))] },
    ]);
    expect(r.get(1)!.prs.size).toBe(0);
    expect(r.get(2)!.prs.size).toBe(1);
  });

  it('leaves holds out of PR totals', () => {
    const hold = (id: number, sec: number) => ({ exerciseId: 9, exercise: plank, sets: [set(id, null, null, { durationSec: sec })] });
    const r = replayPRs([
      { id: 1, startedAt: 1, entries: [hold(1, 60)] },
      { id: 2, startedAt: 2, entries: [hold(2, 90)] },
    ]);
    expect(r.get(2)!.prs.size).toBe(0);
  });
});
