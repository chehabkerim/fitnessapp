import { expect, test, type Page } from '@playwright/test';

import { completeSet, dismissRestAlertPrompt, launch, newProfileDir, openApp, reps, startTemplate, weight } from './helpers';

// e2e/fixtures/gym-log-sample.json is synthetic (scripts/sample-gymlog.mjs): 194 sessions in 2026.
const FIXTURE = 'e2e/fixtures/gym-log-sample.json';

async function importGymLog(page: Page) {
  await page.getByRole('tab', { name: 'Settings' }).click();
  const version = page.getByText(/^Version /);
  // Hidden until the version line is tapped five times.
  await expect(page.getByRole('button', { name: 'Import gym log (JSON)' })).toHaveCount(0);
  for (let i = 0; i < 5; i++) await version.click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Import gym log (JSON)' }).click()]);
  await chooser.setFiles(FIXTURE);
}

test('gym log import fills Progress, is idempotent, and a new workout updates Progress', async () => {
  const ctx = await launch(newProfileDir());
  const page = await openApp(ctx);

  // Empty state before any workout
  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByText('Log your first workout to see progress here.')).toBeVisible();

  await importGymLog(page);
  await expect(page.getByText(/^Imported 194 sessions \(1,748 sets\)/)).toBeVisible();
  // Running it again adds nothing
  const [again] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Import gym log (JSON)' }).click()]);
  await again.setFiles(FIXTURE);
  await expect(page.getByText(/^Nothing new to import\. 194 already imported, skipped\./)).toBeVisible();

  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByText(/sessions and [\d,]+ PRs this year\./)).toBeVisible();
  await expect(page.getByLabel('Sessions: 194', { exact: true })).toBeVisible();
  await expect(page.getByLabel('PRs: 234', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Lifts up 50%+: 16 of 18', { exact: true })).toBeVisible();
  // The chart opens on the biggest gain
  await expect(page.getByRole('radio', { name: 'Preacher Curl' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Start: 26.3', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Best: 67.5', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Gain: 157%', { exact: true })).toBeVisible();
  // A 26 → 44 kg jump is a new setup: gain counts from there, and the chart says so
  await page.getByRole('radio', { name: 'Chest' }).click();
  await page.getByRole('radio', { name: 'Flat Press' }).click();
  await expect(page.getByText(/The line breaks where the weight jumped more than 40%/)).toBeVisible();
  await expect(page.getByLabel('Gain: 32%', { exact: true })).toBeVisible();
  // Last below best is called out in the table
  await expect(page.getByLabel(/^Lat Pulldown: start 51\.3 kg, best 82\.5, last 81\.3 \(below best\), up 61%$/)).toBeVisible();
  // Imported sessions show in History, without a duration
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByRole('button', { name: /, Back & Chest$/ }).first()).toBeVisible();

  // Log a heavier incline press: the PR fires live, and Progress updates as soon as the workout is finished.
  await page.getByRole('tab', { name: 'Train' }).click();
  await startTemplate(page, 'Back & Chest');
  const EX = 'Incline Dumbbell Bench Press';
  await weight(page, EX, 1).fill('32');
  await reps(page, EX, 1).fill('8');
  await completeSet(page, EX, 1).click();
  await dismissRestAlertPrompt(page);
  await expect(page.getByLabel('Personal record. Plus Ultra')).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Discard them and finish' }).click();
  await expect(page.getByText('Workout complete')).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  await page.getByRole('tab', { name: 'Progress' }).click();
  await expect(page.getByLabel('Sessions: 195', { exact: true })).toBeVisible();
  await expect(page.getByLabel('PRs: 235', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Chest' }).click();
  await page.getByRole('radio', { name: 'Incline Dumbbell Bench Press' }).click();
  await expect(page.getByLabel('Best: 32', { exact: true })).toBeVisible();
  await ctx.close();
});
