// The weekly streak on Home: weeks in a row with 2+ finished workouts (Monday-start), the same rule as the
// Consistency badges, so their numbers always agree. Weekly on purpose: rest days never break it (no daily
// streaks), and the words only ever say what keeps it going, never what was lost.
import { BADGES } from './badges/definitions';
import { currentRun } from './badges/stats';
import { weekStart } from './dates';

/** Finished workouts a week needs to count. */
export const STREAK_WEEK_MIN = 2;

export interface WeekStreak {
  /** Weeks in a row: up to this week once it counts, else up to last week (this week can still extend it). */
  weeks: number;
  /** Workouts finished this week so far. */
  thisWeek: number;
  /** This week already counts. */
  counted: boolean;
  /** Workouts still needed this week for it to count. */
  toGo: number;
}

/** From the dates of finished workouts (one entry per workout). */
export function weekStreak(workoutDates: readonly string[], today: string): WeekStreak {
  const perWeek = new Map<string, number>();
  for (const d of workoutDates) {
    if (d > today) continue;
    const w = weekStart(d);
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
  }
  const qualifying = new Set([...perWeek].filter(([, n]) => n >= STREAK_WEEK_MIN).map(([w]) => w));
  const thisWeek = perWeek.get(weekStart(today)) ?? 0;
  return {
    weeks: currentRun(qualifying, today),
    thisWeek,
    counted: thisWeek >= STREAK_WEEK_MIN,
    toGo: Math.max(0, STREAK_WEEK_MIN - thisWeek),
  };
}

/** One encouraging line under the streak. */
export function streakMessage(s: WeekStreak): string {
  if (s.counted) return s.weeks > 1 ? `This week counts. ${s.weeks} weeks in a row.` : 'This week counts. Your streak has started.';
  const more = s.toGo === 1 ? '1 more workout' : `${s.toGo} more workouts`;
  if (s.weeks > 0) return `${more} this week ${s.toGo === 1 ? 'makes' : 'make'} it ${s.weeks + 1} weeks in a row.`;
  return s.toGo === 1 ? '1 more workout this week starts a streak.' : 'Train twice this week to start a streak.';
}

/** The Consistency badge to aim for next (the first whose target is above the current run), else the last. */
export function nextStreakBadge(weeks: number) {
  const ladder = BADGES.filter((b) => b.category === 'consistency').sort((a, b) => a.target - b.target);
  return ladder.find((b) => b.target > weeks) ?? ladder[ladder.length - 1]!;
}
