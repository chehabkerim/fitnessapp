import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { launch, newProfileDir, openApp } from './helpers';

// Google sign-in and Drive are faked here (Google's script and the Drive REST API answered from memory),
// so the test checks the app's backup flow end to end without a Google account.
const EMAIL = 'tester@example.com';
type FakeDrive = { file: { id: string; content: string; modifiedTime: string } | null; uploads: number };

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid https://www.googleapis.com/auth/userinfo.email';
const GIS = `window.google = { accounts: { oauth2: {
  initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'test-token', expires_in: 3599, scope: '${SCOPE}' }), 10) }),
  initCodeClient: (cfg) => ({ requestCode: () => setTimeout(() => cfg.callback({ code: 'test-code', scope: '${SCOPE}' }), 10) }),
  revoke: (t, done) => done && done(),
} } };`;

/** The site's token helper (/api/google-token), faked: `refresh` answers 'ok' or 'revoked'. */
type FakeHelper = { calls: string[]; refresh: 'ok' | 'revoked'; ready?: boolean };
async function fakeHelper(ctx: BrowserContext, helper: FakeHelper) {
  await ctx.route('**/api/google-token', async (route) => {
    const req = route.request();
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'GET') return json({ ready: helper.ready ?? true });
    const body = req.postDataJSON() as { action: string; code?: string; sealed?: string };
    helper.calls.push(body.action);
    if (body.action === 'exchange') return body.code === 'test-code' ? json({ accessToken: 'test-token', expiresIn: 3599, scope: SCOPE, sealed: 'v1.sealed' }) : json({ error: 'exchange_failed' }, 400);
    if (body.action === 'refresh') {
      if (body.sealed !== 'v1.sealed' || helper.refresh === 'revoked') return json({ error: 'revoked' }, 401);
      return json({ accessToken: 'test-token', expiresIn: 3599, scope: SCOPE });
    }
    if (body.action === 'revoke') return json({ ok: true });
    return json({ error: 'bad_request' }, 400);
  });
}

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Upload-Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS' };

async function fakeGoogle(ctx: BrowserContext, drive: FakeDrive) {
  await ctx.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({ contentType: 'text/javascript', body: GIS }));
  await ctx.route(/https:\/\/www\.googleapis\.com\//, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.headers()['authorization'] !== 'Bearer test-token') return json({ error: 'unauthorized' }, 401);
    if (url.pathname === '/oauth2/v3/userinfo') return json({ email: EMAIL, sub: '1' });
    const meta = () => ({ id: drive.file!.id, modifiedTime: drive.file!.modifiedTime, size: String(drive.file!.content.length) });
    if (url.pathname === '/drive/v3/files' && req.method() === 'GET') return json({ files: drive.file ? [meta()] : [] });
    if (url.pathname.startsWith('/upload/drive/v3/files')) {
      const boundary = /boundary=(\S+)/.exec(req.headers()['content-type'] ?? '')![1]!;
      const parts = (req.postData() ?? '').split(`--${boundary}`);
      const content = parts[2]!.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
      drive.file = { id: drive.file?.id ?? 'backup-1', content, modifiedTime: new Date().toISOString() };
      drive.uploads++;
      return json(meta());
    }
    if (url.pathname === '/drive/v3/files/backup-1' && url.searchParams.get('alt') === 'media')
      return drive.file ? route.fulfill({ headers: cors, contentType: 'application/json', body: drive.file.content }) : json({}, 404);
    if (url.pathname === '/drive/v3/files/backup-1' && req.method() === 'DELETE') {
      drive.file = null;
      return route.fulfill({ status: 204, headers: cors });
    }
    return json({ error: 'not faked' }, 500);
  });
}

const backedUpEntries = (drive: FakeDrive) => (drive.file ? (JSON.parse(drive.file.content).tables.food_entries as { name: string }[]).map((e) => e.name) : []);

async function quickAdd(page: Page, name: string, kcal: string) {
  await page.getByRole('tab', { name: 'Food' }).click();
  await page.getByRole('button', { name: 'Add food to Snacks' }).click();
  await page.getByRole('button', { name: 'Quick add' }).click();
  await page.getByLabel('Name (optional)').fill(name);
  await page.getByLabel('Calories (kcal)').fill(kcal);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(name)).toBeVisible();
}

test('Google Drive backup: sign in, back up, auto backup, restore on another device, delete, sign out', async () => {
  const drive: FakeDrive = { file: null, uploads: 0 };

  // Device 1
  const one = await launch(newProfileDir());
  await one.clock.install();
  await one.clock.resume();
  await fakeGoogle(one, drive);
  const a = await openApp(one);
  await quickAdd(a, 'Banana', '105');
  await a.getByRole('tab', { name: 'Settings' }).click();
  await a.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(a.getByText(`Signed in as ${EMAIL}`)).toBeVisible();
  await expect(a.getByText('Not backed up yet.')).toBeVisible();
  await a.getByRole('button', { name: 'Back up now' }).click();
  await expect(a.getByText('Backed up to Google Drive.')).toBeVisible();
  await expect(a.getByText(/Last backup just now\./)).toBeVisible();
  expect(backedUpEntries(drive)).toEqual(['Banana']);

  // A change backs up by itself (about 20 s later) while the sign-in is fresh
  await quickAdd(a, 'Protein shake', '160');
  await a.clock.fastForward(21_000);
  await expect.poll(() => backedUpEntries(drive)).toEqual(['Banana', 'Protein shake']);
  const uploads = drive.uploads;
  await a.clock.fastForward(21_000);
  expect(drive.uploads).toBe(uploads); // nothing changed: no upload

  // Device 2: signing in finds the backup and restores it
  const two = await launch(newProfileDir());
  await fakeGoogle(two, drive);
  const b = await openApp(two);
  await b.getByRole('tab', { name: 'Settings' }).click();
  await b.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(b.getByText('Backup found')).toBeVisible();
  await b.getByRole('button', { name: 'Restore backup' }).click();
  await expect(b.getByText('Restored from Google Drive.')).toBeVisible();
  await b.getByRole('tab', { name: 'Food' }).click();
  await expect(b.getByLabel('265 kcal eaten', { exact: true })).toBeVisible();

  // Delete the backup, then sign out (the data stays on the device)
  await b.getByRole('tab', { name: 'Settings' }).click();
  await b.getByRole('button', { name: 'Delete backup' }).click();
  await b.getByRole('button', { name: 'Delete backup' }).last().click();
  await expect(b.getByText('Backup deleted from Google Drive.')).toBeVisible();
  expect(drive.file).toBeNull();
  await b.getByRole('button', { name: 'Sign out' }).click();
  await b.getByRole('button', { name: 'Sign out' }).last().click();
  await expect(b.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await b.getByRole('tab', { name: 'Food' }).click();
  await expect(b.getByLabel('265 kcal eaten', { exact: true })).toBeVisible();
  await one.close();
  await two.close();
});

test('automatic backups: with the token helper, access renews without a tap, and missed changes catch up on opening', async () => {
  const drive: FakeDrive = { file: null, uploads: 0 };
  const helper: FakeHelper = { calls: [], refresh: 'ok' };
  const ctx = await launch(newProfileDir());
  await ctx.clock.install();
  await ctx.clock.resume();
  await fakeGoogle(ctx, drive);
  await fakeHelper(ctx, helper);
  const page = await openApp(ctx);

  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.getByText(`Signed in as ${EMAIL}`)).toBeVisible();
  await expect(page.getByText(/^Automatic backups are on/)).toBeVisible();
  expect(helper.calls).toEqual(['exchange']);
  // The device keeps only the sealed token, outside the database.
  expect(await page.evaluate(() => localStorage.getItem('plus-ultra-google'))).toBe(JSON.stringify({ sealed: 'v1.sealed' }));

  // Two hours later, long after Google's one-hour access ran out: a change still backs up by itself.
  await page.clock.fastForward('02:00:00');
  await quickAdd(page, 'Rice cakes', '70');
  await page.clock.fastForward(21_000);
  await expect.poll(() => backedUpEntries(drive)).toEqual(['Rice cakes']);
  expect(helper.calls).toEqual(['exchange', 'refresh']);
  // The backup file never holds the sealed token.
  expect(drive.file!.content).not.toContain('v1.sealed');

  // Closed before the backup ran: it catches up a few seconds after the app opens again.
  await quickAdd(page, 'Apple', '80');
  await page.close({ runBeforeUnload: true });
  const again = await ctx.newPage();
  await again.goto('http://localhost:4173/workouts');
  await expect(again.getByText('Up next')).toBeVisible();
  await again.clock.fastForward(4_000);
  await expect.poll(() => backedUpEntries(drive)).toEqual(['Rice cakes', 'Apple']);

  // Google ends the access (signed out there, or the 7-day limit of apps in testing): backups pause and say so,
  // and one tap turns them back on.
  helper.refresh = 'revoked';
  await again.clock.fastForward('02:00:00');
  await quickAdd(again, 'Toast', '90');
  await again.clock.fastForward(21_000);
  await again.getByRole('tab', { name: 'Settings' }).click();
  await expect(again.getByText(/^Automatic backups are paused: Google needs you to sign in again/)).toBeVisible();
  helper.refresh = 'ok';
  await again.getByRole('button', { name: 'Turn on automatic backups' }).click();
  await expect(again.getByText('Automatic backups are on.')).toBeVisible();
  expect(backedUpEntries(drive)).toEqual(['Rice cakes', 'Apple', 'Toast']);

  // Signing out revokes it at Google and forgets it on this device.
  await again.getByRole('button', { name: 'Sign out' }).click();
  await again.getByRole('button', { name: 'Sign out' }).last().click();
  await expect(again.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  expect(helper.calls.at(-1)).toBe('revoke');
  expect(await again.evaluate(() => localStorage.getItem('plus-ultra-google'))).toBeNull();
  await ctx.close();
});

test('automatic backups: turning them on for an account signed in before, after the secret is set while the app is open', async () => {
  const drive: FakeDrive = { file: null, uploads: 0 };
  const helper: FakeHelper = { calls: [], refresh: 'ok', ready: false };
  const ctx = await launch(newProfileDir());
  await fakeGoogle(ctx, drive);
  await fakeHelper(ctx, helper);
  const page = await openApp(ctx);

  // Signed in the old way (the helper isn't set up yet): an hour's access, no automatic renewal.
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.getByText(`Signed in as ${EMAIL}`)).toBeVisible();
  await expect(page.getByText(/^Backs up automatically for an hour.*Automatic backups aren’t available on this site yet \(no_secret in unknown\)\.$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn on automatic backups' })).toHaveCount(0);
  expect(helper.calls).toEqual([]);

  // The secret is set in Vercel while the app stays open: coming back to Settings offers to turn them on.
  helper.ready = true;
  await page.getByRole('tab', { name: 'Train' }).click();
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Turn on automatic backups' }).click();
  await expect(page.getByText('Automatic backups are on.')).toBeVisible();
  await expect(page.getByText(/^Automatic backups are on: whenever the app is open/)).toBeVisible();
  expect(helper.calls).toEqual(['exchange']);
  expect(drive.uploads).toBe(1);
  await ctx.close();
});
