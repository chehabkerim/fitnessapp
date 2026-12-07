// Training history in the shape the pure calculations need (Progress, badges, PR replay). The repository
// loads it once from the database (finished workouts only, oldest first).
import type { Direction, ExerciseKind, Muscle, SetValues } from '../domain';

export interface HistoryExercise extends ExerciseKind {
  id: number;
  name: string;
  direction: Direction;
  primaryMuscles: Muscle[];
}

export interface HistoryEntry {
  exerciseId: number;
  exercise: HistoryExercise;
  sets: SetValues[];
  /** Sets the template planned for this exercise (null: added by hand or imported). */
  plannedSets: number | null;
  /** PR flag carried over from an imported log (history only; PRs are detected, not read from this). */
  loggedPr: boolean | null;
  /** Done flag from an imported log (null: logged in the app, where completed sets say it). */
  loggedDone?: boolean | null;
}

export interface HistoryWorkout {
  id: number;
  /** Local date the workout started (YYYY-MM-DD). */
  date: string;
  startedAt: number;
  endedAt: number;
  templateId: number | null;
  plannedSets: number | null;
  /** Exercises planned at the start (template workouts); null: the exercises in the workout were the plan. */
  plannedExercises: number | null;
  entries: HistoryEntry[];
}
