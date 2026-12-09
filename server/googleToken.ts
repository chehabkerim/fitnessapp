// The token helper behind /api/google-token (a Vercel function): the one server piece of Plus Ultra, so Drive
// backups can renew Google's one-hour access by themselves.
// - exchange: swaps the sign-in code (Google's code model, popup) for tokens, using the client secret, and
//   returns the access token plus the refresh token sealed (AES-256-GCM, key derived from the client secret).
//   The device keeps only that sealed blob; nothing is stored on the server.
// - refresh: unseals it and asks Google for a new access token.
// - revoke: unseals it and revokes it at Google (sign out).
// Scopes stay those of the app: its own Drive app folder, email, openid. Tokens are never logged.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

export interface HelperEnv {
  clientId: string;
  /** GOOGLE_CLIENT_SECRET, set in Vercel's environment variables. Without it the helper reports not ready. */
  clientSecret?: string;
  /** Which deployment answered (Vercel's VERCEL_ENV and commit), reported by GET to tell setups apart. */
  deployment?: { env?: string; build?: string };
}

export interface HelperRequest {
  method: string;
  /** The Origin header (browsers send it on POST) and the host the request came to. */
  origin?: string;
  host?: string;
  body: unknown;
}

export interface HelperResult {
  status: number;
  body: Record<string, unknown>;
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const VERSION = 'v1';
const AAD = Buffer.from('plus-ultra-refresh-token');

function sealKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'plus-ultra', 'refresh-token-seal-v1', 32));
}

/** Encrypts a refresh token for the device to keep. Only this helper (with the client secret) can open it. */
export function seal(secret: string, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKey(secret), iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, data, cipher.getAuthTag()]).toString('base64url')}`;
}

/** The refresh token, or null if the blob was tampered with, is malformed, or was sealed with another secret. */
export function unseal(secret: string, sealed: string): string | null {
  try {
    const [version, payload] = sealed.split('.');
    if (version !== VERSION || !payload) return null;
    const raw = Buffer.from(payload, 'base64url');
    if (raw.length < 12 + 16 + 1) return null;
    const decipher = createDecipheriv('aes-256-gcm', sealKey(secret), raw.subarray(0, 12));
    decipher.setAAD(AAD);
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    return Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

const form = (fields: Record<string, string>) => new URLSearchParams(fields).toString();
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };
const str = (v: unknown, max = 4096) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

type TokenJson = { access_token?: string; expires_in?: number; refresh_token?: string; scope?: string; error?: string };

async function google(f: Fetch, url: string, fields: Record<string, string>): Promise<{ ok: boolean; status: number; json: TokenJson }> {
  const res = await f(url, { method: 'POST', headers: FORM, body: form(fields) });
  const json = ((await res.json().catch(() => ({}))) ?? {}) as TokenJson;
  return { ok: res.ok, status: res.status, json };
}

/** Google's error code (e.g. invalid_client), safe to show: it never contains a token or the secret. */
const reason = (r: { status: number; json: TokenJson }) => (typeof r.json.error === 'string' && /^[a-z_]{1,40}$/.test(r.json.error) ? r.json.error : `http_${r.status}`);

export async function handleTokenRequest(req: HelperRequest, env: HelperEnv, f: Fetch): Promise<HelperResult> {
  const secret = env.clientSecret?.trim() || null;
  if (req.method === 'GET') return { status: 200, body: { ready: !!secret, env: env.deployment?.env ?? 'unknown', build: env.deployment?.build ?? 'unknown' } };
  if (req.method !== 'POST') return { status: 405, body: { error: 'method' } };
  // Only the app's own pages may call it from a browser.
  if (req.origin) {
    let originHost: string | null = null;
    try {
      originHost = new URL(req.origin).host;
    } catch {
      originHost = null;
    }
    if (!originHost || originHost !== req.host) return { status: 403, body: { error: 'origin' } };
  }
  if (!secret) return { status: 503, body: { error: 'not_configured' } };

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const auth = { client_id: env.clientId, client_secret: secret };
  try {
    switch (body.action) {
      case 'exchange': {
        const code = str(body.code);
        if (!code) return { status: 400, body: { error: 'bad_request' } };
        const r = await google(f, TOKEN_URL, { ...auth, code, grant_type: 'authorization_code', redirect_uri: 'postmessage' });
        if (!r.ok || !r.json.access_token) return { status: 400, body: { error: 'exchange_failed', detail: reason(r) } };
        const scopes = (r.json.scope ?? '').split(' ');
        if (!scopes.includes(DRIVE_SCOPE)) return { status: 400, body: { error: 'scope' } };
        if (!r.json.refresh_token) {
          // Google only hands out a refresh token with a fresh consent. Dropping this grant makes the next
          // sign-in ask again, and that one comes with it.
          await google(f, REVOKE_URL, { token: r.json.access_token }).catch(() => undefined);
          return { status: 409, body: { error: 'no_refresh_token' } };
        }
        return {
          status: 200,
          body: { accessToken: r.json.access_token, expiresIn: Number(r.json.expires_in ?? 3600), scope: r.json.scope, sealed: seal(secret, r.json.refresh_token) },
        };
      }
      case 'refresh': {
        const sealed = str(body.sealed);
        const refresh = sealed && unseal(secret, sealed);
        if (!refresh) return { status: 401, body: { error: 'revoked' } };
        const r = await google(f, TOKEN_URL, { ...auth, refresh_token: refresh, grant_type: 'refresh_token' });
        if (r.json.error === 'invalid_grant') return { status: 401, body: { error: 'revoked' } };
        if (!r.ok || !r.json.access_token) return { status: 502, body: { error: 'google', detail: reason(r) } };
        return { status: 200, body: { accessToken: r.json.access_token, expiresIn: Number(r.json.expires_in ?? 3600), scope: r.json.scope } };
      }
      case 'revoke': {
        const sealed = str(body.sealed);
        const refresh = sealed && unseal(secret, sealed);
        if (refresh) await google(f, REVOKE_URL, { token: refresh }).catch(() => undefined);
        return { status: 200, body: { ok: true } };
      }
      default:
        return { status: 400, body: { error: 'bad_request' } };
    }
  } catch {
    return { status: 502, body: { error: 'google' } };
  }
}
