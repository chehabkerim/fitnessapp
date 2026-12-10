import { bestDayStreak, dayStreak, streakMessage } from './streak';

const TODAY = '2026-12-10';

describe('dayStreak', () => {
  it('is zero with nothing logged', () => {
    expect(dayStreak([], TODAY)).toEqual({ days: 0, loggedToday: false });
  });

  it('counts days in a row with anything logged, including today', () => {
    expect(dayStreak(['2026-12-08', '2026-12-09', '2026-12-10'], TODAY)).toEqual({ days: 3, loggedToday: true });
  });

  it('keeps yesterday’s run alive until today is over', () => {
    expect(dayStreak(['2026-12-07', '2026-12-08', '2026-12-09'], TODAY)).toEqual({ days: 3, loggedToday: false });
  });

  it('a day with nothing logged ends the run before it', () => {
    expect(dayStreak(['2026-12-05', '2026-12-06', '2026-12-08', '2026-12-09'], TODAY).days).toBe(2);
    expect(dayStreak(['2026-12-05', '2026-12-06', '2026-12-08'], TODAY).days).toBe(0); // nothing yesterday or today
    expect(dayStreak(['2026-12-05', '2026-12-06', '2026-12-10'], TODAY)).toEqual({ days: 1, loggedToday: true });
  });

  it('ignores duplicates (a workout and a meal the same day) and future dates', () => {
    expect(dayStreak(['2026-12-09', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'], TODAY)).toEqual({ days: 2, loggedToday: true });
  });

  it('runs across months and years', () => {
    expect(dayStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01').days).toBe(3);
  });
});

describe('bestDayStreak', () => {
  it('finds the longest run', () => {
    expect(bestDayStreak([])).toBe(0);
    expect(bestDayStreak(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06'])).toBe(3);
  });
});

describe('streakMessage', () => {
  it('says what keeps it going, never what was lost', () => {
    expect(streakMessage({ days: 0, loggedToday: false })).toBe('Log a workout, food or your weight today to start a streak.');
    expect(streakMessage({ days: 4, loggedToday: false })).toBe('Log a workout, food or your weight today to make it 5 days.');
    expect(streakMessage({ days: 1, loggedToday: true })).toBe('Logged today. Your streak has started.');
    expect(streakMessage({ days: 5, loggedToday: true })).toBe('Logged today. 5 days in a row.');
  });
});
