import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { launch, newProfileDir, openApp } from './helpers';

// Google sign-in and Drive are faked here (Google's script and the Drive REST API answered from memory),
// so the test checks the app's backup flow end to end without a Google account.
const EMAIL = 'tester@example.com';
type FakeDrive = { file: { id: string; content: string; modifiedTime: string } | null; uploads: number };

const GIS = `window.google = { accounts: { oauth2: {
  initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'test-token', expires_in: 3599,
    scope: 'https://www.googleapis.com/auth/drive.appdata openid https://www.googleapis.com/auth/userinfo.email' }), 10) }),
  revoke: (t, done) => done && done(),
} } };`;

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
