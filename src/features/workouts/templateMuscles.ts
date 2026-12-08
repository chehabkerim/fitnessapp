import type { TemplateDetail } from '@/db';
import type { Muscle } from '@/lib/domain';

/** Primary muscles across a template (secondary = the rest of its secondaries). */
export function templateMuscles(t: TemplateDetail): { primary: Muscle[]; secondary: Muscle[] } {
  const primary = [...new Set(t.items.flatMap((i) => i.exercise.primaryMuscles))];
  const secondary = [...new Set(t.items.flatMap((i) => i.exercise.secondaryMuscles))].filter((m) => !primary.includes(m));
  return { primary, secondary };
}
