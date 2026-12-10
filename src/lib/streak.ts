// The day streak on Home (the owner's choice): days in a row on which you logged anything, a finished workout,
// food or your weight. A rest day still counts when you log your weight or your meals, so the streak rewards
// using the log, not training every day. The words only ever say what keeps it going, never what was lost.
import { addDays } from './dates';

export interface DayStreak {
  /** Days in a row: up to today once something is logged today, else up to yesterday (today can still extend it). */
  days: number;
  /** Something is logged today. */
  loggedToday: boolean;
}

/** From every date with something logged (duplicates and future dates are fine). */
export function dayStreak(loggedDates: Iterable<string>, today: string): DayStreak {
  const logged = new Set<string>();
  for (const d of loggedDates) if (d <= today) logged.add(d);
  const loggedToday = logged.has(today);
  let days = 0;
  for (let cur = loggedToday ? today : addDays(today, -1); logged.has(cur); cur = addDays(cur, -1)) days++;
  return { days, loggedToday };
}

/** The longest run of logged days (for the streak's accessible label). */
export function bestDayStreak(loggedDates: Iterable<string>): number {
  const logged = new Set(loggedDates);
  let best = 0;
  for (const d of logged) {
    if (logged.has(addDays(d, -1))) continue; // not the start of a run
    let n = 0;
    for (let cur = d; logged.has(cur); cur = addDays(cur, 1)) n++;
    best = Math.max(best, n);
  }
  return best;
}

/** One encouraging line under the streak. */
export function streakMessage(s: DayStreak): string {
  if (s.loggedToday) return s.days > 1 ? `Logged today. ${s.days} days in a row.` : 'Logged today. Your streak has started.';
  if (s.days > 0) return `Log a workout, food or your weight today to make it ${s.days + 1} days.`;
  return 'Log a workout, food or your weight today to start a streak.';
}
