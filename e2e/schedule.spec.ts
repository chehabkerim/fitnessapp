import { expect, test, type Page } from '@playwright/test';

import { launch, logSet, newProfileDir, openApp, startTemplate } from './helpers';

const day = (page: Page, label: string | RegExp) => page.getByRole('button', { name: label });

test('weekly schedule drives Train; the History calendar marks trained, missed and planned days and opens each day', async () => {
  const ctx = await launch(newProfileDir());
  // Wednesday 9 December 2026, 18:00 local; time runs on from there (animations need it).
  await ctx.clock.install({ time: new Date(2026, 11, 9, 18, 0) });
  await ctx.clock.resume();
  const page = await openApp(ctx);
  // A deadline on every action (the installed clock otherwise leaves one waiting forever here).
  page.setDefaultTimeout(8000);

  // Build the week: Back & Chest on Monday and Friday, Arms on Wednesday.
  await page.getByRole('button', { name: 'Weekly schedule' }).click();
  await expect(page.getByText('No training days yet')).toBeVisible();
  for (const [weekday, template] of [
    ['Monday', 'Back & Chest'],
    ['Wednesday', 'Arms'],
    ['Friday', 'Back & Chest'],
    ['Friday', 'Arms'],
  ]) {
    await page.getByRole('button', { name: `Add a template to ${weekday}` }).click();
    await page.getByRole('button', { name: `Add ${template}` }).click();
  }
  await page.getByRole('button', { name: 'Remove Arms from Friday' }).click();
  await expect(page.getByText('3 training days · 4 rest')).toBeVisible();
  // Already on the day: can't be added twice.
  await page.getByRole('button', { name: 'Add a template to Monday' }).click();
  await expect(page.getByRole('button', { name: 'Back & Chest, already on this day' })).toBeDisabled();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('button', { name: 'Back & Chest, already on this day' })).toBeHidden();
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  // Train: today's plan is up next.
  await expect(page.getByText('Planned today')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Arms', exact: true })).toBeVisible();
  await startTemplate(page, 'Arms');
  await logSet(page, 'Tricep Pushdown', 1, '30', '12');
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Discard them and finish' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Done for today')).toBeVisible();
  await expect(page.getByText(/^Next: Back & Chest, Friday\./)).toBeVisible();

  // Log some food today.
  await page.getByRole('tab', { name: 'Food' }).click();
  await page.getByRole('button', { name: 'Add food to Lunch' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name (optional)').fill('Burrito');
  await page.getByLabel('Calories (kcal)').fill('650');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByLabel('650 kcal eaten', { exact: true })).toBeVisible();

  // Tuesday 15th: Friday and Monday were missed; today is a rest day.
  await ctx.clock.setSystemTime(new Date(2026, 11, 15, 9, 0));
  await page.goto('http://localhost:4173/workouts');
  await expect(page.getByText('Rest day')).toBeVisible();
  await expect(page.getByText(/^Next: Arms, tomorrow\./)).toBeVisible();

  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'Dec 2026' })).toBeVisible();
  await expect(page.getByLabel('This week: 0 of 3 planned days trained')).toBeVisible();
  await expect(page.getByLabel('This month: 1 days trained')).toBeVisible();
  await expect(page.getByLabel('Total: 1 days trained')).toBeVisible();
  await expect(day(page, 'Wednesday 9 December: trained; planned: Arms; food logged')).toBeVisible();
  await expect(day(page, 'Friday 11 December: missed; planned: Back & Chest')).toBeVisible();
  await expect(day(page, 'Monday 14 December: missed; planned: Back & Chest')).toBeVisible();
  await expect(day(page, 'Tuesday 15 December, today')).toBeVisible();
  await expect(day(page, 'Wednesday 16 December: planned: Arms')).toBeVisible();
  // Before the schedule existed nothing was planned, so nothing was missed.
  await expect(day(page, 'Monday 7 December')).toBeVisible();

  // A missed day.
  await day(page, /^Friday 11 December/).click();
  await expect(page.getByRole('heading', { name: 'Missed' })).toBeVisible();
  await expect(page.getByText('Back & Chest was planned. No workout logged.')).toBeVisible();
  await expect(page.getByText('No food logged')).toBeVisible();

  // Step back to the trained day: its workout and food.
  await page.getByRole('button', { name: 'Previous day' }).click();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('heading', { name: 'Trained' })).toBeVisible();
  await expect(page.getByRole('button', { name: '18:00, Arms' })).toBeVisible();
  await expect(page.getByLabel('650 kcal eaten', { exact: true })).toBeVisible();
  await expect(page.getByText('Burrito')).toBeVisible();

  // Open in Food goes to that date.
  await page.getByRole('button', { name: 'Open in Food' }).click();
  await expect(page.getByRole('button', { name: 'Wed 9 Dec. Go to today' })).toBeVisible();
  // (The day screen stays mounted in the hidden History tab.)
  await expect(page.getByLabel('650 kcal eaten', { exact: true }).filter({ visible: true })).toHaveCount(1);

  // Back on History (still on that day), the workout opens from the day screen.
  await page.getByRole('tab', { name: 'History' }).click();
  await page.getByRole('button', { name: '18:00, Arms' }).click();
  await expect(page).toHaveURL(/\/history\/workout\?id=/);

  // A change from today on (from the calendar's Schedule link) leaves past days as they were.
  await page.goto('http://localhost:4173/history');
  await page.getByRole('button', { name: 'Edit weekly schedule' }).click();
  await page.getByRole('button', { name: 'Remove Back & Chest from Friday' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByLabel('This week: 0 of 2 planned days trained')).toBeVisible();
  await expect(day(page, 'Friday 11 December: missed; planned: Back & Chest')).toBeVisible();
  await expect(day(page, 'Friday 18 December')).toBeVisible();
  await ctx.close();
});
