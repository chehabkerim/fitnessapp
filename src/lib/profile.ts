// Numbers and labels for the Profile screen (pure; with tests).
import { formatMonth } from './format';

export interface ProfileSummary {
  workouts: number;
  /** Days with a finished workout (two in a day count once). */
  daysTrained: number;
  prs: number;
  /** The first finished workout's date, or null. */
  since: string | null;
}

export function profileSummary(rows: { date: string; prs: number }[]): ProfileSummary {
  const days = new Set(rows.map((r) => r.date));
  const since = rows.reduce<string | null>((min, r) => (min == null || r.date < min ? r.date : min), null);
  return { workouts: rows.length, daysTrained: days.size, prs: rows.reduce((n, r) => n + r.prs, 0), since };
}

/** "Training since Sep 2026", or a nudge before the first workout. */
export function sinceLabel(since: string | null): string {
  return since ? `Training since ${formatMonth(since.slice(0, 7), true)}` : 'Your first workout starts the log';
}

/** Up to two initials for the avatar ("Kerim Chehab" → "KC"); null without a name. */
export function initials(name: string | null | undefined): string | null {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const letters = (words.length > 1 ? [words[0]!, words[words.length - 1]!] : [words[0]!]).map((w) => [...w][0]!.toUpperCase());
  return letters.join('');
}

/** A tidy name to store: trimmed, spaces collapsed, at most 40 characters; null when empty. */
export function cleanName(name: string): string | null {
  const s = name.trim().replace(/\s+/g, ' ').slice(0, 40).trim();
  return s || null;
}
