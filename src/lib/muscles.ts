import type { Muscle } from './domain';

export type FigureView = 'front' | 'back';
/** The part of the figure a small tile shows: shoulders to hips, or hips to calves. */
export type FigureZone = 'upper' | 'lower';

/**
 * Which highlightable regions each view of the figure (the owner's muscle atlas) shows, with how visible
 * they are. Partly visible regions (the upper traps from the front, the biceps edge from the back) count
 * half when choosing a view.
 */
export const REGION_VISIBILITY: Record<FigureView, Partial<Record<Muscle, number>>> = {
  front: {
    traps: 0.5, upper_chest: 1, chest: 1, front_delts: 1, side_delts: 1, biceps: 1, forearms: 1,
    abs: 1, obliques: 1, adductors: 1, quads: 1, calves: 0.5,
  },
  back: {
    traps: 1, rear_delts: 1, upper_back: 1, lats: 1, lower_back: 1, obliques: 0.5, triceps: 1, biceps: 0.5, forearms: 1,
    glutes: 1, hamstrings: 1, calves: 1,
  },
};

const LOWER: ReadonlySet<Muscle> = new Set(['glutes', 'quads', 'hamstrings', 'adductors', 'calves']);

const weighted = (primary: readonly Muscle[], secondary: readonly Muscle[], w: (m: Muscle) => number) =>
  2 * primary.reduce((a, m) => a + w(m), 0) + secondary.reduce((a, m) => a + w(m), 0);

/** Small-size view: score = 2 × primary + secondary visible in that view; ties go to front. */
export function smallView(primary: readonly Muscle[], secondary: readonly Muscle[]): FigureView {
  const score = (v: FigureView) => weighted(primary, secondary, (m) => REGION_VISIBILITY[v][m] ?? 0);
  return score('back') > score('front') ? 'back' : 'front';
}

/** Small-size crop: the legs when they outweigh the upper body (same weighting); ties go to upper. */
export function smallZone(primary: readonly Muscle[], secondary: readonly Muscle[]): FigureZone {
  const lower = weighted(primary, secondary, (m) => (LOWER.has(m) ? 1 : 0));
  const upper = weighted(primary, secondary, (m) => (LOWER.has(m) ? 0 : 1));
  return lower > upper ? 'lower' : 'upper';
}
