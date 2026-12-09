import { cleanName, initials, profileSummary, sinceLabel } from './profile';

describe('profile', () => {
  it('sums workouts, days trained, PRs and the first date', () => {
    expect(
      profileSummary([
        { date: '2026-11-03', prs: 2 },
        { date: '2026-09-14', prs: 0 },
        { date: '2026-11-03', prs: 1 },
      ]),
    ).toEqual({ workouts: 3, daysTrained: 2, prs: 3, since: '2026-09-14' });
    expect(profileSummary([])).toEqual({ workouts: 0, daysTrained: 0, prs: 0, since: null });
  });

  it('labels when training started', () => {
    expect(sinceLabel('2026-09-14')).toBe('Training since Sep 2026');
    expect(sinceLabel(null)).toBe('Your first workout starts the log');
  });

  it('makes initials and tidy names', () => {
    expect(initials('Kerim Chehab')).toBe('KC');
    expect(initials('  kerim  ')).toBe('K');
    expect(initials('Ana María de la Cruz')).toBe('AC');
    expect(initials('')).toBeNull();
    expect(initials(null)).toBeNull();
    expect(cleanName('  Kerim   Chehab ')).toBe('Kerim Chehab');
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('x'.repeat(60))).toHaveLength(40);
  });
});
