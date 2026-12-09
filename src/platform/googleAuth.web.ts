// Google sign-in on the web (Google Identity Services; the script must come from Google).
// - With the site's token helper set up (/api/google-token, a Vercel function holding the client secret):
//   the code model. Signing in gives a code; the helper swaps it for an access token and a refresh token it
//   seals, and this device keeps only the sealed blob (kv: localStorage, never in backups). New access
//   tokens then come without a tap, so backups are automatic whenever the app is open.
// - Without it (local dev, or before GOOGLE_CLIENT_SECRET is set in Vercel): the token model. An access token
//   of about an hour; after that a new one needs a tap (a popup that closes itself once you've agreed).
import { GOOGLE_CLIENT_ID, GOOGLE_SCOPES, DRIVE_SCOPE } from '../config/google';
import { GoogleAuthError } from './googleAuthError';
import { kv } from './kv';
import type { GoogleAuthApi, GoogleToken } from './types';

type TokenResponse = { access_token?: string; expires_in?: number | string; scope?: string; error?: string };
type CodeResponse = { code?: string; scope?: string; error?: string };
type ErrorCallback = (e: { type?: string; message?: string }) => void;
type Gis = {
  accounts: {
    oauth2: {
      initTokenClient(config: { client_id: string; scope: string; hint?: string; callback: (r: TokenResponse) => void; error_callback?: ErrorCallback }): {
        requestAccessToken(o?: { prompt?: string }): void;
      };
      initCodeClient(config: {
        client_id: string;
        scope: string;
        ux_mode: 'popup';
        select_account?: boolean;
        login_hint?: string;
        callback: (r: CodeResponse) => void;
        error_callback?: ErrorCallback;
      }): { requestCode(): void };
      revoke(token: string, done?: () => void): void;
    };
  };
};

const SCRIPT = 'https://accounts.google.com/gsi/client';
const HELPER = '/api/google-token';
const KEY = 'plus-ultra-google';

let loading: Promise<Gis> | null = null;
let token: GoogleToken | null = null;
let helper: Promise<boolean> | null = null;
/** The helper's last answer (null: not asked yet), so a sign-in tap needn't wait for the network. */
let helperKnown: boolean | null = null;
/** Why, in a word, for the backup card: ready, no_secret (with the Vercel environment that answered), not_json, http_<status>, unreachable. */
let helperStatus: string | null = null;
let refreshing: Promise<GoogleToken | null> | null = null;

const gis = () => (window as unknown as { google?: Gis }).google;

function load(): Promise<Gis> {
  const ready = gis();
  if (ready?.accounts?.oauth2) return Promise.resolve(ready);
  loading ??= new Promise<Gis>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (gis()?.accounts?.oauth2 ? resolve(gis()!) : reject(new GoogleAuthError('unavailable')));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new GoogleAuthError('offline'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Whether this site's token helper is deployed and has its client secret. A yes is kept for the page's life;
 * a no (or no connection) is asked again next time, so setting the secret while the app is open shows up as
 * soon as Settings is opened again.
 */
function helperReady(): Promise<boolean> {
  helper ??= fetch(HELPER, { cache: 'no-store' })
    .then(async (r) => {
      if (!r.ok) {
        helperStatus = `http_${r.status}`;
        return false;
      }
      const j = (await r.json().catch(() => null)) as { ready?: unknown; env?: unknown } | null;
      helperStatus = !j ? 'not_json' : j.ready === true ? 'ready' : `no_secret in ${typeof j.env === 'string' ? j.env.slice(0, 20) : 'unknown'}`;
      return j?.ready === true;
    })
    .catch(() => {
      helperStatus = 'unreachable';
      return false;
    })
    .then((ready) => {
      helperKnown = ready;
      if (!ready) helper = null;
      return ready;
    });
  return helper;
}

const sealed = (): string | null => {
  try {
    return (JSON.parse(kv.get(KEY) ?? '{}') as { sealed?: string }).sealed ?? null;
  } catch {
    return null;
  }
};
const keepSealed = (value: string | null) => kv.set(KEY, value ? JSON.stringify({ sealed: value }) : null);

const remember = (accessToken: string, expiresIn: number | string | undefined) =>
  (token = { accessToken, expiresAt: Date.now() + (Number(expiresIn ?? 3600) - 120) * 1000 });

async function callHelper(body: object): Promise<{ status: number; json: Record<string, unknown> }> {
  const r = await fetch(HELPER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { status: r.status, json: ((await r.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
}

const popupError = (e: { type?: string }) =>
  e.type === 'popup_closed' ? new GoogleAuthError('cancelled') : e.type === 'popup_failed_to_open' ? new GoogleAuthError('popup') : new GoogleAuthError('failed', e.type ?? 'popup_error');

/** The code model: sign in, then the helper swaps the code for tokens and seals the refresh token. */
function codeFlow(g: Gis, hint: string | undefined, chooseAccount: boolean | undefined): Promise<GoogleToken> {
  return new Promise<GoogleToken>((resolve, reject) => {
    const client = g.accounts.oauth2.initCodeClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: GOOGLE_SCOPES.join(' '),
      ux_mode: 'popup',
      select_account: !!chooseAccount,
      login_hint: hint,
      callback: (r) => {
        if (r.error || !r.code) return reject(r.error === 'access_denied' ? new GoogleAuthError('cancelled') : new GoogleAuthError('failed', r.error ?? 'no_code'));
        if (r.scope && !r.scope.split(' ').includes(DRIVE_SCOPE)) return reject(new GoogleAuthError('scope'));
        callHelper({ action: 'exchange', code: r.code }).then(
          ({ status, json }) => {
            if (status === 409) return reject(new GoogleAuthError('again'));
            if (status === 400 && json.error === 'scope') return reject(new GoogleAuthError('scope'));
            if (status !== 200 || typeof json.accessToken !== 'string' || typeof json.sealed !== 'string')
              return reject(new GoogleAuthError('failed', typeof json.detail === 'string' ? json.detail : typeof json.error === 'string' ? json.error : `http_${status}`));
            keepSealed(json.sealed);
            resolve(remember(json.accessToken, json.expiresIn as number));
          },
          () => reject(new GoogleAuthError('offline')),
        );
      },
      error_callback: (e) => reject(popupError(e)),
    });
    client.requestCode();
  });
}

/** The token model: an access token for about an hour, no refresh token. */
function tokenFlow(g: Gis, hint: string | undefined, chooseAccount: boolean | undefined): Promise<GoogleToken> {
  return new Promise<GoogleToken>((resolve, reject) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: GOOGLE_SCOPES.join(' '),
      hint,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new GoogleAuthError(r.error === 'access_denied' ? 'cancelled' : 'failed'));
        if (!(r.scope ?? '').split(' ').includes(DRIVE_SCOPE)) return reject(new GoogleAuthError('scope'));
        resolve(remember(r.access_token, r.expires_in));
      },
      error_callback: (e) => reject(popupError(e)),
    });
    client.requestAccessToken({ prompt: chooseAccount ? 'select_account' : '' });
  });
}

export const googleAuth: GoogleAuthApi = {
  available: true,

  /** Loads Google's script (and checks the helper) ahead of time, so a sign-in tap opens Google's window at once. */
  preload: () => Promise.all([load(), helperReady()]).then(() => undefined, () => undefined),

  autoAvailable: helperReady,

  autoStatus: () => helperStatus,

  autoRenews: () => !!sealed(),

  validToken: () => (token && token.expiresAt > Date.now() ? token : null),

  /** A new access token without a tap, from the sealed refresh token. Null when there isn't one (or Google said no). */
  silentToken() {
    const valid = googleAuth.validToken();
    if (valid) return Promise.resolve(valid);
    const s = sealed();
    if (!s) return Promise.resolve(null);
    refreshing ??= callHelper({ action: 'refresh', sealed: s })
      .then(({ status, json }) => {
        // Signed out at Google, access removed, or (apps in testing) the 7-day limit: sign in again.
        if (status === 401) keepSealed(null);
        if (status !== 200 || typeof json.accessToken !== 'string') return null;
        return remember(json.accessToken, json.expiresIn as number);
      })
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  },

  /** Must be called from a tap (it opens Google's window). `hint` pre-selects the account. */
  async requestToken({ hint, chooseAccount }) {
    // Known from preload (the backup card asks when it shows): Google's window opens straight from the tap.
    const [g, auto] = await Promise.all([load(), helperKnown ?? helperReady()]);
    return auto ? codeFlow(g, hint, chooseAccount) : tokenFlow(g, hint, chooseAccount);
  },

  forgetToken() {
    token = null;
  },

  async signOut() {
    const t = token?.accessToken;
    const s = sealed();
    token = null;
    keepSealed(null);
    if (s) await callHelper({ action: 'revoke', sealed: s }).catch(() => undefined);
    const g = gis();
    if (t && g?.accounts?.oauth2) await new Promise<void>((done) => g.accounts.oauth2.revoke(t, done));
  },
};
