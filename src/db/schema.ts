import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { COLOR_SCHEMES, DIRECTIONS, EQUIPMENT, FOOD_SOURCES, FOOD_UNITS, LOAD_MODES, LOG_TYPES, MEALS, NUTRITION_BASES, type Muscle } from '../lib/domain';

// Timestamps are epoch ms; dates are local YYYY-MM-DD; weights are kg.
const now = sql`(unixepoch('subsec') * 1000)`;
const timestamps = {
  createdAt: integer('created_at').notNull().default(now),
  updatedAt: integer('updated_at').notNull().default(now),
};

export const settings = sqliteTable(
  'settings',
  {
    id: integer('id').primaryKey(),
    units: text('units', { enum: ['metric', 'imperial'] }).notNull().default('metric'),
    theme: text('theme', { enum: ['system', 'light', 'dark'] }).notNull().default('system'),
    colorScheme: text('color_scheme', { enum: COLOR_SCHEMES }).notNull().default('neon'),
    defaultRestSec: integer('default_rest_sec').notNull().default(90),
    restToneEnabled: integer('rest_tone_enabled', { mode: 'boolean' }).notNull().default(false),
    profileName: text('profile_name'), // shown on Profile; null until you add it
    profilePhotoId: text('profile_photo_id'), // a photo in the platform photo store (like exercise photos)
    ...timestamps,
  },
  (t) => [check('settings_singleton', sql`${t.id} = 1`)],
);

export const appState = sqliteTable(
  'app_state',
  {
    id: integer('id').primaryKey(),
    seedVersion: integer('seed_version').notNull().default(0),
    restEndsAt: integer('rest_ends_at'),
    restDurationSec: integer('rest_duration_sec'),
    restNotificationAsked: integer('rest_notification_asked', { mode: 'boolean' }).notNull().default(false),
    restNotificationId: text('rest_notification_id'),
    storagePersistRequestedAt: integer('storage_persist_requested_at'),
    lastExportAt: integer('last_export_at'),
    installNudgeShownAt: integer('install_nudge_shown_at'),
    // Badges: 1 once already-earned badges have been awarded silently (first launch of the feature);
    // the notice count drives the one-off "You've already earned N badges" card (null = nothing to show).
    badgesVersion: integer('badges_version').notNull().default(0),
    badgesNotice: integer('badges_notice'),
  },
  (t) => [check('app_state_singleton', sql`${t.id} = 1`)],
);

export const exercises = sqliteTable(
  'exercises',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug'),
    name: text('name').notNull(),
    equipment: text('equipment', { enum: EQUIPMENT }).notNull(),
    logType: text('log_type', { enum: LOG_TYPES }).notNull().default('weight_reps'),
    loadMode: text('load_mode', { enum: LOAD_MODES }).notNull().default('total'),
    // 'lower' for assisted movements: less assistance is progress and a PR.
    direction: text('direction', { enum: DIRECTIONS }).notNull().default('higher'),
    primaryMuscles: text('primary_muscles', { mode: 'json' }).$type<Muscle[]>().notNull().default(sql`'[]'`),
    secondaryMuscles: text('secondary_muscles', { mode: 'json' }).$type<Muscle[]>().notNull().default(sql`'[]'`),
    defaultRestSec: integer('default_rest_sec'),
    cues: text('cues', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
    photoId: text('photo_id'),
    met: real('met'),
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
    archivedAt: integer('archived_at'),
    ...timestamps,
  },
  (t) => [uniqueIndex('exercises_slug_uq').on(t.slug)],
);

export const templates = sqliteTable('templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  notes: text('notes'),
  position: integer('position').notNull(),
  lastUsedAt: integer('last_used_at'),
  ...timestamps,
});

export const templateExercises = sqliteTable(
  'template_exercises',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    templateId: integer('template_id').notNull().references(() => templates.id, { onDelete: 'cascade' }),
    exerciseId: integer('exercise_id').notNull().references(() => exercises.id),
    position: integer('position').notNull(),
    targetSets: integer('target_sets').notNull().default(3),
    targetRepsMin: integer('target_reps_min'),
    targetRepsMax: integer('target_reps_max'),
    restSec: integer('rest_sec'),
  },
  (t) => [index('template_exercises_template_idx').on(t.templateId, t.position), index('template_exercises_exercise_idx').on(t.exerciseId)],
);

export const workouts = sqliteTable(
  'workouts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    date: text('date').notNull(),
    name: text('name'),
    templateId: integer('template_id').references(() => templates.id, { onDelete: 'set null' }),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'), // null = in progress
    plannedSets: integer('planned_sets'), // sets the template planned when the workout started (null: not from a template)
    plannedExercises: integer('planned_exercises'), // exercises planned at the start (template, or an imported session)
    importKey: text('import_key'), // set for workouts brought in by an importer, so a re-run never duplicates them
    notes: text('notes'),
    estimatedKcal: real('estimated_kcal'), // kept for later phases; not shown
    ...timestamps,
  },
  (t) => [index('workouts_date_idx').on(t.date), index('workouts_ended_idx').on(t.endedAt), uniqueIndex('workouts_import_key_uq').on(t.importKey)],
);

export const workoutExercises = sqliteTable(
  'workout_exercises',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    workoutId: integer('workout_id').notNull().references(() => workouts.id, { onDelete: 'cascade' }),
    exerciseId: integer('exercise_id').notNull().references(() => exercises.id),
    position: integer('position').notNull(),
    restSec: integer('rest_sec'),
    notes: text('notes'),
    plannedSets: integer('planned_sets'), // from the template when the workout started (null: added by hand)
    loggedPr: integer('logged_pr', { mode: 'boolean' }), // a PR flag carried over from an imported log (history only)
    loggedDone: integer('logged_done', { mode: 'boolean' }), // an imported log's done flag (null: not imported)
  },
  (t) => [index('workout_exercises_workout_idx').on(t.workoutId, t.position), index('workout_exercises_exercise_idx').on(t.exerciseId)],
);

export const sets = sqliteTable(
  'sets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    workoutExerciseId: integer('workout_exercise_id').notNull().references(() => workoutExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    // per dumbbell for per_dumbbell exercises; added weight for bodyweight_added
    weightKg: real('weight_kg'),
    reps: integer('reps'),
    durationSec: integer('duration_sec'),
    isWarmup: integer('is_warmup', { mode: 'boolean' }).notNull().default(false),
    completedAt: integer('completed_at'),
    ...timestamps,
  },
  (t) => [index('sets_workout_exercise_idx').on(t.workoutExerciseId, t.position)],
);

/** Badges once earned are kept even if the workouts behind them change; only "Reset data" removes them. */
export const badgesEarned = sqliteTable('badges_earned', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  badgeId: text('badge_id').notNull().unique(),
  earnedAt: integer('earned_at').notNull(),
  workoutId: integer('workout_id').references(() => workouts.id, { onDelete: 'set null' }),
});

/**
 * Foods: from Open Food Facts (cached once used, keyed by barcode) or made in the app. Nutrition is per the
 * basis: per 100 g/ml, or per serving. A serving's size (in the food's measure) is optional.
 */
export const foods = sqliteTable(
  'foods',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    source: text('source', { enum: FOOD_SOURCES }).notNull(),
    barcode: text('barcode'),
    name: text('name').notNull(),
    brand: text('brand'),
    basis: text('basis', { enum: NUTRITION_BASES }).notNull().default('per100'),
    measure: text('measure', { enum: ['g', 'ml'] }).notNull().default('g'),
    servingSize: real('serving_size'), // in the measure (g or ml); null: unknown
    servingLabel: text('serving_label'), // "1 bar", "30 g"
    kcal: real('kcal').notNull(),
    protein: real('protein'),
    carbs: real('carbs'),
    fat: real('fat'),
    isFavourite: integer('is_favourite', { mode: 'boolean' }).notNull().default(false),
    lastUsedAt: integer('last_used_at'),
    useCount: integer('use_count').notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('foods_barcode_uq').on(t.barcode), index('foods_last_used_idx').on(t.lastUsedAt)],
);

/**
 * Food log entries. Nutrition is stored as totals for the amount eaten, so editing or deleting a food never
 * changes what you logged. food_id is null for quick adds and once the food is deleted.
 */
export const foodEntries = sqliteTable(
  'food_entries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    date: text('date').notNull(),
    meal: text('meal', { enum: MEALS }).notNull(),
    position: integer('position').notNull(),
    foodId: integer('food_id').references(() => foods.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    brand: text('brand'),
    amount: real('amount').notNull(),
    unit: text('unit', { enum: FOOD_UNITS }).notNull(),
    kcal: real('kcal').notNull(),
    protein: real('protein'),
    carbs: real('carbs'),
    fat: real('fat'),
    ...timestamps,
  },
  (t) => [index('food_entries_date_idx').on(t.date, t.meal, t.position), index('food_entries_food_idx').on(t.foodId)],
);

/**
 * The weekly schedule, versioned: each save starts a version effective from that day (a second save on the same
 * day replaces it), so past days are judged against the plan you had then.
 */
export const schedules = sqliteTable('schedules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  effectiveFrom: text('effective_from').notNull().unique(), // YYYY-MM-DD
  ...timestamps,
});

/** A template planned on a weekday (Mon=1 … Sun=7). The name is kept for when the template is deleted. */
export const scheduleItems = sqliteTable(
  'schedule_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    scheduleId: integer('schedule_id').notNull().references(() => schedules.id, { onDelete: 'cascade' }),
    weekday: integer('weekday').notNull(),
    templateId: integer('template_id').references(() => templates.id, { onDelete: 'set null' }),
    templateName: text('template_name').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [index('schedule_items_schedule_idx').on(t.scheduleId, t.weekday, t.position), check('schedule_items_weekday_ck', sql`${t.weekday} between 1 and 7`)],
);

/** Body weight: one weigh-in per local date (logging again that day replaces it). Always kg. */
export const bodyWeights = sqliteTable(
  'body_weights',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    date: text('date').notNull().unique(), // YYYY-MM-DD
    weightKg: real('weight_kg').notNull(),
    ...timestamps,
  },
  (t) => [check('body_weights_positive_ck', sql`${t.weightKg} > 0`)],
);

export type SettingsRow = typeof settings.$inferSelect;
export type AppStateRow = typeof appState.$inferSelect;
export type ExerciseRow = typeof exercises.$inferSelect;
export type TemplateRow = typeof templates.$inferSelect;
export type TemplateExerciseRow = typeof templateExercises.$inferSelect;
export type WorkoutRow = typeof workouts.$inferSelect;
export type WorkoutExerciseRow = typeof workoutExercises.$inferSelect;
export type SetRow = typeof sets.$inferSelect;
export type BadgeEarnedRow = typeof badgesEarned.$inferSelect;
export type FoodRow = typeof foods.$inferSelect;
export type FoodEntryRow = typeof foodEntries.$inferSelect;

/** Tables in dependency order (export/import/reset). */
export const TABLES_IN_ORDER = ['settings', 'app_state', 'exercises', 'templates', 'template_exercises', 'workouts', 'workout_exercises', 'sets'] as const;
export type ScheduleRow = typeof schedules.$inferSelect;
export type ScheduleItemRow = typeof scheduleItems.$inferSelect;
export type BodyWeightRow = typeof bodyWeights.$inferSelect;
