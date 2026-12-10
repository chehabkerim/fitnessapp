import { nextStreakBadge, streakMessage, weekStreak } from './streak';

// 2026-12-10 is a Thursday; its week starts Monday 7 December.
const TODAY = '2026-12-10';

describe('weekStreak', () => {
  it('is zero with no workouts', () => {
    expect(weekStreak([], TODAY)).toEqual({ weeks: 0, thisWeek: 0, counted: false, toGo: 2 });
  });

  it('counts weeks in a row with 2+ workouts, keeping last week’s run alive while this week is in progress', () => {
    const dates = [
      '2026-11-17', '2026-11-19', // week of 16 Nov
      '2026-11-23', '2026-11-26', // week of 23 Nov
      '2026-11-30', '2026-12-04', // week of 30 Nov
      '2026-12-08', // this week: one so far
    ];
    expect(weekStreak(dates, TODAY)).toEqual({ weeks: 3, thisWeek: 1, counted: false, toGo: 1 });
    // A second workout this week extends it.
    expect(weekStreak([...dates, '2026-12-10'], TODAY)).toEqual({ weeks: 4, thisWeek: 2, counted: true, toGo: 0 });
  });

  it('rest days never break it; a week with fewer than two workouts does', () => {
    // Twice a week with days off between: still a run.
    expect(weekStreak(['2026-11-30', '2026-12-06', '2026-12-07', '2026-12-08'], TODAY).weeks).toBe(2);
    // Last week had one workout: the run before it no longer reaches today.
    expect(weekStreak(['2026-11-23', '2026-11-24', '2026-12-01'], TODAY).weeks).toBe(0);
  });

  it('counts workouts, like the badges: two in one day make a week count', () => {
    expect(weekStreak(['2026-12-09', '2026-12-09'], TODAY)).toMatchObject({ weeks: 1, counted: true });
  });

  it('ignores dates after today', () => {
    expect(weekStreak(['2026-12-10', '2026-12-11'], TODAY)).toMatchObject({ thisWeek: 1, counted: false });
  });
});

describe('streakMessage', () => {
  it('says what keeps it going, never what was lost', () => {
    expect(streakMessage({ weeks: 0, thisWeek: 0, counted: false, toGo: 2 })).toBe('Train twice this week to start a streak.');
    expect(streakMessage({ weeks: 0, thisWeek: 1, counted: false, toGo: 1 })).toBe('1 more workout this week starts a streak.');
    expect(streakMessage({ weeks: 3, thisWeek: 1, counted: false, toGo: 1 })).toBe('1 more workout this week makes it 4 weeks in a row.');
    expect(streakMessage({ weeks: 3, thisWeek: 0, counted: false, toGo: 2 })).toBe('2 more workouts this week make it 4 weeks in a row.');
    expect(streakMessage({ weeks: 1, thisWeek: 2, counted: true, toGo: 0 })).toBe('This week counts. Your streak has started.');
    expect(streakMessage({ weeks: 4, thisWeek: 3, counted: true, toGo: 0 })).toBe('This week counts. 4 weeks in a row.');
  });
});

describe('nextStreakBadge', () => {
  it('points at the next Consistency badge', () => {
    expect(nextStreakBadge(0).id).toBe('two_week_run');
    expect(nextStreakBadge(2).id).toBe('month_strong');
    expect(nextStreakBadge(51).id).toBe('year_of_iron');
    expect(nextStreakBadge(60).id).toBe('year_of_iron');
  });
});
