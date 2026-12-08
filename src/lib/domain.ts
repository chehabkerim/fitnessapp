// Domain vocabulary shared by the database schema, business logic and UI.

export const MUSCLES = [
  // accurate, highlightable regions used by the seeded library
  'upper_chest', 'chest', 'front_delts', 'side_delts', 'rear_delts', 'traps', 'upper_back', 'lats', 'biceps', 'triceps', 'forearms',
  // valid for custom exercises; drawn as body shape only for now
  'abs', 'obliques', 'lower_back', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = ['dumbbell', 'machine', 'cable', 'ez_bar', 'bodyweight', 'barbell', 'kettlebell', 'other'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const LOG_TYPES = ['weight_reps', 'reps', 'bodyweight_added', 'duration'] as const;
export type LogType = (typeof LOG_TYPES)[number];

export const LOAD_MODES = ['total', 'per_dumbbell'] as const;
export type LoadMode = (typeof LOAD_MODES)[number];

export type Units = 'metric' | 'imperial';
/** Which way progress goes: heavier is better, or lighter (assisted machines: less assistance is better). */
export const DIRECTIONS = ['higher', 'lower'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Muscle groups for the Progress picker, derived from an exercise's first primary muscle. */
export const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Triceps', 'Biceps', 'Legs', 'Core', 'Other'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
// Food log
export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABELS: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
export const FOOD_SOURCES = ['off', 'custom'] as const; // Open Food Facts, or made in the app
export type FoodSource = (typeof FOOD_SOURCES)[number];
/** What a food's nutrition values are given per: 100 g/ml, or one serving. */
export const NUTRITION_BASES = ['per100', 'serving'] as const;
export type NutritionBasis = (typeof NUTRITION_BASES)[number];
/** Quantity units: grams or millilitres (the food's measure), or servings. */
export const FOOD_UNITS = ['g', 'ml', 'serving'] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];
export type MeasureUnit = Exclude<FoodUnit, 'serving'>;

export type ThemePref = 'system' | 'light' | 'dark';
/** Colour schemes (Settings → Appearance). Purple stays the action colour in every scheme. */
export const COLOR_SCHEMES = ['neon', 'ultraviolet', 'volt', 'mono', 'coral', 'bakudeku'] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

export const MUSCLE_LABELS: Record<Muscle, string> = {
  upper_chest: 'Upper chest', chest: 'Chest', front_delts: 'Front delts', side_delts: 'Side delts', rear_delts: 'Rear delts',
  traps: 'Traps', upper_back: 'Upper back', lats: 'Lats', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  abs: 'Abs', obliques: 'Obliques', lower_back: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', adductors: 'Adductors', calves: 'Calves',
};

const MUSCLE_GROUP: Record<Muscle, MuscleGroup> = {
  upper_chest: 'Chest', chest: 'Chest',
  front_delts: 'Shoulders', side_delts: 'Shoulders', rear_delts: 'Shoulders',
  traps: 'Back', upper_back: 'Back', lats: 'Back', lower_back: 'Back',
  triceps: 'Triceps', biceps: 'Biceps', forearms: 'Biceps',
  abs: 'Core', obliques: 'Core',
  glutes: 'Legs', quads: 'Legs', hamstrings: 'Legs', adductors: 'Legs', calves: 'Legs',
};

/** An exercise's muscle group: from its first primary muscle (none: Other). */
export const muscleGroupOf = (primaryMuscles: readonly Muscle[]): MuscleGroup => (primaryMuscles[0] ? MUSCLE_GROUP[primaryMuscles[0]] : 'Other');

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', ez_bar: 'EZ bar', bodyweight: 'Bodyweight', barbell: 'Barbell', kettlebell: 'Kettlebell', other: 'Other',
};

export const LOG_TYPE_LABELS: Record<LogType, string> = {
  weight_reps: 'Weight × reps', reps: 'Reps only', bodyweight_added: 'Bodyweight + added weight', duration: 'Duration',
};

/** Minimal shape of an exercise the logic needs. */
export interface ExerciseKind {
  logType: LogType;
  loadMode: LoadMode;
}

/** Minimal shape of a set the logic needs. Weights are always kg. */
export interface SetValues {
  id?: number;
  weightKg: number | null;
  reps: number | null;
  durationSec: number | null;
  isWarmup: boolean;
  completedAt: number | null;
}

export const usesWeight = (t: LogType) => t === 'weight_reps' || t === 'bodyweight_added';
export const usesReps = (t: LogType) => t !== 'duration';
