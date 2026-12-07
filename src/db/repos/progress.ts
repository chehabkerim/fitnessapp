// Progress: the shared history, the Progress screen's numbers, and the one-time gym log import.
import { isNotNull } from 'drizzle-orm';

import { toLocalDate } from '../../lib/dates';
import { buildProgress, type ProgressSummary } from '../../lib/progress';
import type { Canonical } from '../../lib/progress/canonical';
import { planGymLog } from '../../lib/progress/gymlog';
import { exercises, sets, workoutExercises, workouts } from '../schema';
import type { AppDb } from '../types';
import { backfillBadges } from './badges';
import type { RepoCtx } from './context';
import { loadHistory } from './history';

export interface GymLogImportResult {
  /** Sessions added as finished workouts. */
  added: number;
  /** Sessions already imported earlier (skipped: the import is idempotent). */
  skipped: number;
  sets: number;
  exercisesCreated: number;
  /** Variants left out because they had no weight. */
  skippedVariants: number;
  /** Logged names that matched no canonical exercise (each became its own exercise). */
  unmapped: string[];
}

/** Imports a gym log (see lib/progress/gymlog). Sessions already imported are skipped, so it can run again safely. */
export function importGymLog(db: AppDb, data: unknown, now = Date.now()): GymLogImportResult {
  const plan = planGymLog(data);
  const existing = new Set(db.select({ key: workouts.importKey }).from(workouts).where(isNotNull(workouts.importKey)).all().map((r) => r.key));
  const fresh = plan.sessions.filter((s) => !existing.has(s.importKey));
  let setCount = 0;
  let exercisesCreated = 0;

  db.transaction(() => {
    const bySlug = new Map(
      db.select({ id: exercises.id, slug: exercises.slug }).from(exercises).where(isNotNull(exercises.slug)).all().map((r) => [r.slug!, r.id]),
    );
    // A seeded exercise is reused when it still exists; otherwise the canonical one is created once.
    const resolve = (c: Canonical): number => {
      for (const slug of [c.seedSlug, c.key]) if (slug && bySlug.has(slug)) return bySlug.get(slug)!;
      const [row] = db
        .insert(exercises)
        .values({
          slug: c.key,
          name: c.name,
          equipment: c.equipment,
          logType: 'weight_reps',
          loadMode: c.loadMode,
          direction: c.direction,
          primaryMuscles: c.primaryMuscles,
          secondaryMuscles: c.secondaryMuscles,
          isCustom: true,
        })
        .returning({ id: exercises.id })
        .all();
      exercisesCreated++;
      bySlug.set(c.key, row!.id);
      return row!.id;
    };

    for (const s of fresh) {
      const [w] = db
        .insert(workouts)
        .values({ date: s.date, name: s.name, notes: s.notes, startedAt: s.startedAt, endedAt: s.startedAt, importKey: s.importKey, plannedExercises: s.entries.length })
        .returning({ id: workouts.id })
        .all();
      s.entries.forEach((e, position) => {
        const [we] = db
          .insert(workoutExercises)
          .values({ workoutId: w!.id, exerciseId: resolve(e.exercise), position, notes: e.raw, loggedPr: e.pr, loggedDone: e.done })
          .returning({ id: workoutExercises.id })
          .all();
        if (!e.sets.length) return;
        db.insert(sets)
          .values(e.sets.map((x, i) => ({ workoutExerciseId: we!.id, position: i, weightKg: x.weightKg, reps: x.reps, completedAt: x.completed ? s.startedAt : null })))
          .run();
        setCount += e.sets.length;
      });
    }
  });

  // Badges the imported history has earned are awarded silently, like after a JSON import.
  if (fresh.length) backfillBadges(db, now);
  return { added: fresh.length, skipped: plan.sessions.length - fresh.length, sets: setCount, exercisesCreated, skippedVariants: plan.skippedVariants, unmapped: plan.unmapped };
}

export function progressRepo({ db, changed }: RepoCtx) {
  return {
    /** Everything the Progress screen shows, from all finished workouts. */
    summary(today = toLocalDate()): ProgressSummary {
      return buildProgress(loadHistory(db), today);
    },

    importGymLog(data: unknown, now = Date.now()): GymLogImportResult {
      const result = importGymLog(db, data, now);
      if (result.added) changed();
      return result;
    },
  };
}
