import type { SetValues } from '../domain';
import { exerciseForName, matchCanonical } from './canonical';
import { GymLogError, planGymLog } from './gymlog';
import {
  buildProgress,
  completion,
  formatGain,
  formatProgressWeight,
  headerSentence,
  liftPoints,
  lifts,
  liftStats,
  monthlyRollups,
  sessionDays,
  type HistoryEntry,
  type HistoryExercise,
  type HistoryWorkout,
} from '.';

let nextId = 1;
const set = (weightKg: number | null, reps: number | null, extra: Partial<SetValues> = {}): SetValues => ({
  id: nextId++, weightKg, reps, durationSec: null, isWarmup: false, completedAt: 1, ...extra,
});
const ex = (id: number, name: string, extra: Partial<HistoryExercise> = {}): HistoryExercise => ({
  id, name, logType: 'weight_reps', loadMode: 'total', direction: 'higher', primaryMuscles: ['biceps'], ...extra,
});
const PREACHER = ex(1, 'Preacher Curl');
const FLAT = ex(2, 'Flat Press', { primaryMuscles: ['chest'] });
const ASSISTED = ex(3, 'Assisted Pull-up', { direction: 'lower', primaryMuscles: ['lats'] });
const LEGS = ex(4, 'Leg Extension', { primaryMuscles: ['quads'] });

const entry = (exercise: HistoryExercise, sets: SetValues[], extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  exerciseId: exercise.id, exercise, sets, plannedSets: null, loggedPr: null, ...extra,
});
let wid = 1;
const workout = (date: string, entries: HistoryEntry[], extra: Partial<HistoryWorkout> = {}): HistoryWorkout => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const startedAt = new Date(y, m - 1, d, 18).getTime() + wid;
  return { id: wid++, date, startedAt, endedAt: startedAt, templateId: null, plannedSets: null, plannedExercises: null, entries, ...extra };
};
/** One workout per weight, a day apart, for one exercise (first set = the weight × 10). */
const series = (exercise: HistoryExercise, weights: number[], start = 1) =>
  weights.map((w, i) => workout(`2026-01-${String(start + i).padStart(2, '0')}`, [entry(exercise, [set(w, 10), set(w + 5, 6)])]));

describe('working weight and lift stats', () => {
  it('uses the first logged set of each session, ignoring warm-ups', () => {
    const ws = [workout('2026-01-01', [entry(PREACHER, [set(10, 15, { isWarmup: true }), set(24, 10), set(30, 6)])])];
    const [p] = liftPoints(ws).get(1)!.points;
    expect(p).toMatchObject({ weightKg: 24, reps: 10, series: 0 });
  });

  it('counts the first logged entry when an exercise appears twice in a session', () => {
    const ws = [workout('2026-01-01', [entry(PREACHER, [set(24, 10)]), entry(PREACHER, [set(40, 5)])])];
    expect(liftPoints(ws).get(1)!.points.map((p) => p.weightKg)).toEqual([24]);
  });

  it('start, best, last and gain (best vs start)', () => {
    const s = liftStats(PREACHER, liftPoints(series(PREACHER, [24, 28, 32, 66.25 / 1.8, 45, 50, 56, 62, 66.25, 64])).get(1)!.points)!;
    expect(s.start.weightKg).toBe(24);
    expect(s.best.weightKg).toBe(66.25);
    expect(s.last.weightKg).toBe(64);
    expect(s.lastBelowBest).toBe(true);
    expect(formatGain(s.gain)).toBe('176%');
    expect(s.sessions).toBe(10);
    expect(s.group).toBe('Biceps');
  });

  it('breaks ties on best weight by reps, then the earliest', () => {
    const ws = [
      workout('2026-01-01', [entry(PREACHER, [set(20, 10)])]),
      workout('2026-01-02', [entry(PREACHER, [set(24, 8)])]),
      workout('2026-01-03', [entry(PREACHER, [set(24, 10)])]),
      workout('2026-01-04', [entry(PREACHER, [set(24, 10)])]),
    ];
    const s = liftStats(PREACHER, liftPoints(ws).get(1)!.points)!;
    expect(s.best.date).toBe('2026-01-03');
    expect(s.lastBelowBest).toBe(false);
  });

  it('a jump of more than 40% starts a new series: flat press 26 → 40 kg', () => {
    const points = liftPoints(series(FLAT, [24, 26, 40, 42.5, 45])).get(2)!.points;
    expect(points.map((p) => p.series)).toEqual([0, 0, 1, 1, 1]);
    const s = liftStats(FLAT, points)!;
    expect(s.seriesCount).toBe(2);
    expect(s.start.weightKg).toBe(40);
    expect(s.best.weightKg).toBe(45);
    expect(formatGain(s.gain)).toBe('13%'); // not 26 → 45 (+88%)
  });

  it('assisted lifts improve downwards (direction lower)', () => {
    const s = liftStats(ASSISTED, liftPoints(series(ASSISTED, [40, 36, 32, 30, 34])).get(3)!.points)!;
    expect(s.start.weightKg).toBe(40);
    expect(s.best.weightKg).toBe(30);
    expect(s.gain).toBeCloseTo(0.25);
    expect(s.lastBelowBest).toBe(true); // 34 kg of assistance is worse than 30
  });

  it('hides lifts with fewer than 4 sessions and sorts by muscle group', () => {
    const ws = [...series(PREACHER, [20, 21, 22, 23]), ...series(FLAT, [40, 41, 42], 10), ...series(LEGS, [50, 50, 55, 60], 20)];
    expect(lifts(ws).map((l) => l.exercise.name)).toEqual(['Preacher Curl', 'Leg Extension']);
    expect(lifts(ws, 1).map((l) => l.exercise.name)).toEqual(['Flat Press', 'Preacher Curl', 'Leg Extension']);
  });

  it('ignores incomplete (planned) sets', () => {
    const ws = [workout('2026-01-01', [entry(PREACHER, [set(30, 10, { completedAt: null })])])];
    expect(liftPoints(ws).size).toBe(0);
  });
});

describe('sessions, completion and months', () => {
  const done = (date: string, extra: Partial<HistoryWorkout> = {}) => workout(date, [entry(PREACHER, [set(20, 10)])], extra);

  it('counts days with at least one completed exercise', () => {
    const ws = [
      done('2026-01-01'),
      done('2026-01-01'), // a second workout that day: still one session
      workout('2026-01-02', [entry(PREACHER, [set(20, 10, { completedAt: null })])]), // planned only
      workout('2026-01-03', [entry(PREACHER, [], { loggedDone: true })]), // done in an imported log, no weights
    ];
    expect([...sessionDays(ws)]).toEqual(['2026-01-01', '2026-01-03']);
  });

  it('completion = done / planned exercises', () => {
    const ws = [
      workout('2026-01-01', [entry(PREACHER, [set(20, 10)]), entry(FLAT, [set(40, 8, { completedAt: null })])]),
      done('2026-01-02', { plannedExercises: 4 }), // template planned 4; three were dropped on finish
    ];
    expect(completion(ws)).toEqual({ done: 2, planned: 6, rate: 2 / 6 });
    expect(completion([]).rate).toBeNull();
  });

  it('rolls up per month, gap months included', () => {
    const ws = [
      workout('2026-01-05', [entry(PREACHER, [set(20, 10)])]),
      workout('2026-01-07', [entry(PREACHER, [set(22, 10)]), entry(LEGS, [set(50, 10)])]),
      workout('2026-03-02', [entry(PREACHER, [set(24, 10)])]),
    ];
    const months = monthlyRollups(ws);
    expect(months.map((m) => [m.month, m.sessions, m.prs, m.legDays])).toEqual([
      ['2026-01', 2, 1, 1],
      ['2026-02', 0, 0, 0],
      ['2026-03', 1, 1, 0],
    ]);
    expect(months[1]!.completion).toBeNull();
  });
});

describe('summary and formatting', () => {
  it('builds the header from this year', () => {
    const ws = [workout('2025-12-30', [entry(PREACHER, [set(18, 10)])]), ...series(PREACHER, [20, 22, 24, 26])];
    const p = buildProgress(ws, '2026-02-01');
    expect(p).toMatchObject({ year: 2026, yearSessions: 4, yearPrs: 4, sessions: 5, prs: 4, bigGainers: 0 });
    expect(headerSentence(p)).toBe('4 sessions and 4 PRs this year. Biggest jump: Preacher Curl, up 44%.');
    expect(headerSentence({ yearSessions: 1, yearPrs: 0, gains: [] })).toBe('1 session and 0 PRs this year.');
  });

  it('counts lifts up 50% or more', () => {
    const p = buildProgress([...series(PREACHER, [20, 24, 28, 30]), ...series(LEGS, [50, 52, 54, 56], 20)], '2026-02-01');
    expect(p.bigGainers).toBe(1);
    expect(p.gains.map((l) => l.exercise.name)).toEqual(['Preacher Curl', 'Leg Extension']);
  });

  it('is empty without workouts', () => {
    expect(buildProgress([], '2026-02-01')).toMatchObject({ hasWorkouts: false, sessions: 0, prs: 0, lifts: [], months: [] });
  });

  it('formats weights with one decimal, in kg or lb', () => {
    expect(formatProgressWeight(66.25, 'metric')).toBe('66.3');
    expect(formatProgressWeight(81.25, 'metric')).toBe('81.3');
    expect(formatProgressWeight(52, 'metric')).toBe('52');
    expect(formatProgressWeight(20, 'imperial')).toBe('44.1');
    expect(formatGain(-0.051)).toBe('−5%');
  });
});

describe('canonical exercises', () => {
  const key = (name: string) => matchCanonical(name)?.key ?? null;

  it('maps logged names by case-insensitive prefix', () => {
    expect(key('Incline bench dumbbell 30°')).toBe('incline_db_press');
    expect(key('Chest press')).toBe('chest_press');
    expect(key('Chest press neutral grip')).toBe('chest_press');
    expect(key('Fly machine')).toBe('machine_fly');
    expect(key('Flat press')).toBe('flat_press');
    expect(key('Horizontal pull')).toBe('horizontal_row');
    expect(key('Close grip row')).toBe('close_grip_row');
    expect(key('Upper back row')).toBe('upper_back_row');
    expect(key('Shrugs')).toBe('shrugs');
    expect(key('Vertical shoulder press')).toBe('shoulder_press_machine');
    expect(key('Lateral raises dumbell')).toBe('db_lateral_raise');
    expect(key('Lateral raises dumbbell')).toBe('db_lateral_raise');
    expect(key('Rear delts')).toBe('rear_delt_fly');
    expect(key('Rear delt fly')).toBe('rear_delt_fly');
    expect(key('Tricep rope')).toBe('tricep_pushdown');
    expect(key('Tricep push down')).toBe('tricep_pushdown');
    expect(key('Skull crushers')).toBe('skull_crushers');
    expect(key('Preacher curl')).toBe('preacher_curl');
    expect(key('Hammer curl')).toBe('hammer_curl');
    expect(key('Bicep curl dumbbell')).toBe('db_bicep_curl');
    expect(key('Bicep curls')).toBe('db_bicep_curl');
    expect(key('Leg extension')).toBe('leg_extension');
    expect(key('Hamstring curl')).toBe('hamstring_curl');
    expect(key('Abductor')).toBe('abductor');
    expect(key('Adductor')).toBe('adductor');
  });

  it('honours the exclusions', () => {
    expect(key('Lat pulldown')).toBe('lat_pulldown');
    expect(key('Lat pulldown guided')).toBeNull();
    expect(key('Lat pulldown close grip')).toBeNull();
    expect(key('Lat pulldown seated single arm')).toBeNull();
    expect(key('Rear delts cable')).toBeNull();
    expect(key('Skull crushers rope')).toBeNull();
    expect(key('Hammer curl rope')).toBeNull();
  });

  it('keeps unmatched names as their own exercise; assisted ones improve downwards', () => {
    const own = exerciseForName('  Assisted  pull-up ');
    expect(own).toMatchObject({ key: 'log:assisted pull-up', name: 'Assisted pull-up', direction: 'lower', primaryMuscles: ['lats'] });
    expect(exerciseForName('Lat pulldown guided')).toMatchObject({ key: 'log:lat pulldown guided', direction: 'higher', primaryMuscles: ['lats'] });
    expect(exerciseForName('chest press').direction).toBe('higher');
  });
});

describe('gym log plan', () => {
  const log = {
    units: 'kg',
    sessions: [
      {
        date: '2026-01-05',
        day: 'Arms',
        note: 'felt strong',
        exercises: [
          { done: true, pr: true, raw: 'Preacher curl 24x10, 26x8', variants: [{ name: 'Preacher curl', weight_kg: 24, reps: 10 }, { name: 'Preacher curl', weight_kg: 26, reps: '8' }] },
          { done: false, pr: false, raw: 'Chest press / neutral', variants: [{ name: 'Chest press', weight_kg: 50, reps: 10 }, { name: 'Chest press neutral grip', weight_kg: 45, reps: 10 }] },
          { done: true, pr: false, raw: 'Assisted pull-up', variants: [{ name: 'Assisted pull-up', weight_kg: null, reps: 8 }] },
          { done: true, pr: false, raw: 'Dips + lat pulldown', variants: [{ name: 'Dips', weight_kg: 10, reps: 8 }, { name: 'Lat pulldown', weight_kg: 52, reps: 10 }] },
        ],
      },
      { date: '2026-01-05T19:00:00', day: 'Monday', note: '', exercises: [] },
    ],
  };

  it('plans one workout per session and one set per variant', () => {
    const plan = planGymLog(log);
    expect(plan.sessions.map((s) => [s.importKey, s.date, s.name, s.notes])).toEqual([
      ['gym-log:2026-01-05:0', '2026-01-05', 'Arms', 'felt strong'],
      ['gym-log:2026-01-05:1', '2026-01-05', null, null], // weekday names aren't workout names
    ]);
    const [curl, press, pullup, dips, lat] = plan.sessions[0]!.entries;
    expect(curl).toMatchObject({ done: true, pr: true, sets: [{ weightKg: 24, reps: 10, completed: true }, { weightKg: 26, reps: 8, completed: true }] });
    expect(curl!.exercise.key).toBe('preacher_curl');
    // Variants mapping to the same canonical exercise share one entry; done=false keeps them as planned.
    expect(press).toMatchObject({ done: false, sets: [{ weightKg: 50, completed: false }, { weightKg: 45, completed: false }] });
    // No weight: the variant is skipped, the exercise stays (it was done).
    expect(pullup).toMatchObject({ done: true, sets: [] });
    expect(pullup!.exercise.direction).toBe('lower');
    // One logged line with two different exercises becomes two entries.
    expect([dips!.exercise.key, lat!.exercise.key]).toEqual(['log:dips', 'lat_pulldown']);
    expect(plan.skippedVariants).toBe(1);
    expect(plan.unmapped).toEqual(['assisted pull-up', 'dips']);
  });

  it('places sessions at 18:00 local time, in order within a day', () => {
    const [a, b] = planGymLog(log).sessions;
    expect(new Date(a!.startedAt).getHours()).toBe(18);
    expect(b!.startedAt - a!.startedAt).toBe(60_000);
  });

  it('converts pounds', () => {
    const plan = planGymLog({ units: 'lb', sessions: [{ date: '2026-01-05', exercises: [{ done: true, raw: 'x', variants: [{ name: 'Shrugs', weight_kg: 100, reps: 10 }] }] }] });
    expect(plan.sessions[0]!.entries[0]!.sets[0]!.weightKg).toBeCloseTo(45.359);
  });

  it('rejects files that are not a gym log', () => {
    expect(() => planGymLog({ format: 'plus-ultra' })).toThrow(GymLogError);
    expect(() => planGymLog({ sessions: [{ date: 'yesterday', exercises: [] }] })).toThrow(/valid date/);
    expect(() => planGymLog({ units: 'stone', sessions: [] })).toThrow(/units/);
  });
});
