/**
 * @jest-environment node
 */
import { DRIVE_SCOPE, handleTokenRequest, REVOKE_URL, seal, TOKEN_URL, unseal } from './googleToken';

const env = { clientId: 'client-id', clientSecret: 'secret-1' };
const host = 'plus-ultra.example';
const post = (body: unknown, origin: string | undefined = `https://${host}`) => ({ method: 'POST', origin, host, body });

/** A fake Google: records calls, answers from a queue. */
function fakeGoogle(...answers: { ok?: boolean; status?: number; json: unknown }[]) {
  const calls: { url: string; fields: Record<string, string> }[] = [];
  const f = async (url: string, init: { body: string }) => {
    calls.push({ url, fields: Object.fromEntries(new URLSearchParams(init.body)) });
    const a = answers.shift() ?? { json: {} };
    return { ok: a.ok ?? true, status: a.status ?? 200, json: async () => a.json };
  };
  return { f, calls };
}

describe('sealing', () => {
  it('round-trips, and fails closed on tampering or another secret', () => {
    const s = seal('secret-1', 'refresh-abc');
    expect(s.startsWith('v1.')).toBe(true);
    expect(s).not.toContain('refresh-abc');
    expect(unseal('secret-1', s)).toBe('refresh-abc');
    expect(unseal('secret-2', s)).toBeNull();
    const flipped = s.slice(0, -2) + (s.endsWith('A') ? 'B' : 'A') + s.slice(-1);
    expect(unseal('secret-1', flipped)).toBeNull();
    expect(unseal('secret-1', 'v2.abc')).toBeNull();
    expect(unseal('secret-1', 'garbage')).toBeNull();
    // A fresh IV each time.
    expect(seal('secret-1', 'refresh-abc')).not.toBe(s);
  });
});

describe('token helper', () => {
  it('says whether it is set up', async () => {
    const { f } = fakeGoogle();
    expect(await handleTokenRequest({ method: 'GET', host, body: null }, env, f)).toEqual({ status: 200, body: { ready: true, env: 'unknown', build: 'unknown' } });
    expect(await handleTokenRequest({ method: 'GET', host, body: null }, { clientId: 'x', clientSecret: ' ', deployment: { env: 'preview', build: 'abc1234' } }, f)).toEqual({
      status: 200,
      body: { ready: false, env: 'preview', build: 'abc1234' },
    });
    expect((await handleTokenRequest(post({ action: 'refresh', sealed: 'x' }), { clientId: 'x' }, f)).status).toBe(503);
  });

  it('exchanges a code for an access token and a sealed refresh token', async () => {
    const { f, calls } = fakeGoogle({ json: { access_token: 'at-1', expires_in: 3599, refresh_token: 'rt-1', scope: `openid ${DRIVE_SCOPE}` } });
    const r = await handleTokenRequest(post({ action: 'exchange', code: 'code-1' }), env, f);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ accessToken: 'at-1', expiresIn: 3599 });
    expect(unseal('secret-1', r.body.sealed as string)).toBe('rt-1');
    expect(JSON.stringify(r.body)).not.toContain('rt-1');
    expect(calls).toEqual([
      { url: TOKEN_URL, fields: { client_id: 'client-id', client_secret: 'secret-1', code: 'code-1', grant_type: 'authorization_code', redirect_uri: 'postmessage' } },
    ]);
  });

  it('drops a grant that came without a refresh token, so the next sign-in brings one', async () => {
    const { f, calls } = fakeGoogle({ json: { access_token: 'at-1', scope: DRIVE_SCOPE } }, { json: {} });
    const r = await handleTokenRequest(post({ action: 'exchange', code: 'code-1' }), env, f);
    expect(r).toEqual({ status: 409, body: { error: 'no_refresh_token' } });
    expect(calls[1]).toEqual({ url: REVOKE_URL, fields: { token: 'at-1' } });
  });

  it('refuses a grant without the Drive app folder, and failed exchanges', async () => {
    expect((await handleTokenRequest(post({ action: 'exchange', code: 'c' }), env, fakeGoogle({ json: { access_token: 'a', refresh_token: 'r', scope: 'openid' } }).f)).body).toEqual({ error: 'scope' });
    expect((await handleTokenRequest(post({ action: 'exchange', code: 'c' }), env, fakeGoogle({ ok: false, status: 400, json: { error: 'invalid_grant' } }).f)).body).toEqual({ error: 'exchange_failed', detail: 'invalid_grant' });
    // Only Google's short error code is passed on, never other text.
    expect((await handleTokenRequest(post({ action: 'exchange', code: 'c' }), env, fakeGoogle({ ok: false, status: 401, json: { error: 'Bad: <script>' } }).f)).body).toEqual({ error: 'exchange_failed', detail: 'http_401' });
    expect((await handleTokenRequest(post({ action: 'exchange' }), env, fakeGoogle().f)).status).toBe(400);
  });

  it('refreshes with the sealed token; a revoked or unreadable one is reported as revoked', async () => {
    const sealed = seal('secret-1', 'rt-1');
    const { f, calls } = fakeGoogle({ json: { access_token: 'at-2', expires_in: 3599, scope: DRIVE_SCOPE } });
    expect(await handleTokenRequest(post({ action: 'refresh', sealed }), env, f)).toEqual({ status: 200, body: { accessToken: 'at-2', expiresIn: 3599, scope: DRIVE_SCOPE } });
    expect(calls[0]!.fields).toEqual({ client_id: 'client-id', client_secret: 'secret-1', refresh_token: 'rt-1', grant_type: 'refresh_token' });

    expect(await handleTokenRequest(post({ action: 'refresh', sealed }), env, fakeGoogle({ ok: false, status: 400, json: { error: 'invalid_grant' } }).f)).toEqual({ status: 401, body: { error: 'revoked' } });
    expect((await handleTokenRequest(post({ action: 'refresh', sealed }), { ...env, clientSecret: 'rotated' }, fakeGoogle().f)).status).toBe(401);
    expect((await handleTokenRequest(post({ action: 'refresh', sealed }), env, fakeGoogle({ ok: false, status: 500, json: {} }).f)).status).toBe(502);
  });

  it('revokes the refresh token on sign out', async () => {
    const { f, calls } = fakeGoogle({ json: {} });
    expect(await handleTokenRequest(post({ action: 'revoke', sealed: seal('secret-1', 'rt-1') }), env, f)).toEqual({ status: 200, body: { ok: true } });
    expect(calls).toEqual([{ url: REVOKE_URL, fields: { token: 'rt-1' } }]);
  });

  it("only answers the app's own pages, and only GET and POST", async () => {
    const { f, calls } = fakeGoogle();
    expect((await handleTokenRequest(post({ action: 'refresh', sealed: 'x' }, 'https://evil.example'), env, f)).status).toBe(403);
    expect((await handleTokenRequest(post({ action: 'refresh', sealed: 'x' }, 'not a url'), env, f)).status).toBe(403);
    expect((await handleTokenRequest({ method: 'DELETE', host, body: null }, env, f)).status).toBe(405);
    expect((await handleTokenRequest(post({ action: 'nope' }), env, f)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('reports Google being unreachable', async () => {
    const f = async () => {
      throw new Error('offline');
    };
    expect(await handleTokenRequest(post({ action: 'refresh', sealed: seal('secret-1', 'rt') }), env, f)).toEqual({ status: 502, body: { error: 'google' } });
  });
});
