/**
 * @jest-environment node
 */
// Checks the real gym log when it is in the repo root (gym-log-2026.json; not committed). Without it, skipped.
// Run: npm run gymlog:check
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import { formatGain, formatProgressWeight } from '../lib/progress';
import { createTestDb } from './testing';

const FILE = join(__dirname, '..', '..', 'gym-log-2026.json');
const present = existsSync(FILE);

(present ? describe : describe.skip)('real gym log (gym-log-2026.json)', () => {
  it('imports and shows the expected progress', async () => {
    const { repos: r } = await createTestDb();
    const data = JSON.parse(readFileSync(FILE, 'utf8'));
    const now = new Date(2026, 11, 31, 12).getTime();
    const result = r.progress.importGymLog(data, now);
    const p = r.progress.summary('2026-12-31');
    const lift = (name: string) => p.lifts.find((l) => l.exercise.name === name);
    const loggedPrs = r.workouts.history().reduce((n, h) => n + (r.workouts.detail(h.workout.id)?.entries.filter((e) => e.we.loggedPr).length ?? 0), 0);

    const lines = [
      `Imported ${result.added} sessions (${result.sets} sets, ${result.exercisesCreated} new exercises, ${result.skippedVariants} variants without weight skipped)`,
      `Header: ${p.yearSessions} sessions and ${p.yearPrs} PRs this year (PR flags in the log: ${loggedPrs})`,
      `Completion: ${p.completion == null ? '—' : Math.round(p.completion * 100) + '%'}; lifts up 50%+: ${p.bigGainers} of ${p.lifts.length}`,
      '',
      'Lift                          start    best    last    gain  sessions  series',
      ...p.gains.map((l) =>
        [
          l.exercise.name.padEnd(28),
          formatProgressWeight(l.start.weightKg, 'metric').padStart(7),
          formatProgressWeight(l.best.weightKg, 'metric').padStart(7),
          formatProgressWeight(l.last.weightKg, 'metric').padStart(7),
          formatGain(l.gain).padStart(7),
          String(l.sessions).padStart(9),
          String(l.seriesCount).padStart(7),
        ].join(' '),
      ),
      '',
      `Unmapped names (their own exercises): ${result.unmapped.join(', ') || 'none'}`,
    ];
    console.log(lines.join('\n'));

    expect(Math.abs(p.yearSessions - 211)).toBeLessThanOrEqual(5);
    expect(Math.abs(p.yearPrs - 106)).toBeLessThanOrEqual(10);
    expect([lift('Preacher Curl')?.start.weightKg, formatProgressWeight(lift('Preacher Curl')!.best.weightKg, 'metric'), formatGain(lift('Preacher Curl')!.gain)]).toEqual([24, '66.3', '176%']);
    expect([lift('Lat Pulldown')?.start.weightKg, formatProgressWeight(lift('Lat Pulldown')!.best.weightKg, 'metric')]).toEqual([52, '81.3']);
    // Idempotent on the real file too.
    expect(r.progress.importGymLog(data, now).added).toBe(0);
  });
});

if (!present) {
  it('real gym log: skipped (put gym-log-2026.json in the repo root to check it)', () => undefined);
}
