// Canonical exercises for logged names (from a free-text gym log). Matching is a case-insensitive prefix match
// on the logged name, with exclusions; the first match wins. Anything unmatched stays its own exercise.
import type { Direction, Equipment, LoadMode, Muscle } from '../domain';

export interface Canonical {
  /** Stable key; also the slug of exercises the importer creates. */
  key: string;
  name: string;
  /** Reuse this seeded exercise (by slug) instead of creating one. */
  seedSlug?: string;
  /** Logged-name prefixes (lowercase). */
  match: string[];
  /** The logged name must not contain any of these. */
  exclude?: string[];
  equipment: Equipment;
  loadMode: LoadMode;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  direction: Direction;
}

const c = (key: string, name: string, match: string[], equipment: Equipment, primaryMuscles: Muscle[], extra: Partial<Canonical> = {}): Canonical => ({
  key,
  name,
  match,
  equipment,
  loadMode: 'total',
  primaryMuscles,
  secondaryMuscles: [],
  direction: 'higher',
  ...extra,
});

export const CANONICAL: Canonical[] = [
  // Chest
  c('incline_db_press', 'Incline Dumbbell Bench Press', ['incline bench dumbbell', 'incline dumbbell bench'], 'dumbbell', ['upper_chest'], { seedSlug: 'incline_db_bench_press', loadMode: 'per_dumbbell' }),
  c('chest_press', 'Flat Chest Press', ['chest press'], 'machine', ['chest'], { seedSlug: 'flat_chest_press' }),
  c('machine_fly', 'Machine Fly', ['fly'], 'machine', ['chest']),
  c('flat_press', 'Flat Press', ['flat press'], 'other', ['chest'], { secondaryMuscles: ['front_delts', 'triceps'] }),
  // Back
  c('lat_pulldown', 'Lat Pulldown', ['lat pulldown'], 'cable', ['lats'], { seedSlug: 'lat_pulldown', exclude: ['guided', 'close grip', 'seated single'] }),
  c('horizontal_row', 'Horizontal Row', ['horizontal pull'], 'machine', ['upper_back'], { secondaryMuscles: ['lats', 'rear_delts'] }),
  c('close_grip_row', 'Close Grip Row', ['close grip row'], 'cable', ['lats'], { seedSlug: 'close_grip_row' }),
  c('upper_back_row', 'Upper Back Row', ['upper back row'], 'cable', ['upper_back'], { seedSlug: 'upper_back_row' }),
  c('shrugs', 'Shrugs', ['shrug'], 'other', ['traps']),
  // Shoulders
  c('shoulder_press_machine', 'Shoulder Press Machine', ['vertical shoulder press'], 'machine', ['front_delts'], { secondaryMuscles: ['side_delts', 'triceps'] }),
  c('db_lateral_raise', 'Lateral Raise', ['lateral raises dumbell', 'lateral raises dumbbell'], 'dumbbell', ['side_delts'], { seedSlug: 'lateral_raise', loadMode: 'per_dumbbell' }),
  c('rear_delt_fly', 'Rear Delt Fly', ['rear delts', 'rear delt fly'], 'machine', ['rear_delts'], { exclude: ['cable'], secondaryMuscles: ['upper_back'] }),
  // Triceps
  c('tricep_pushdown', 'Tricep Pushdown', ['tricep rope', 'tricep push down'], 'cable', ['triceps'], { seedSlug: 'tricep_pushdown' }),
  c('skull_crushers', 'Skull Crushers', ['skull crusher'], 'ez_bar', ['triceps'], { exclude: ['rope'] }),
  // Biceps
  c('preacher_curl', 'Preacher Curl', ['preacher curl'], 'ez_bar', ['biceps'], { seedSlug: 'preacher_curl' }),
  c('hammer_curl', 'Hammer Curl', ['hammer curl'], 'dumbbell', ['biceps'], { seedSlug: 'hammer_curl', loadMode: 'per_dumbbell', exclude: ['rope'] }),
  c('db_bicep_curl', 'Bicep Curl', ['bicep curl dumbbell', 'bicep curls'], 'dumbbell', ['biceps'], { seedSlug: 'bicep_curl', loadMode: 'per_dumbbell' }),
  // Legs
  c('leg_extension', 'Leg Extension', ['leg extension'], 'machine', ['quads']),
  c('hamstring_curl', 'Hamstring Curl', ['hamstring curl'], 'machine', ['hamstrings']),
  c('abductor', 'Abductor', ['abductor'], 'machine', ['glutes']),
  c('adductor', 'Adductor', ['adductor'], 'machine', ['adductors']),
];

/** Lowercase, trimmed, single spaces. */
export const normalizeName = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim();

/** The canonical exercise for a logged name, or null when nothing matches. */
export function matchCanonical(loggedName: string): Canonical | null {
  const n = normalizeName(loggedName);
  return CANONICAL.find((x) => x.match.some((m) => n.startsWith(m)) && !(x.exclude ?? []).some((e) => n.includes(e))) ?? null;
}

/** Assisted movements improve as the assistance goes down. */
export const directionForName = (loggedName: string): Direction => (normalizeName(loggedName).includes('assisted') ? 'lower' : 'higher');

/** An unmatched logged name as its own exercise: a tidy name, a guessed muscle (for grouping) and direction. */
export function adHocExercise(loggedName: string): Canonical {
  const n = normalizeName(loggedName);
  const has = (...words: string[]) => words.some((w) => n.includes(w));
  const primaryMuscles: Muscle[] = has('pull-up', 'pull up', 'pullup', 'chin', 'pulldown')
    ? ['lats']
    : has('dip')
      ? ['triceps']
      : has('squat', 'lunge', 'leg press')
        ? ['quads']
        : has('calf')
          ? ['calves']
          : has('curl')
            ? ['biceps']
            : [];
  const name = loggedName.replace(/\s+/g, ' ').trim();
  return {
    key: `log:${n}`,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    match: [],
    equipment: has('machine', 'assisted') ? 'machine' : 'other',
    loadMode: 'total',
    primaryMuscles,
    secondaryMuscles: has('dip') ? ['chest'] : [],
    direction: directionForName(loggedName),
  };
}

/** The exercise a logged name maps to: a canonical one, else its own. */
export const exerciseForName = (loggedName: string): Canonical => matchCanonical(loggedName) ?? adHocExercise(loggedName);
