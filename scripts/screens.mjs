// Renders the Plus Ultra screens at 390px into design/plus-ultra/built/: every screen in Neon, and the main
// screens in the other colour schemes. Needs `npm run build:web` and dist/ served on port 4173.
// Usage: node scripts/screens.mjs [Neon Ultraviolet Volt Mono Coral]   (SCREENS_ONLY=schedule|home for one part)
// Builds a realistic history with Playwright's clock, then captures on a touch device (keypad, no hover).
// Usage: npm run build:web && node scripts/serve.mjs 4173 & node scripts/ignite-screens.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = 'http://localhost:4173';
const OUT = new URL('../design/plus-ultra/built/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const EXE = process.env.PW_CHROMIUM_PATH || undefined;
const EX = 'Incline Dumbbell Bench Press';
const LAT = 'Lat Pulldown';
const at = (d, hms) => new Date(`2026-09-${d}T${hms}`);

/** Close pages first so pagehide saves, like a real tab close. */
async function close(ctx) {
  for (const pg of ctx.pages()) await pg.close({ runBeforeUnload: true });
  await ctx.close();
}

async function context(profile, { touch }) {
  return chromium.launchPersistentContext(profile, {
    acceptDownloads: true,
    executablePath: EXE,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: touch,
    isMobile: touch,
  });
}

async function page(ctx, time) {
  await ctx.clock.install({ time });
  await ctx.clock.resume();
  const p = await ctx.newPage();
  await p.goto(`${BASE}/workouts`);
  await p.getByText('Up next').or(p.getByRole('button', { name: 'Finish' })).first().waitFor();
  return p;
}

const skipRest = async (p) => {
  const skip = p.getByRole('button', { name: 'Skip rest' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
};
const notNow = async (p) => {
  const b = p.getByRole('button', { name: 'Not now' });
  if (await b.isVisible({ timeout: 800 }).catch(() => false)) await b.click();
};

/** Desktop logging (typing into the value boxes). */
async function log(p, exercise, set, w, r) {
  await p.getByLabel(new RegExp(`^(Weight|Added weight), ${exercise}, set ${set}$`)).fill(w);
  await p.getByLabel(`Reps, ${exercise}, set ${set}`, { exact: true }).fill(r);
  await p.getByRole('button', { name: `Complete ${exercise}, set ${set}`, exact: true }).click();
  await notNow(p);
  await skipRest(p);
}

async function goTo(p, exercise) {
  await p.getByRole('button', { name: `Go to ${exercise}` }).first().click();
}

async function finish(p) {
  await p.getByRole('button', { name: 'Finish' }).first().click();
  const discard = p.getByRole('button', { name: 'Discard them and finish' });
  if (await discard.isVisible({ timeout: 1500 }).catch(() => false)) await discard.click();
  await p.getByText('Workout complete').waitFor();
  await p.getByRole('button', { name: 'Done', exact: true }).click();
}

async function history(profile, scheme) {
  const ctx = await context(profile, { touch: false });
  const p = await page(ctx, at(20, '09:00:00'));
  if (scheme !== 'Neon') {
    await p.goto(`${BASE}/settings`);
    await p.getByRole('radio', { name: new RegExp(`^${scheme} colour scheme`) }).click();
    await p.waitForTimeout(600);
    await p.goto(`${BASE}/workouts`);
    await p.getByText('Up next').waitFor();
  }
  // Sunday 20: Back & Chest
  await p.getByRole('button', { name: 'Start Back & Chest' }).click();
  await log(p, EX, 1, '22.5', '10');
  await log(p, EX, 2, '22.5', '9');
  await log(p, EX, 3, '22.5', '8');
  await goTo(p, LAT);
  await log(p, LAT, 1, '70', '2');
  await log(p, LAT, 2, '60', '8');
  await finish(p);
  // Mon 21, Tue 22 (Arms), Wed 23
  for (const [day, start] of [['21', 'Start an empty workout'], ['22', 'Start Arms'], ['23', 'Start an empty workout']]) {
    await ctx.clock.setSystemTime(at(day, '18:00:00'));
    await p.reload();
    await p.getByText('Up next').waitFor();
    if (start === 'Start Arms') {
      await p.getByRole('button', { name: 'Start Arms' }).click();
      for (const [ex, w, r] of [['Tricep Pushdown', '30', '12'], ['Tricep Pushdown', '32.5', '10'], ['Tricep Pushdown', '32.5', '9']]) {
        const n = await p.getByRole('checkbox', { name: new RegExp(`^Completed ${ex}`) }).count();
        await log(p, ex, n + 1, w, r);
      }
    } else {
      await p.getByRole('button', { name: 'Start an empty workout' }).click();
      await p.getByRole('button', { name: 'Add exercise' }).click();
      await p.getByRole('checkbox', { name: 'Upper Back Row' }).click();
      await p.getByRole('button', { name: 'Add 1 exercise' }).click();
      await log(p, 'Upper Back Row', 1, '45', '12');
      await p.getByRole('button', { name: /Add set to Upper Back Row/ }).click();
      await log(p, 'Upper Back Row', 2, '45', '11');
    }
    await finish(p);
  }
  await close(ctx);
}

async function capture(profile, scheme) {
  const all = scheme === 'Neon';
  const shot = (p, name) => p.screenshot({ path: join(OUT, `${name}-${scheme.toLowerCase()}.png`) });
  // Thursday 24: Train
  let ctx = await context(profile, { touch: true });
  let p = await page(ctx, at(24, '18:00:00'));
  const nudge = p.getByRole('button', { name: 'Not now' });
  if (await nudge.isVisible().catch(() => false)) await nudge.click();
  await p.waitForTimeout(600);
  await shot(p, '1-train');

  // Start Back & Chest; set 1 done (desktop typing is simplest for set-up), set 2 prefilled 25 × 8
  await close(ctx);
  ctx = await context(profile, { touch: false });
  p = await page(ctx, at(24, '18:00:00'));
  await p.getByRole('button', { name: 'Start Back & Chest' }).click();
  await log(p, EX, 1, '22.5', '10');
  await p.getByLabel(`Weight, ${EX}, set 2`, { exact: true }).fill('25');
  await p.getByLabel(`Reps, ${EX}, set 2`, { exact: true }).fill('8');
  await p.getByLabel(`Weight, ${EX}, set 3`, { exact: true }).count();
  await p.waitForTimeout(400);
  await close(ctx);

  // Touch device from here: active workout at 24:13
  ctx = await context(profile, { touch: true });
  p = await page(ctx, at(24, '18:24:13'));
  await p.goto(`${BASE}/workout/active`);
  await p.getByRole('button', { name: 'Finish' }).waitFor();
  await p.waitForTimeout(600);
  await shot(p, '2-active');

  // Keypad for the weight of set 2
  await p.getByRole('button', { name: new RegExp(`^Weight, ${EX}, set 2: `) }).click();
  await p.waitForTimeout(400);
  await shot(p, '3-keypad');
  await p.getByRole('button', { name: 'Done', exact: true }).click();

  // Complete set 2 → PR; rest showing 1:24 of 2:00
  await ctx.clock.setSystemTime(at(24, '18:25:02'));
  await p.getByRole('button', { name: `Complete ${EX}, set 2`, exact: true }).click();
  await ctx.clock.setSystemTime(at(24, '18:25:38'));
  await p.waitForTimeout(700);
  await shot(p, '4-pr-rest');

  // Finish with Lat Pulldown records too
  await p.getByRole('button', { name: 'Skip rest' }).click();
  await close(ctx);
  ctx = await context(profile, { touch: false });
  p = await page(ctx, at(24, '18:40:00'));
  await p.goto(`${BASE}/workout/active`);
  await p.getByRole('button', { name: 'Finish' }).waitFor();
  await p.getByLabel(`Weight, ${EX}, set 3`, { exact: true }).fill('25');
  await p.getByLabel(`Reps, ${EX}, set 3`, { exact: true }).fill('8');
  await p.getByRole('button', { name: `Complete ${EX}, set 3`, exact: true }).click();
  await skipRest(p);
  await goTo(p, LAT);
  await log(p, LAT, 1, '65', '6');
  await log(p, LAT, 2, '65', '6');
  await ctx.clock.setSystemTime(at(24, '18:52:18'));
  await close(ctx);
  ctx = await context(profile, { touch: true });
  p = await page(ctx, at(24, '18:52:18'));
  await p.goto(`${BASE}/workout/active`);
  await p.getByRole('button', { name: 'Finish' }).first().click();
  await p.getByRole('button', { name: 'Discard them and finish' }).click();
  await p.getByText('Workout complete').waitFor();
  await p.waitForTimeout(600);
  await shot(p, '5-complete');

  // The restyled secondary screens (Settings in every scheme, the rest in Neon)
  await p.getByRole('button', { name: 'Done', exact: true }).click();
  for (const [path, name, ready] of [
    ['/history', '6-history', 'History'],
    ['/exercises', '7-exercises', 'Back & Chest'],
    ['/profile', '25-profile', 'Days trained'],
    ['/settings', '9-settings', 'Units'],
  ].filter(([, name]) => all || name === '9-settings' || name === '25-profile')) {
    await p.goto(`${BASE}${path}`);
    await p.getByText(ready).first().waitFor({ timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(500);
    await shot(p, name);
  }
  if (all) {
    await p.getByText('About', { exact: true }).scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await shot(p, '10-about');
    await p.goto(`${BASE}/exercises`);
    await p.getByText(EX).first().click();
    await p.waitForTimeout(700);
    await shot(p, '8-exercise-detail');

    // Stage 2: badges
    await p.goto(`${BASE}/workouts`);
    await p.getByText('Up next').first().waitFor();
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(OUT, 'train-full-neon.png'), fullPage: true });
    await p.goto(`${BASE}/badges`);
    await p.waitForTimeout(800);
    await shot(p, '11-badges');
    await p.goto(`${BASE}/badges/detail?id=plus_ultra`);
    await p.waitForTimeout(800);
    await p.screenshot({ path: join(OUT, '12-badge-detail-neon.png'), fullPage: true });
    await allEarned(p);
    await p.goto(`${BASE}/badges`);
    await p.waitForTimeout(800);
    await p.screenshot({ path: join(OUT, '13-badges-all-earned-neon.png'), fullPage: true });
  }
  await close(ctx);
}

/** Imports an export with every badge earned (to show all tiers and icons). Replaces the data. */
async function allEarned(p) {
  await p.goto(`${BASE}/settings/data`);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export JSON' }).click()]);
  const data = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  const ids = ['first_rep', 'ten_down', 'quarter_century', 'half_hundred', 'centurion', 'iron_regular', 'two_week_run', 'month_strong', 'eight_week_engine', 'quarter_year', 'half_year_hero', 'year_of_iron', 'plus_ultra', 'beyond_10', 'beyond_50', 'clean_sweep', 'tonnes_10', 'tonnes_50', 'tonnes_100', 'tonnes_500', 'tonnes_1000', 'early_riser', 'night_shift', 'comeback', 'no_set_left_behind', 'full_rotation'];
  data.tables.badges_earned = ids.map((badgeId, i) => ({ id: i + 1, badgeId, earnedAt: at(24, '18:00:00').getTime() - i * 86400000, workoutId: null }));
  const file = join(tmpdir(), `all-badges-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(data));
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Import JSON' }).click()]);
  await chooser.setFiles(file);
  await p.getByRole('button', { name: 'Import and replace' }).click();
  await p.getByText(/Imported your backup/).waitFor();
}

/** Progress, filled from the synthetic sample gym log (imported with the hidden Settings tool). */
async function progress(scheme) {
  const ctx = await context(mkdtempSync(join(tmpdir(), `screens-progress-${scheme}-`)), { touch: false });
  await ctx.clock.install({ time: new Date('2026-12-01T18:00:00') });
  await ctx.clock.resume();
  const p = await ctx.newPage();
  await p.goto(`${BASE}/settings`);
  if (scheme !== 'Neon') await p.getByRole('radio', { name: new RegExp(`^${scheme} colour scheme`) }).click();
  const version = p.getByText(/^Version /);
  for (let i = 0; i < 5; i++) await version.click();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Import gym log (JSON)' }).click()]);
  await chooser.setFiles(new URL('../e2e/fixtures/gym-log-sample.json', import.meta.url).pathname);
  await p.getByText(/^Imported /).waitFor();
  await p.getByRole('tab', { name: 'Progress' }).click();
  await p.getByText(/PRs this year/).waitFor();
  await p.waitForTimeout(600);
  await p.screenshot({ path: join(OUT, `14-progress-${scheme.toLowerCase()}.png`) });
  if (scheme === 'Neon') {
    await p.setViewportSize({ width: 390, height: 3500 });
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(OUT, '14-progress-full-neon.png') });
  }
  await close(ctx);
}

/** The food log, filled with your own foods and quick adds (no Open Food Facts needed). */
async function food(scheme) {
  const ctx = await context(mkdtempSync(join(tmpdir(), `screens-food-${scheme}-`)), { touch: false });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/settings`);
  if (scheme !== 'Neon') await p.getByRole('radio', { name: new RegExp(`^${scheme} colour scheme`) }).click();
  await p.getByRole('tab', { name: 'Food' }).click();
  const newFood = async (meal, name, per, kcal, protein, carbs, fat, serving) => {
    await p.getByRole('button', { name: `Add food to ${meal}` }).click();
    await p.getByRole('button', { name: 'New food' }).click();
    await p.getByLabel('Food name').fill(name);
    if (per) await p.getByRole('radio', { name: per }).click();
    await p.getByLabel('Calories (kcal)').fill(kcal);
    await p.getByLabel('Protein (g)').fill(protein);
    await p.getByLabel('Carbs (g)').fill(carbs);
    await p.getByLabel('Fat (g)').fill(fat);
    if (serving) await p.getByLabel('Serving size (g)').fill(serving);
    await p.getByRole('button', { name: 'Save food' }).click();
    await p.getByRole('button', { name: `Add to ${meal}` }).click();
    await p.getByText(name).first().waitFor();
  };
  await newFood('Breakfast', 'Porridge oats', null, '375', '13', '60', '7.5', '40');
  await newFood('Breakfast', 'Greek yoghurt', null, '97', '9', '3.6', '5', '150');
  await newFood('Lunch', 'Chicken wrap', 'Serving', '480', '34', '45', '16');
  await p.getByRole('button', { name: 'Add food to Dinner' }).click();
  await p.getByRole('button', { name: 'Quick add' }).click();
  await p.getByLabel('Name (optional)').fill('Pasta out');
  await p.getByLabel('Calories (kcal)').fill('820');
  await p.getByRole('button', { name: 'Add', exact: true }).click();
  await p.getByText('Pasta out').waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(OUT, `15-food-${scheme.toLowerCase()}.png`) });
  if (scheme === 'Neon') {
    await p.getByRole('button', { name: /^Porridge oats,/ }).click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(OUT, '16-food-item-neon.png') });
    await p.goBack();
    await p.getByRole('button', { name: 'Add food to Snacks' }).click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(OUT, '17-food-add-neon.png') });
    await p.getByRole('button', { name: 'Scan barcode' }).click();
    await p.waitForTimeout(800);
    await p.screenshot({ path: join(OUT, '18-food-scan-neon.png') });
  }
  await close(ctx);
}

/**
 * The weekly schedule, Train following it, the History calendar and day screens. The sample gym log fills
 * November; the schedule (Mon Back & Chest, Wed Arms, Fri Back & Chest) starts 2 Nov, and "today" is Mon 30 Nov.
 */
async function schedule(scheme) {
  const ctx = await context(mkdtempSync(join(tmpdir(), `screens-schedule-${scheme}-`)), { touch: false });
  await ctx.clock.install({ time: new Date('2026-11-02T07:00:00') });
  await ctx.clock.resume();
  const p = await ctx.newPage();
  await p.goto(`${BASE}/settings`);
  if (scheme !== 'Neon') await p.getByRole('radio', { name: new RegExp(`^${scheme} colour scheme`) }).click();
  const version = p.getByText(/^Version /);
  for (let i = 0; i < 5; i++) await version.click();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Import gym log (JSON)' }).click()]);
  await chooser.setFiles(new URL('../e2e/fixtures/gym-log-sample.json', import.meta.url).pathname);
  await p.getByText(/^Imported /).waitFor();
  await p.goto(`${BASE}/schedule`);
  for (const [weekday, template] of [['Monday', 'Back & Chest'], ['Wednesday', 'Arms'], ['Friday', 'Back & Chest']]) {
    await p.getByRole('button', { name: `Add a template to ${weekday}` }).click();
    await p.getByRole('button', { name: `Add ${template}` }).click();
    await p.waitForTimeout(250);
  }
  await ctx.clock.setSystemTime(new Date('2026-11-30T07:30:00'));
  for (const [date, name, kcal] of [['2026-11-27', 'Chicken wrap', '540'], ['2026-11-27', 'Steak and rice', '820'], ['2026-11-30', 'Porridge', '380']]) {
    await p.goto(`${BASE}/food?date=${date}`);
    await p.getByRole('button', { name: 'Add food to Lunch' }).click();
    await p.getByRole('button', { name: 'Quick add' }).click();
    await p.getByLabel('Name (optional)').fill(name);
    await p.getByLabel('Calories (kcal)').fill(kcal);
    await p.getByRole('button', { name: 'Add', exact: true }).click();
    await p.getByText(name).first().waitFor();
  }
  const lower = scheme.toLowerCase();
  if (scheme === 'Neon') {
    await p.goto(`${BASE}/schedule`);
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(OUT, '19-schedule-neon.png'), fullPage: true });
  }
  await p.goto(`${BASE}/workouts`);
  await p.getByText('Planned today').waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(OUT, `20-train-schedule-${lower}.png`) });
  await p.goto(`${BASE}/history`);
  await p.getByLabel(/^This week: /).waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(OUT, `21-calendar-${lower}.png`) });
  if (scheme === 'Neon') {
    await p.goto(`${BASE}/history/day?date=2026-11-27`);
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(OUT, '22-day-trained-neon.png'), fullPage: true });
    await p.goto(`${BASE}/history/day?date=2026-11-18`);
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(OUT, '23-day-missed-neon.png') });
    await p.goto(`${BASE}/history/day?date=2026-12-02`);
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(OUT, '24-day-planned-neon.png') });
  }
  await close(ctx);
}

/** Seventy mornings of weigh-ins up to yesterday (a few missed), imported with Settings → Import. */
async function seedWeights(p, today) {
  await p.goto(`${BASE}/settings/data`);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export JSON' }).click()]);
  const data = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  const rows = [];
  for (let i = 70; i >= 1; i--) {
    if (i % 9 === 4) continue;
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const kg = 82.6 - (70 - i) * 0.045 + Math.sin(i * 1.7) * 0.45 + ((i * 7) % 5) * 0.08;
    rows.push({ id: rows.length + 1, date, weightKg: Math.round(kg * 10) / 10, createdAt: 0, updatedAt: 0 });
  }
  data.tables.body_weights = rows;
  const file = join(tmpdir(), `weights-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(data));
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Import JSON' }).click()]);
  await chooser.setFiles(file);
  await p.getByRole('button', { name: 'Import and replace' }).click();
  await p.getByText(/Imported your backup/).waitFor();
}

/**
 * Home (every scheme), and in Neon the weigh-in sheet (touch number pad) and the weight screen. The sample gym log
 * runs to Sunday 29 November, so Home is that evening: a week with four workouts and a long weekly streak.
 */
async function home(scheme) {
  const shot = (p, name) => p.screenshot({ path: join(OUT, `${name}-${scheme.toLowerCase()}.png`) });
  const ctx = await context(mkdtempSync(join(tmpdir(), `screens-home-${scheme}-`)), { touch: true });
  const today = new Date('2026-11-29T19:30:00');
  await ctx.clock.install({ time: today });
  await ctx.clock.resume();
  const p = await ctx.newPage();
  await p.goto(`${BASE}/settings`);
  await p.getByText('Units').first().waitFor();
  if (scheme !== 'Neon') await p.getByRole('radio', { name: new RegExp(`^${scheme} colour scheme`) }).click();
  await seedWeights(p, today);
  await p.goto(`${BASE}/settings`);
  const version = p.getByText(/^Version /);
  for (let i = 0; i < 5; i++) await version.click();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Import gym log (JSON)' }).click()]);
  await chooser.setFiles(new URL('../e2e/fixtures/gym-log-sample.json', import.meta.url).pathname);
  await p.getByText(/^Imported /).waitFor();
  await p.goto(BASE);
  await p.getByRole('heading', { name: 'Home' }).waitFor();
  await p.waitForTimeout(700);
  await shot(p, '26-home');
  if (scheme === 'Neon') {
    await p.getByRole('button', { name: 'Log today' }).click();
    for (const k of ['7', '9', 'Decimal point', '1']) await p.getByRole('button', { name: k, exact: true }).click();
    await p.waitForTimeout(400);
    await shot(p, '27-weight-sheet');
    await p.getByRole('button', { name: 'Save weight' }).click();
    await p.waitForTimeout(500);
    await shot(p, '26-home-logged');
    await p.goto(`${BASE}/weight`);
    await p.getByRole('heading', { name: 'Weight' }).waitFor();
    await p.waitForTimeout(700);
    await shot(p, '28-weight');
  }
  await close(ctx);
}

const only = process.env.SCREENS_ONLY; // e.g. SCREENS_ONLY=schedule: just that part
const schemes = process.argv.slice(2).length ? process.argv.slice(2) : ['Neon', 'Ultraviolet', 'Volt', 'Mono', 'Coral', 'BakuDeku'];
for (const scheme of schemes) {
  const profile = mkdtempSync(join(tmpdir(), `screens-${scheme}-`));
  if (!only) {
    await history(profile, scheme);
    await capture(profile, scheme);
    await progress(scheme);
    await food(scheme);
  }
  if (!only || only === 'schedule') await schedule(scheme);
  if (!only || only === 'home') await home(scheme);
  console.log(`captured ${scheme}`);
}
