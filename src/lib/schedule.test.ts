import {
  addMonths,
  attendance,
  calendarMonth,
  dayKind,
  hasSchedule,
  monthGrid,
  monthSummary,
  nextPlannedDay,
  normaliseWeek,
  planOn,
  relativeDayLabel,
  remainingPlan,
  sameWeek,
  versionOn,
  weekdayOf,
  weekPlanOf,
  type ScheduleVersion,
} from './schedule';

// 2026-12-07 is a Monday.
const v1: ScheduleVersion = {
  effectiveFrom: '2026-11-30',
  items: [
    { weekday: 1, templateId: 1, name: 'Back & Chest', position: 0 },
    { weekday: 4, templateId: 2, name: 'Arms', position: 0 },
  ],
};
const v2: ScheduleVersion = {
  effectiveFrom: '2026-12-09',
  items: [
    { weekday: 3, templateId: 2, name: 'Arms', position: 1 },
    { weekday: 3, templateId: 1, name: 'Back & Chest', position: 0 },
    { weekday: 6, templateId: null, name: 'Legs', position: 0 },
  ],
};

describe('weekdays and versions', () => {
  it('numbers weekdays Monday = 1 to Sunday = 7', () => {
    expect(weekdayOf('2026-12-07')).toBe(1);
    expect(weekdayOf('2026-12-13')).toBe(7);
    expect(weekdayOf('2026-12-10')).toBe(4);
  });

  it('judges each day by the version in force then', () => {
    expect(versionOn([v2, v1], '2026-11-29')).toBeNull();
    expect(versionOn([v2, v1], '2026-12-08')).toBe(v1);
    expect(versionOn([v2, v1], '2026-12-09')).toBe(v2);
    expect(planOn([v1, v2], '2026-12-07').map((p) => p.name)).toEqual(['Back & Chest']);
    // Thursday was Arms under v1, but v2 (from Wednesday 9th) has nothing on Thursday.
    expect(planOn([v1, v2], '2026-12-03').map((p) => p.name)).toEqual(['Arms']);
    expect(planOn([v1, v2], '2026-12-10')).toEqual([]);
    // In position order.
    expect(planOn([v1, v2], '2026-12-09').map((p) => p.name)).toEqual(['Back & Chest', 'Arms']);
  });

  it('turns a version into the builder week, leaving out deleted templates', () => {
    const week = weekPlanOf(v2);
    expect(week[3]).toEqual([1, 2]);
    expect(week[6]).toEqual([]);
    expect(weekPlanOf(null)[1]).toEqual([]);
    expect(sameWeek(week, weekPlanOf(v2))).toBe(true);
    expect(sameWeek(week, weekPlanOf(v1))).toBe(false);
  });

  it('cleans a plan: known templates, once a day', () => {
    const week = normaliseWeek({ 1: [1, 1, 9, 2], 8: [1] } as never, new Set([1, 2]));
    expect(week[1]).toEqual([1, 2]);
    expect(week[7]).toEqual([]);
  });

  it('knows whether a schedule is in use', () => {
    expect(hasSchedule([], '2026-12-08')).toBe(false);
    expect(hasSchedule([v1], '2026-12-08')).toBe(true);
    expect(hasSchedule([{ effectiveFrom: '2026-12-01', items: [] }], '2026-12-08')).toBe(false);
  });
});

describe('next planned day', () => {
  it('finds the next day with templates, skipping deleted ones', () => {
    expect(nextPlannedDay([v1], '2026-12-07')).toEqual({ date: '2026-12-10', items: [v1.items[1]] });
    // From Wednesday 9th under v2: Saturday's template is deleted, so next Wednesday.
    expect(nextPlannedDay([v1, v2], '2026-12-09')?.date).toBe('2026-12-16');
    expect(nextPlannedDay([], '2026-12-09')).toBeNull();
  });

  it('labels it relative to today', () => {
    expect(relativeDayLabel('2026-12-08', '2026-12-07')).toBe('Tomorrow');
    expect(relativeDayLabel('2026-12-10', '2026-12-07')).toBe('Thursday');
    expect(relativeDayLabel('2026-12-14', '2026-12-07')).toBe('Next Monday');
  });
});

describe('days', () => {
  it('classifies trained, missed, planned and rest days', () => {
    expect(dayKind('2026-12-01', '2026-12-08', 1, 1)).toBe('trained');
    expect(dayKind('2026-12-01', '2026-12-08', 0, 2)).toBe('trained');
    expect(dayKind('2026-12-01', '2026-12-08', 1, 0)).toBe('missed');
    expect(dayKind('2026-12-08', '2026-12-08', 1, 0)).toBe('planned');
    expect(dayKind('2026-12-12', '2026-12-08', 2, 0)).toBe('planned');
    expect(dayKind('2026-12-01', '2026-12-08', 0, 0)).toBe('rest');
  });

  it('works out what is still to do today, by template or by name', () => {
    const plan = [
      { templateId: 1, name: 'Back & Chest' },
      { templateId: 2, name: 'Arms' },
    ];
    expect(remainingPlan(plan, [])).toEqual(plan);
    expect(remainingPlan(plan, [{ templateId: 2, name: 'Arms' }])).toEqual([plan[0]]);
    expect(remainingPlan(plan, [{ templateId: null, name: 'Back & Chest' }])).toEqual([plan[1]]);
    // An unrelated workout doesn't tick anything off.
    expect(remainingPlan(plan, [{ templateId: null, name: 'Cardio' }])).toEqual(plan);
  });
});

describe('month calendar', () => {
  it('lays a month out in Monday-start weeks', () => {
    const grid = monthGrid('2026-12'); // 1 Dec 2026 is a Tuesday
    expect(grid.length % 7).toBe(0);
    expect(grid[0]).toBeNull();
    expect(grid[1]).toBe('2026-12-01');
    expect(grid.filter(Boolean)).toHaveLength(31);
    expect(monthGrid('2026-06')[0]).toBe('2026-06-01'); // a Monday
    expect(monthGrid('2027-02').filter(Boolean)).toHaveLength(28);
  });

  it('steps months across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-03', -14)).toBe('2025-01');
  });

  it('marks each day and sums up the month', () => {
    const today = '2026-12-10'; // Thursday
    const days = calendarMonth('2026-12', {
      versions: [v1, v2],
      workoutsByDate: new Map([
        ['2026-12-07', 1],
        ['2026-12-05', 1],
        ['2026-12-10', 2],
      ]),
      foodDates: new Set(['2026-12-07', '2026-12-08']),
      today,
    });
    const day = (d: string) => days.find((x) => x?.date === d)!;
    expect(day('2026-12-07')).toMatchObject({ kind: 'trained', workouts: 1, planned: ['Back & Chest'], food: true });
    expect(day('2026-12-05')).toMatchObject({ kind: 'trained', planned: [] }); // unplanned workout still counts
    expect(day('2026-12-03')).toMatchObject({ kind: 'missed', planned: ['Arms'] });
    expect(day('2026-12-09')).toMatchObject({ kind: 'missed', planned: ['Back & Chest', 'Arms'] });
    expect(day('2026-12-08')).toMatchObject({ kind: 'rest', food: true });
    expect(day('2026-12-10')).toMatchObject({ kind: 'trained', today: true, workouts: 2 });
    expect(day('2026-12-16')).toMatchObject({ kind: 'planned' });
    // Saturday's template was deleted: not planned from today on.
    expect(day('2026-12-12')).toMatchObject({ kind: 'rest', planned: [] });
    // Before the first version: nothing planned.
    expect(day('2026-12-01')).toMatchObject({ kind: 'rest' }); // v1 starts 30 Nov, but Tuesday is free

    // Planned days to date: 3 Dec (missed), 7 Dec (trained), 9 Dec (missed); 10 Dec isn't planned under v2.
    expect(monthSummary(days, today)).toEqual({ workouts: 4, plannedDays: 3, plannedTrained: 1 });
  });

  it('keeps a deleted template on past days', () => {
    const days = calendarMonth('2026-12', { versions: [v2], workoutsByDate: new Map(), foodDates: new Set(), today: '2026-12-20' });
    expect(days.find((x) => x?.date === '2026-12-12')).toMatchObject({ kind: 'missed', planned: ['Legs'] });
  });

  it("doesn't count today as missed before it's over", () => {
    const days = calendarMonth('2026-12', { versions: [v1], workoutsByDate: new Map(), foodDates: new Set(), today: '2026-12-07' });
    expect(days.find((x) => x?.date === '2026-12-07')).toMatchObject({ kind: 'planned', today: true });
    expect(monthSummary(days, '2026-12-07')).toEqual({ workouts: 0, plannedDays: 1, plannedTrained: 0 }); // 3 Dec
  });
});

describe('attendance', () => {
  it('counts days trained this week against planned days, this month and in total', () => {
    const a = attendance({
      versions: [v1, v2],
      workoutsByDate: new Map([
        ['2026-11-20', 1],
        ['2026-12-05', 1],
        ['2026-12-07', 2], // two workouts, one day
        ['2026-12-10', 1],
      ]),
      foodDates: new Set(),
      today: '2026-12-10', // Thursday; week of Mon 7th
    });
    // Planned this week: Mon 7th (v1), Wed 9th (v2); Saturday's template is deleted.
    expect(a.week).toEqual({ trained: 2, planned: 2 });
    expect(a.month).toBe(3);
    expect(a.total).toBe(4);
  });

  it('has nothing planned without a schedule', () => {
    expect(attendance({ versions: [], workoutsByDate: new Map(), foodDates: new Set(), today: '2026-12-10' })).toEqual({ week: { trained: 0, planned: 0 }, month: 0, total: 0 });
  });
});
