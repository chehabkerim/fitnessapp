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
  // The streak bar: this week's days, and a weekly streak (weeks in a row with 2+ workouts; rest days never break it).
  await expect(page.getByRole('button', { name: /^This week\. Monday: rest; .*Thursday \(today\): rest; .*Open calendar$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Weekly streak: 0 weeks in a row with 2 or more workouts\. Train twice this week to start a streak\. Open Two-Week Run badge$/ })).toBeVisible();
  await expect(page.getByText('Train twice this week to start a streak.')).toBeVisible();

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
  await expect(page.getByText('1 more workout this week starts a streak.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Thursday \(today\): trained; .*Open calendar$/ })).toBeVisible();
  // The flame opens the next Consistency badge.
  await page.getByRole('button', { name: /^Weekly streak: / }).click();
  await expect(page.getByRole('heading', { name: 'Two-Week Run' })).toBeVisible();
  await ctx.close();
});
