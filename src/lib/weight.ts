// Body weight: pure maths for the weight log (one weigh-in per local date, stored in kg).
// The app logs; it never plans: no goal weight, and changes are shown neutrally (up or down is not "good").
import { addDays } from './dates';
import type { Units } from './domain';
import { fromKg, toKg, unitLabel } from './units';

export interface WeightEntry {
  date: string; // YYYY-MM-DD
  kg: number;
}

/** A plausible adult body weight, in kg. Anything outside is a typo. */
export const BODY_WEIGHT_KG = { min: 20, max: 400 } as const;

/** Days in the trailing average. Daily weight moves with water and food; the 7-day average shows the trend. */
export const TREND_DAYS = 7;

/** Body weight in the user's units, to 0.1. */
export const bodyWeightValue = (kg: number, units: Units) => Math.round(fromKg(kg, units) * 10) / 10;

/** "78.4 kg", "172.8 lb". */
export const formatBodyWeight = (kg: number, units: Units) => `${bodyWeightValue(kg, units).toFixed(1)} ${unitLabel(units)}`;

/** "+0.4 kg", "−1.2 kg", "0.0 kg" (a true minus sign; a change that rounds to zero has no sign). */
export function formatWeightChange(deltaKg: number, units: Units): string {
  const raw = fromKg(deltaKg, units);
  const size = Math.round(Math.abs(raw) * 10) / 10; // round the size, so −1.25 and +1.25 both show 1.3
  const sign = size === 0 ? '' : raw > 0 ? '+' : '−';
  return `${sign}${size.toFixed(1)} ${unitLabel(units)}`;
}

/** Parses a typed weight ("78,4" works) in the user's units. Returns kg, or null when empty, invalid or implausible. */
export function parseBodyWeight(text: string, units: Units): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null;
  const kg = toKg(Number(t), units);
  return kg >= BODY_WEIGHT_KG.min && kg <= BODY_WEIGHT_KG.max ? kg : null;
}

/** Entries sorted by date, oldest first (the repository returns them this way; this makes it certain). */
export const byDate = (entries: readonly WeightEntry[]) => [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** The trend on a date: the mean of the weigh-ins in the `days` days up to and including it (null if none). */
export function averageOn(entries: readonly WeightEntry[], date: string, days = TREND_DAYS): number | null {
  const from = addDays(date, -(days - 1));
  let sum = 0;
  let n = 0;
  for (const e of entries) {
    if (e.date < from || e.date > date) continue;
    sum += e.kg;
    n += 1;
  }
  return n ? sum / n : null;
}

export interface TrendPoint extends WeightEntry {
  /** 7-day average ending on this date. */
  avg: number;
}

/** Each weigh-in with its trailing 7-day average, oldest first. */
export function trend(entries: readonly WeightEntry[], days = TREND_DAYS): TrendPoint[] {
  const sorted = byDate(entries);
  return sorted.map((e) => ({ ...e, avg: averageOn(sorted, e.date, days)! }));
}

export const WEIGHT_RANGES = ['1M', '3M', '6M', '1Y', 'All'] as const;
export type WeightRange = (typeof WEIGHT_RANGES)[number];
const RANGE_DAYS: Record<Exclude<WeightRange, 'All'>, number> = { '1M': 30, '3M': 91, '6M': 182, '1Y': 365 };

/** First date shown for a range ending today (null: everything). */
export const rangeStart = (range: WeightRange, today: string) => (range === 'All' ? null : addDays(today, -(RANGE_DAYS[range] - 1)));

/** The trend points in a range. Averages still use the days before the range, so the line doesn't jump at its start. */
export function trendInRange(entries: readonly WeightEntry[], range: WeightRange, today: string): TrendPoint[] {
  const start = rangeStart(range, today);
  return trend(entries).filter((p) => (start == null || p.date >= start) && p.date <= today);
}

export interface WeightSummary {
  latest: WeightEntry | null;
  /** Today's weigh-in, if logged. */
  today: WeightEntry | null;
  /** 7-day average at the latest weigh-in. */
  average: number | null;
  /** Change in the 7-day average over the last 7 and 30 days (null without a weigh-in back then). */
  change7: number | null;
  change30: number | null;
}

/** Change in the trend between `days` before the latest weigh-in and the latest one. */
function changeOver(sorted: readonly WeightEntry[], latest: WeightEntry, days: number): number | null {
  const then = averageOn(sorted, addDays(latest.date, -days));
  const now = averageOn(sorted, latest.date);
  return then == null || now == null ? null : now - then;
}

export function weightSummary(entries: readonly WeightEntry[], today: string): WeightSummary {
  const sorted = byDate(entries).filter((e) => e.date <= today);
  const latest = sorted[sorted.length - 1] ?? null;
  if (!latest) return { latest: null, today: null, average: null, change7: null, change30: null };
  return {
    latest,
    today: latest.date === today ? latest : null,
    average: averageOn(sorted, latest.date),
    change7: changeOver(sorted, latest, 7),
    change30: changeOver(sorted, latest, 30),
  };
}

export interface RangeStats {
  count: number;
  lowest: WeightEntry | null;
  highest: WeightEntry | null;
  /** Trend at the end of the range minus the trend at its start (null with fewer than two weigh-ins). */
  change: number | null;
}

export function rangeStats(points: readonly TrendPoint[]): RangeStats {
  if (!points.length) return { count: 0, lowest: null, highest: null, change: null };
  let lowest = points[0]!;
  let highest = points[0]!;
  for (const p of points) {
    if (p.kg < lowest.kg) lowest = p;
    if (p.kg > highest.kg) highest = p;
  }
  const strip = ({ date, kg }: WeightEntry) => ({ date, kg });
  return {
    count: points.length,
    lowest: strip(lowest),
    highest: strip(highest),
    change: points.length > 1 ? points[points.length - 1]!.avg - points[0]!.avg : null,
  };
}
