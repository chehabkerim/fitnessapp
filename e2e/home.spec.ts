import { expect, test } from '@playwright/test';

import { BASE, launch, logSet, newProfileDir } from './helpers';

test('Home opens first: today’s workout, a morning weigh-in, food today and this week', async () => {
  const ctx = await launch(newProfileDir());
  await ctx.clock.install({ time: new Date('2026-12-10T07:45:00') }); // a Thursday morning
  await ctx.clock.resume();
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(BASE);

  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Home' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab')).toHaveText(['Home', 'Train', 'Food', 'History', 'Progress']);
  await expect(page.getByText('Up next')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Back & Chest' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Food today: nothing logged yet. Open Food' })).toBeVisible();
  // The day streak (a workout, food or a weigh-in keeps a day), and below the tiles, this week's training.
  await expect(page.getByRole('button', { name: /^Day streak: 0 days in a row with something logged\. Log a workout, food or your weight today to start a streak\. This week: Monday: nothing logged; .*Thursday \(today\): nothing logged; .*Open calendar$/ })).toBeVisible();
  await expect(page.getByText('Log a workout, food or your weight today to start a streak.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^This week: 0 days trained\. Open calendar$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thursday 10 December, today' })).toBeVisible();

  // Log this morning's weight (desktop types; phones get a number pad). A typo is refused.
  await page.getByRole('button', { name: 'Log weight' }).click();
  const box = page.getByRole('textbox', { name: 'Weight in kg' });
  await box.fill('7.8');
  await page.getByRole('button', { name: 'Save weight' }).click();
  await expect(page.getByText('Enter your weight in kg (20–400 kg).')).toBeVisible();
  await box.fill('78,4');
  await box.press('Enter');
  await expect(page.getByRole('button', { name: /^Body weight: 78\.4 kg\. Logged today\. Open weight$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log today' })).toHaveCount(0);
  // A weigh-in is enough to keep the day.
  await expect(page.getByText('Logged today. Your streak has started.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Day streak: 1 day in a row.*Thursday \(today\): logged weight; .*Open calendar$/ })).toBeVisible();

  // Yesterday too (the sheet offers today or yesterday), prefilled with the last weigh-in.
  await page.getByRole('button', { name: /^Body weight/ }).click();
  await expect(page.getByRole('heading', { name: 'Weight' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '78.4 kg' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit today’s weight' }).click();
  await expect(page.getByRole('textbox', { name: 'Weight in kg' })).toHaveValue('78.4');
  await page.getByRole('textbox', { name: 'Weight in kg' }).fill('78.2');
  await page.getByRole('button', { name: 'Save weight' }).click();
  await expect(page.getByRole('button', { name: '10 Dec 2026: 78.2 kg. Edit' })).toBeVisible();

  // The weigh-in shows on the day in History, and on Profile.
  await page.goto(`${BASE}/history/day?date=2026-12-10`);
  await expect(page.getByRole('button', { name: 'Weight: 78.2 kg. Open weight' })).toBeVisible();
  await page.goto(`${BASE}/profile`);
  await expect(page.getByRole('button', { name: 'Body weight, 78.2 kg' })).toBeVisible();

  // Kept after a reload; Progress shows it too.
  await page.goto(`${BASE}/progress`);
  await expect(page.getByRole('button', { name: /^Body weight: 78\.2 kg\./ })).toBeVisible();

  // Deleting it from the weight screen brings the Log button back on Home.
  await page.goto(`${BASE}/weight`);
  await page.getByRole('button', { name: '10 Dec 2026: 78.2 kg. Edit' }).click();
  await page.getByRole('button', { name: 'Delete weigh-in' }).click();
  await expect(page.getByText('No weigh-ins yet')).toBeVisible();
  await page.goto(BASE);
  await expect(page.getByRole('button', { name: 'Log weight' })).toBeVisible();

  // Start the planned workout straight from Home; finishing it ticks today and moves the streak message on.
  await page.getByRole('button', { name: 'Start Back & Chest' }).click();
  await logSet(page, 'Incline Dumbbell Bench Press', 1, '22.5', '10');
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Discard them and finish' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.goto(BASE);
  await expect(page.getByText('Logged today. Your streak has started.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Day streak: 1 day in a row.*Thursday \(today\): logged workout; .*Open calendar$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^This week: 1 day trained\. Open calendar$/ })).toBeVisible();
  // The streak bar opens the History calendar.
  await page.getByRole('button', { name: /^Day streak: / }).click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await ctx.close();
});
