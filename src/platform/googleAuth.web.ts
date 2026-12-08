// Google sign-in on the web: Google Identity Services' token model. It gives a short-lived (about an hour)
// access token for the Drive app folder; there's no refresh token in the browser, so a new token needs a tap
// (a popup that closes itself once you've agreed before). The script must come from Google.
import { GOOGLE_CLIENT_ID, GOOGLE_SCOPES, DRIVE_SCOPE } from '../config/google';
import type { GoogleAuthApi, GoogleToken } from './types';
import { GoogleAuthError } from './googleAuthError';

type TokenResponse = { access_token?: string; expires_in?: number | string; scope?: string; error?: string };
type Gis = {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        hint?: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type?: string; message?: string }) => void;
      }): { requestAccessToken(o?: { prompt?: string }): void };
      revoke(token: string, done?: () => void): void;
    };
  };
};

const SCRIPT = 'https://accounts.google.com/gsi/client';
let loading: Promise<Gis> | null = null;
let token: GoogleToken | null = null;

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

export const googleAuth: GoogleAuthApi = {
  available: true,

  /** Loads Google's script ahead of time, so the sign-in tap can open its popup straight away. */
  preload: () => load().then(() => undefined, () => undefined),

  validToken: () => (token && token.expiresAt > Date.now() ? token : null),

  /** Must be called from a tap (it opens Google's popup). `hint` pre-selects the account. */
  async requestToken({ hint, chooseAccount }) {
    const g = await load();
    return new Promise<GoogleToken>((resolve, reject) => {
      const client = g.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: GOOGLE_SCOPES.join(' '),
        hint,
        callback: (r) => {
          if (r.error || !r.access_token) return reject(new GoogleAuthError(r.error === 'access_denied' ? 'cancelled' : 'failed'));
          const scopes = (r.scope ?? '').split(' ');
          if (!scopes.includes(DRIVE_SCOPE)) return reject(new GoogleAuthError('scope'));
          token = { accessToken: r.access_token, expiresAt: Date.now() + (Number(r.expires_in ?? 3600) - 120) * 1000 };
          resolve(token);
        },
        error_callback: (e) => reject(new GoogleAuthError(e.type === 'popup_closed' ? 'cancelled' : e.type === 'popup_failed_to_open' ? 'popup' : 'failed')),
      });
      client.requestAccessToken({ prompt: chooseAccount ? 'select_account' : '' });
    });
  },

  forgetToken() {
    token = null;
  },

  async signOut() {
    const t = token?.accessToken;
    token = null;
    const g = gis();
    if (t && g?.accounts?.oauth2) await new Promise<void>((done) => g.accounts.oauth2.revoke(t, done));
  },
};
