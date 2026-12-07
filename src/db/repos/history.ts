// Finished workouts as one in-memory history (3 queries, no per-workout reads). Badges, PR replay and
// Progress all compute from this, so they always agree.
import { asc, eq, inArray, isNotNull } from 'drizzle-orm';

import type { HistoryWorkout } from '../../lib/progress/types';
import { exercises, sets, workoutExercises, workouts } from '../schema';
import type { AppDb } from '../types';

export function loadHistory(db: AppDb): HistoryWorkout[] {
  const ws = db.select().from(workouts).where(isNotNull(workouts.endedAt)).orderBy(asc(workouts.startedAt), asc(workouts.id)).all();
  if (!ws.length) return [];
  const ids = ws.map((w) => w.id);
  const wes = db
    .select({ we: workoutExercises, exercise: exercises })
    .from(workoutExercises)
    .innerJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(inArray(workoutExercises.workoutId, ids))
    .orderBy(asc(workoutExercises.position))
    .all();
  const allSets = wes.length ? db.select().from(sets).where(inArray(sets.workoutExerciseId, wes.map((r) => r.we.id))).orderBy(asc(sets.position)).all() : [];
  const setsByWe = new Map<number, typeof allSets>();
  for (const s of allSets) {
    const list = setsByWe.get(s.workoutExerciseId);
    if (list) list.push(s);
    else setsByWe.set(s.workoutExerciseId, [s]);
  }
  const entriesByWorkout = new Map<number, HistoryWorkout['entries']>();
  for (const r of wes) {
    const list = entriesByWorkout.get(r.we.workoutId) ?? [];
    list.push({ exerciseId: r.exercise.id, exercise: r.exercise, sets: setsByWe.get(r.we.id) ?? [], plannedSets: r.we.plannedSets, loggedPr: r.we.loggedPr, loggedDone: r.we.loggedDone });
    entriesByWorkout.set(r.we.workoutId, list);
  }
  return ws.map((w) => ({
    id: w.id,
    date: w.date,
    startedAt: w.startedAt,
    endedAt: w.endedAt!,
    templateId: w.templateId,
    plannedSets: w.plannedSets,
    plannedExercises: w.plannedExercises,
    entries: entriesByWorkout.get(w.id) ?? [],
  }));
}
