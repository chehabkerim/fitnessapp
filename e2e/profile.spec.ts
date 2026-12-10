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

  // Profile (and Settings inside it) opens from your photo on Home; neither is a tab.
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Profile' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Home' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Add your name' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Badges: 1 of 26 earned$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Days trained: 1. 1 workouts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Weekly schedule, Not set' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Google Drive backup, Off' })).toBeVisible();

  // Name and photo.
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('  Kerim   Chehab ');
  // A file that isn't a readable image says so (instead of nothing happening).
  const [broken] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose from library' }).click()]);
  await broken.setFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not really a photo') });
  await expect(page.getByText(/^That photo couldn’t be opened/)).toBeVisible();

  // From the photo library (no camera forced): the picker has no capture attribute, and it's in the page while
  // choosing (iPhones drop the answer of a detached one), then removed.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose from library' }).click()]);
  expect(await chooser.element().getAttribute('capture')).toBeNull();
  expect(await chooser.element().evaluate((el) => el.isConnected)).toBe(true);
  await chooser.setFiles('public/icons/icon-512.png');
  await expect(page.getByText(/^That photo couldn’t be opened/)).toHaveCount(0);
  await expect.poll(() => page.locator('input[type="file"]').count()).toBe(0);
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible();
  // Take a photo asks for the camera.
  const [camera] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Take a photo' }).click()]);
  expect(await camera.element().getAttribute('capture')).toBe('environment');
  await camera.setFiles([]);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kerim Chehab' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Your photo. Edit profile' })).toBeVisible();

  // Rows open their screens; the gear opens Settings, with Home still lit, and Back returns.
  await page.getByRole('button', { name: 'Weekly schedule, Not set' }).click();
  await expect(page.getByText('No training days yet')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Home' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kerim Chehab' })).toBeVisible();
  // Profile's own Back returns to Home, where your initials or photo open it again.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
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

test('exercise photo: from the library or the camera', async () => {
  const ctx = await launch(newProfileDir());
  const page = await openApp(ctx);
  await page.goto(`${BASE}/exercises`);
  await page.getByRole('button', { name: /^Lat Pulldown/ }).click();
  const [camera] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Take a photo' }).click()]);
  expect(await camera.element().getAttribute('capture')).toBe('environment');
  await camera.setFiles([]);
  const [library] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Photo from library' }).click()]);
  expect(await library.element().getAttribute('capture')).toBeNull();
  await library.setFiles('public/icons/icon-512.png');
  // With a photo, the add buttons go; the menu offers replacing it either way.
  await expect(page.getByRole('button', { name: 'Photo from library' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Exercise options' }).click();
  await expect(page.getByRole('button', { name: 'Replace with a photo from library' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replace with a new photo' })).toBeVisible();
  await ctx.close();
});
