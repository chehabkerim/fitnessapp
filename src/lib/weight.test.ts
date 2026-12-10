import { addDays } from './dates';
import {
  averageOn,
  bodyWeightValue,
  formatBodyWeight,
  formatWeightChange,
  parseBodyWeight,
  rangeStart,
  rangeStats,
  trend,
  trendInRange,
  weightSummary,
  type WeightEntry,
} from './weight';

const days = (start: string, kgs: number[]): WeightEntry[] => kgs.map((kg, i) => ({ date: addDays(start, i), kg }));

describe('formatting', () => {
  it('shows body weight to 0.1 in the user units', () => {
    expect(formatBodyWeight(78.43, 'metric')).toBe('78.4 kg');
    expect(formatBodyWeight(80, 'metric')).toBe('80.0 kg');
    expect(formatBodyWeight(78.4, 'imperial')).toBe('172.8 lb');
    expect(bodyWeightValue(78.46, 'metric')).toBe(78.5);
  });

  it('signs changes with a true minus, and none for zero', () => {
    expect(formatWeightChange(0.42, 'metric')).toBe('+0.4 kg');
    expect(formatWeightChange(-1.25, 'metric')).toBe('−1.3 kg');
    expect(formatWeightChange(0.02, 'metric')).toBe('0.0 kg');
    expect(formatWeightChange(-0.02, 'metric')).toBe('0.0 kg');
    expect(formatWeightChange(-1, 'imperial')).toBe('−2.2 lb');
  });
});

describe('parseBodyWeight', () => {
  it('reads decimals with a dot or comma and converts to kg', () => {
    expect(parseBodyWeight('78.4', 'metric')).toBe(78.4);
    expect(parseBodyWeight(' 78,4 ', 'metric')).toBe(78.4);
    expect(parseBodyWeight('172.8', 'imperial')).toBeCloseTo(78.38, 2);
    expect(parseBodyWeight('80.', 'metric')).toBe(80);
  });

  it('rejects empty, invalid and implausible values', () => {
    expect(parseBodyWeight('', 'metric')).toBeNull();
    expect(parseBodyWeight('abc', 'metric')).toBeNull();
    expect(parseBodyWeight('-70', 'metric')).toBeNull();
    expect(parseBodyWeight('7.8.4', 'metric')).toBeNull();
    expect(parseBodyWeight('15', 'metric')).toBeNull(); // under 20 kg
    expect(parseBodyWeight('784', 'metric')).toBeNull(); // over 400 kg
    expect(parseBodyWeight('30', 'imperial')).toBeNull(); // 13.6 kg
  });
});

describe('the 7-day trend', () => {
  it('averages the weigh-ins in the 7 days up to a date, skipping missed days', () => {
    const e = [
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-03', kg: 79 },
      { date: '2026-12-07', kg: 78 },
      { date: '2026-12-08', kg: 77 },
    ];
    expect(averageOn(e, '2026-12-07')).toBe(79); // 1st, 3rd, 7th
    expect(averageOn(e, '2026-12-08')).toBe(78); // 3rd, 7th, 8th (the 1st is 8 days back)
    expect(averageOn(e, '2026-11-30')).toBeNull();
    expect(averageOn(e, '2026-12-08', 1)).toBe(77);
  });

  it('gives every weigh-in its average, oldest first, whatever the input order', () => {
    const t = trend([
      { date: '2026-12-02', kg: 81 },
      { date: '2026-12-01', kg: 79 },
    ]);
    expect(t).toEqual([
      { date: '2026-12-01', kg: 79, avg: 79 },
      { date: '2026-12-02', kg: 81, avg: 80 },
    ]);
  });

  it('keeps the days before a range in its first averages', () => {
    const e = days('2026-11-01', Array.from({ length: 40 }, (_, i) => 90 - i * 0.1));
    const today = '2026-12-10';
    const pts = trendInRange(e, '1M', today);
    expect(rangeStart('1M', today)).toBe('2026-11-11');
    expect(rangeStart('All', today)).toBeNull();
    expect(pts[0]!.date).toBe('2026-11-11');
    expect(pts[0]!.avg).toBeCloseTo(averageOn(e, '2026-11-11')!, 6); // includes 5–10 November
    expect(pts.at(-1)!.date).toBe('2026-12-10');
    expect(trendInRange(e, 'All', today)).toHaveLength(40);
  });
});

describe('weightSummary', () => {
  it('is empty without weigh-ins', () => {
    expect(weightSummary([], '2026-12-10')).toEqual({ latest: null, today: null, average: null, change7: null, change30: null });
  });

  it('knows whether today is logged and measures the trend over 7 and 30 days', () => {
    const e = days('2026-11-01', Array.from({ length: 40 }, (_, i) => 90 - i * 0.1)); // 1 Nov … 10 Dec, −0.1 a day
    const s = weightSummary(e, '2026-12-10');
    expect(s.latest).toEqual({ date: '2026-12-10', kg: 86.1 });
    expect(s.today).toEqual(s.latest);
    expect(s.average).toBeCloseTo(86.4, 6);
    expect(s.change7).toBeCloseTo(-0.7, 6);
    expect(s.change30).toBeCloseTo(-3, 6);
  });

  it('anchors on the latest weigh-in and ignores future dates', () => {
    const s = weightSummary(
      [
        { date: '2026-12-01', kg: 80 },
        { date: '2026-12-08', kg: 79 },
        { date: '2026-12-20', kg: 70 },
      ],
      '2026-12-10',
    );
    expect(s.latest).toEqual({ date: '2026-12-08', kg: 79 });
    expect(s.today).toBeNull();
    expect(s.change7).toBe(-1); // 79 on the 8th against 80 on the 1st
    expect(s.change30).toBeNull(); // nothing around 8 November
  });
});

describe('rangeStats', () => {
  it('finds the lowest and highest weigh-ins and the change in trend', () => {
    const pts = trend(days('2026-12-01', [80, 79.5, 81, 79]));
    const s = rangeStats(pts);
    expect(s.count).toBe(4);
    expect(s.lowest).toEqual({ date: '2026-12-04', kg: 79 });
    expect(s.highest).toEqual({ date: '2026-12-03', kg: 81 });
    expect(s.change).toBeCloseTo(pts[3]!.avg - 80, 6);
  });

  it('has no change with a single weigh-in', () => {
    expect(rangeStats(trend([{ date: '2026-12-01', kg: 80 }])).change).toBeNull();
    expect(rangeStats([])).toEqual({ count: 0, lowest: null, highest: null, change: null });
  });
});
