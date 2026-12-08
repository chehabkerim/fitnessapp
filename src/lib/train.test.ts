import { lastDoneLabel, orderByUpNext, trainPlan, weekTotals } from './train';

const templates = [
  { id: 1, name: 'Back & Chest', position: 0 },
  { id: 2, name: 'Arms', position: 1 },
];

describe('up next', () => {
  it('puts never-done templates first, in template order', () => {
    expect(orderByUpNext(templates, []).map((x) => x.template.name)).toEqual(['Back & Chest', 'Arms']);
  });

  it('picks the template done least recently', () => {
    const finished = [
      { templateId: 1, name: 'Back & Chest', date: '2026-09-22', startedAt: 1 },
      { templateId: 2, name: 'Arms', date: '2026-09-20', startedAt: 2 },
    ];
    const order = orderByUpNext(templates, finished);
    expect(order.map((x) => x.template.name)).toEqual(['Arms', 'Back & Chest']);
    expect(order[0]!.lastDone).toBe('2026-09-20');
  });

  it('counts repeats of a template by name', () => {
    const finished = [
      { templateId: 1, name: 'Back & Chest', date: '2026-09-10', startedAt: 1 },
      { templateId: null, name: 'Back & Chest', date: '2026-09-23', startedAt: 3 },
      { templateId: 2, name: 'Arms', date: '2026-09-20', startedAt: 2 },
    ];
    expect(orderByUpNext(templates, finished).map((x) => [x.template.name, x.lastDone])).toEqual([
      ['Arms', '2026-09-20'],
      ['Back & Chest', '2026-09-23'],
    ]);
  });
});

describe('labels and totals', () => {
  it('describes when a template was last done', () => {
    expect(lastDoneLabel(null, '2026-09-24')).toBe('Not done yet');
    expect(lastDoneLabel('2026-09-24', '2026-09-24')).toBe('Last done today');
    expect(lastDoneLabel('2026-09-23', '2026-09-24')).toBe('Last done yesterday');
    expect(lastDoneLabel('2026-09-20', '2026-09-24')).toBe('Last done 4 days ago');
  });

  it('totals the current Monday-start week', () => {
    const rows = [
      { date: '2026-09-24', volume: 5000, setsCompleted: 15 },
      { date: '2026-09-21', volume: 7480, setsCompleted: 29 },
      { date: '2026-09-20', volume: 9999, setsCompleted: 30 }, // Sunday of last week
    ];
    expect(weekTotals(rows, '2026-09-24')).toEqual({ workouts: 2, volume: 12480, sets: 44 });
  });
});

describe('train plan with a schedule', () => {
  // 2026-12-07 is a Monday.
  const versions = [
    {
      effectiveFrom: '2026-11-30',
      items: [
        { weekday: 1 as const, templateId: 1, name: 'Back & Chest', position: 0 },
        { weekday: 1 as const, templateId: 2, name: 'Arms', position: 1 },
        { weekday: 4 as const, templateId: 2, name: 'Arms', position: 0 },
        { weekday: 6 as const, templateId: null, name: 'Legs', position: 0 },
      ],
    },
  ];
  const three = [...templates, { id: 3, name: 'Cardio', position: 2 }];

  it('falls back to least recently done without a schedule', () => {
    const plan = trainPlan(templates, [], [], '2026-12-07');
    expect(plan.kind).toBe('free');
    if (plan.kind === 'free') expect(plan.upNext?.template.name).toBe('Back & Chest');
  });

  it("puts today's planned templates first", () => {
    const plan = trainPlan(three, [{ templateId: 1, name: 'Back & Chest', date: '2026-12-06', startedAt: 1 }], versions, '2026-12-07');
    expect(plan.kind).toBe('today');
    if (plan.kind !== 'today') return;
    expect(plan.upNext.template.name).toBe('Back & Chest');
    expect(plan.alsoToday).toBe(1);
    expect(plan.others.map((o) => o.template.name)).toEqual(['Arms', 'Cardio']);
  });

  it("moves on once one of today's templates is done", () => {
    const plan = trainPlan(three, [{ templateId: 1, name: 'Back & Chest', date: '2026-12-07', startedAt: 1 }], versions, '2026-12-07');
    expect(plan.kind === 'today' && plan.upNext.template.name).toBe('Arms');
  });

  it('says when today is done, and names the next planned day', () => {
    const done = [
      { templateId: 1, name: 'Back & Chest', date: '2026-12-07', startedAt: 1 },
      { templateId: 2, name: 'Arms', date: '2026-12-07', startedAt: 2 },
    ];
    const plan = trainPlan(three, done, versions, '2026-12-07');
    expect(plan.kind).toBe('done');
    if (plan.kind === 'done') expect(plan.next).toEqual({ date: '2026-12-10', names: ['Arms'] });
  });

  it('shows a rest day, skipping planned templates that were deleted', () => {
    // Friday: Saturday's template is gone, so Monday is next.
    const plan = trainPlan(three, [], versions, '2026-12-11');
    expect(plan.kind).toBe('rest');
    if (plan.kind !== 'rest') return;
    expect(plan.next).toEqual({ date: '2026-12-14', names: ['Back & Chest', 'Arms'] });
    expect(plan.others.map((o) => o.template.name)).toEqual(['Back & Chest', 'Arms', 'Cardio']);
  });
});
