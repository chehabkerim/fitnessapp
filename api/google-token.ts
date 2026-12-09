// Vercel function: POST /api/google-token (exchange, refresh, revoke) and GET (is the helper set up?).
// The logic is in server/googleToken.ts. Needs GOOGLE_CLIENT_SECRET in Vercel's environment variables.
import type { IncomingMessage, ServerResponse } from 'node:http';

import { handleTokenRequest } from '../server/googleToken';
import { GOOGLE_CLIENT_ID } from '../src/config/google';

const header = (req: IncomingMessage, name: string) => {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
};

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16_384) throw new Error('too large');
  }
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  let body: unknown = {};
  if (req.method === 'POST') {
    try {
      body = await readBody(req);
    } catch {
      body = null;
    }
  }
  const result = await handleTokenRequest(
    { method: req.method ?? 'GET', origin: header(req, 'origin'), host: header(req, 'x-forwarded-host') ?? header(req, 'host'), body },
    {
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      deployment: { env: process.env.VERCEL_ENV, build: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) },
    },
    (url, init) => fetch(url, init),
  );
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(result.body));
}
