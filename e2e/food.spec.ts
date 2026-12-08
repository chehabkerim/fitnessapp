import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { launch, newProfileDir, openApp } from './helpers';

// Open Food Facts is answered by stand-in responses here (in its documented response format), so the test
// checks the app's handling, not the live service.
async function fakeOpenFoodFacts(ctx: BrowserContext, opts: { offline?: boolean } = {}) {
  await ctx.route(/openfoodfacts\.org/, (route) => {
    const url = route.request().url();
    if (opts.offline) return route.abort('internetdisconnected');
    if (url.includes('/api/v2/product/5000000000017'))
      return route.fulfill({
        json: { status: 1, product: { code: '5000000000017', product_name: 'Greek yoghurt', brands: 'Dairy Co', serving_size: '150 g', serving_quantity: 150, nutriments: { 'energy-kcal_100g': 97, proteins_100g: 9, carbohydrates_100g: 3.6, fat_100g: 5 } } },
      });
    if (url.includes('/api/v2/product/')) return route.fulfill({ status: 404, json: { status: 0, status_verbose: 'product not found' } });
    if (url.includes('search'))
      return route.fulfill({
        json: { hits: [{ code: '5000000000024', product_name: 'Porridge oats', brands: 'Mill', serving_size: '40 g', serving_quantity: 40, nutriments: { 'energy-kcal_100g': 375, proteins_100g: 13, carbohydrates_100g: 60, fat_100g: 7.5 } }] },
      });
    return route.abort();
  });
}

const total = (page: Page, kcal: string) => page.getByLabel(`${kcal} kcal eaten`, { exact: true });

test('food log: search, scan, create, quick add, edit, delete, copy yesterday, persists', async () => {
  const ctx = await launch(newProfileDir());
  await fakeOpenFoodFacts(ctx);
  const page = await openApp(ctx);

  await page.getByRole('tab', { name: 'Food' }).click();
  await expect(page.getByText('Nothing logged yet today.')).toBeVisible();
  await expect(total(page, '0')).toBeVisible();

  // Search Open Food Facts, log 80 g
  await page.getByRole('button', { name: 'Add food to Breakfast' }).click();
  await page.getByLabel('Search foods').fill('oats');
  await page.getByLabel('Search foods').press('Enter');
  await page.getByRole('button', { name: /^Porridge oats, Mill/ }).click();
  await expect(page.getByText('375 kcal per 100 g', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Grams' }).click();
  await page.getByLabel('Amount in grams').fill('80');
  await page.getByRole('button', { name: 'Add to Breakfast' }).click();
  await expect(total(page, '300')).toBeVisible();

  // Scan (typed barcode) → found → one serving (150 g)
  await page.getByRole('button', { name: 'Add food to Lunch' }).click();
  await page.getByRole('button', { name: 'Scan barcode' }).click();
  await page.getByLabel('Barcode number').fill('5000000000017');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('1 serving = 150 g')).toBeVisible();
  await page.getByRole('button', { name: 'Add to Lunch' }).click();
  await expect(total(page, '446')).toBeVisible();

  // Scan → not found → create it from the label (barcode filled in) → log it
  await page.getByRole('button', { name: 'Add food to Lunch' }).click();
  await page.getByRole('button', { name: 'Scan barcode' }).click();
  await page.getByLabel('Barcode number').fill('5099999999993');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('Not in Open Food Facts')).toBeVisible();
  await page.getByRole('button', { name: 'Create this food' }).click();
  await expect(page.getByLabel('Barcode (optional)')).toHaveValue('5099999999993');
  // Save always responds: it says what's missing
  await page.getByRole('button', { name: 'Save food' }).click();
  await expect(page.getByText('Add a name and the calories to save.')).toBeVisible();
  await page.getByLabel('Food name').fill('Protein bar');
  await page.getByRole('radio', { name: 'Serving' }).click();
  await page.getByLabel('Calories (kcal)').fill('220');
  await page.getByLabel('Protein (g)').fill('20');
  await page.getByRole('button', { name: 'Save food' }).click();
  await page.getByRole('button', { name: 'Add to Lunch' }).click();
  await expect(total(page, '666')).toBeVisible();

  // Quick add
  await page.getByRole('button', { name: 'Add food to Dinner' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name (optional)').fill('Pizza out');
  await page.getByLabel('Calories (kcal)').fill('900');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(total(page, '1,566')).toBeVisible();

  // Edit an entry's amount, then delete another
  await page.getByRole('button', { name: /^Porridge oats, 80 g/ }).click();
  await page.getByLabel('Amount in grams').fill('40');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(total(page, '1,416')).toBeVisible();
  await page.getByRole('button', { name: /^Pizza out,/ }).click();
  await page.getByRole('button', { name: 'Delete entry' }).click();
  await page.getByRole('button', { name: 'Delete entry' }).last().click();
  await expect(total(page, '516')).toBeVisible();

  // Kept after a reload
  await page.reload();
  await page.getByRole('tab', { name: 'Food' }).click();
  await expect(total(page, '516')).toBeVisible();

  // Copy yesterday's meal
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByText('Yesterday')).toBeVisible();
  await page.getByRole('button', { name: 'Add food to Snacks' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Calories (kcal)').fill('100');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(total(page, '100')).toBeVisible();
  await page.getByRole('button', { name: 'Next day' }).click();
  await page.getByRole('button', { name: "Copy yesterday's snacks" }).click();
  await expect(total(page, '616')).toBeVisible();
  await ctx.close();
});

test('food search offline: saved foods still work and the error is clear', async () => {
  const ctx = await launch(newProfileDir());
  await fakeOpenFoodFacts(ctx);
  const page = await openApp(ctx);
  await page.getByRole('tab', { name: 'Food' }).click();
  await page.getByRole('button', { name: 'Add food to Breakfast' }).click();
  await ctx.setOffline(true);
  await page.getByLabel('Search foods').fill('oats');
  await page.getByLabel('Search foods').press('Enter');
  await expect(page.getByText('No connection. Your saved foods still work offline.')).toBeVisible();
  await ctx.close();
});

test('food search falls back to the legacy search when the search service fails', async () => {
  const ctx = await launch(newProfileDir());
  await fakeOpenFoodFacts(ctx);
  // The search service is unreachable (e.g. blocked); the legacy search answers.
  await ctx.route(/search\.openfoodfacts\.org/, (route) => route.abort('failed'));
  const page = await openApp(ctx);
  await page.getByRole('tab', { name: 'Food' }).click();
  await page.getByRole('button', { name: 'Add food to Breakfast' }).click();
  await page.getByLabel('Search foods').fill('oats');
  await page.getByLabel('Search foods').press('Enter');
  await expect(page.getByRole('button', { name: /^Porridge oats, Mill/ })).toBeVisible();
  await ctx.close();
});

test('a barcode Open Food Facts knows only by its local-language name still logs', async () => {
  const ctx = await launch(newProfileDir());
  await ctx.route(/openfoodfacts\.org/, (route) =>
    route.fulfill({ json: { status: 1, product: { code: '4000000000016', product_name: '', lc: 'de', product_name_de: 'Naturjoghurt', nutriments: { 'energy-kcal_100g': 62 } } } }),
  );
  const page = await openApp(ctx);
  await page.getByRole('tab', { name: 'Food' }).click();
  await page.getByRole('button', { name: 'Add food to Breakfast' }).click();
  await page.getByRole('button', { name: 'Scan barcode' }).click();
  await page.getByLabel('Barcode number').fill('4000000000016');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('62 kcal per 100 g', { exact: true })).toBeVisible();
  await expect(page.getByText('Naturjoghurt').first()).toBeVisible();
  await ctx.close();
});

test('the exercise library opens from Train', async () => {
  const ctx = await launch(newProfileDir());
  const page = await openApp(ctx);
  await expect(page.getByRole('tab', { name: 'Exercises' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Exercise library' }).click();
  await expect(page.getByRole('button', { name: 'New exercise' })).toBeVisible();
  await ctx.close();
});
