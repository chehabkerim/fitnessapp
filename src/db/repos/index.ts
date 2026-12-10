import { badgeRepo } from './badges';
import type { RepoCtx } from './context';
import { dataRepo } from './data';
import { exerciseRepo } from './exercises';
import { diaryRepo, foodRepo } from './food';
import { progressRepo } from './progress';
import { scheduleRepo } from './schedule';
import { appStateRepo, settingsRepo } from './settings';
import { templateRepo } from './templates';
import { weightRepo } from './weight';
import { workoutRepo } from './workouts';

export function createRepos(ctx: RepoCtx) {
  return {
    settings: settingsRepo(ctx),
    appState: appStateRepo(ctx),
    exercises: exerciseRepo(ctx),
    templates: templateRepo(ctx),
    workouts: workoutRepo(ctx),
    data: dataRepo(ctx),
    badges: badgeRepo(ctx),
    progress: progressRepo(ctx),
    foods: foodRepo(ctx),
    diary: diaryRepo(ctx),
    schedule: scheduleRepo(ctx),
    weight: weightRepo(ctx),
  };
}

export type Repos = ReturnType<typeof createRepos>;
export type { RepoCtx } from './context';
export { ActiveWorkoutExistsError } from './workouts';
export type { WorkoutDetail, WorkoutEntry, HistoryRow, Session, WorkoutSummary, StartOptions } from './workouts';
export type { LibraryGroup, ExerciseInput } from './exercises';
export type { TemplateDetail, TemplateItemInput } from './templates';
export type { BadgeOverview } from './badges';
export type { GymLogImportResult } from './progress';
export { FoodUnitError, type DayLog, type MealLog } from './food';
export { WeightInputError } from './weight';
export { validateExport, ImportError, EXPORT_FORMAT, EXPORT_VERSION, type ExportFile } from './data';
