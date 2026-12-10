import { useLive } from '@/db';
import { useNow } from '@/hooks/useNow';
import { toLocalDate } from '@/lib/dates';
import { trainPlan } from '@/lib/train';

/** What to train today (the schedule's plan, else the template done least recently), for Train and Home. */
export function useTodayPlan() {
  const templates = useLive((r) => r.templates.list());
  const history = useLive((r) => r.workouts.history());
  const schedule = useLive((r) => r.schedule.versions());
  const now = useNow(60_000);
  const today = toLocalDate(new Date(now));
  const plan = trainPlan(
    templates.map((t) => ({ ...t, id: t.template.id, name: t.template.name, position: t.template.position })),
    history.map((h) => ({ templateId: h.workout.templateId, name: h.workout.name, date: h.workout.date, startedAt: h.workout.startedAt })),
    schedule,
    today,
  );
  return { plan, today, now, history };
}
