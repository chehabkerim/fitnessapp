import { expect, test } from '@playwright/test';

import { BASE, launch, logSet, newProfileDir, openApp, startTemplate } from './helpers';

test('profile: name and photo, your numbers, the way into Settings, and it all survives a reload', async () => {
  const ctx = await launch(newProfileDir());
  const page = await openApp(ctx);

  // One finished workout to count.
  await startTemplate(page, 'Arms');
  await logSet(page, 'Tricep Pushdown', 1, '30', '12');
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Discard them and finish' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  // Profile replaces the Settings tab.
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add your name' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Badges: 1 of 26 earned$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Days trained: 1. 1 workouts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Weekly schedule, Not set' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Google Drive backup, Off' })).toBeVisible();

  // Name and photo.
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('  Kerim   Chehab ');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add a photo', exact: true }).click()]);
  await chooser.setFiles('public/icons/icon-512.png');
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kerim Chehab' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Your photo. Edit profile' })).toBeVisible();

  // Rows open their screens; the gear opens Settings, with Profile still lit, and Back returns.
  await page.getByRole('button', { name: 'Weekly schedule, Not set' }).click();
  await expect(page.getByText('No training days yet')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kerim Chehab' })).toBeVisible();

  // Kept after a reload.
  await page.goto(`${BASE}/profile`);
  await expect(page.getByRole('heading', { name: 'Kerim Chehab' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Your photo. Edit profile' })).toBeVisible();

  // Removing the photo falls back to initials.
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add a photo. Edit profile' })).toContainText('KC');
  await ctx.close();
});
