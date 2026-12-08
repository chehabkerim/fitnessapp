// Open Food Facts client (same on web and native; only the headers differ, see http.*.ts).
// On the web the service worker answers these requests network-first with a cached copy when offline.
import { barcodeVariants, legacySearchUrl, parseProductResponse, parseSearchResponse, productUrl, searchUrl, type ProductLookup } from '../lib/off';
import type { FoodInput } from '../lib/nutrition';
import { appHeaders } from './http';

/** offline: the device has no connection; unreachable: online, but Open Food Facts couldn't be reached. */
export type FoodApiErrorKind = 'offline' | 'unreachable' | 'timeout' | 'busy' | 'server';

const MESSAGES: Record<FoodApiErrorKind, string> = {
  offline: 'No connection. Your saved foods still work offline.',
  unreachable: 'Couldn’t reach Open Food Facts. Try again, or add the food yourself.',
  timeout: 'Open Food Facts is slow to answer right now. Try again in a moment.',
  busy: 'Open Food Facts is limiting requests. Wait a minute and try again.',
  server: 'Open Food Facts had a problem. Try again in a moment.',
};

export class FoodApiError extends Error {
  constructor(public kind: FoodApiErrorKind) {
    super(MESSAGES[kind]);
  }
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

async function getJson(url: string, timeoutMs: number): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json', ...appHeaders }, signal: controller.signal });
    if (res.status === 429) throw new FoodApiError('busy');
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // not JSON (an error page)
    }
    return { status: res.status, body };
  } catch (e) {
    if (e instanceof FoodApiError) throw e;
    if (controller.signal.aborted) throw new FoodApiError('timeout');
    // fetch rejects on network failure: no connection, DNS, or a blocked (CORS) response.
    throw new FoodApiError(isOffline() ? 'offline' : 'unreachable');
  } finally {
    clearTimeout(timer);
  }
}

export const foodApi = {
  /** Looks a barcode up, trying its EAN-13 / UPC-A / UPC-E forms too. */
  async lookup(barcode: string): Promise<ProductLookup> {
    let last: ProductLookup = { status: 'not_found' };
    for (const code of barcodeVariants(barcode)) {
      const { status, body } = await getJson(productUrl(code), 12_000);
      if (status >= 500) throw new FoodApiError('server');
      last = parseProductResponse(body, code);
      if (last.status !== 'not_found') return last;
    }
    return last;
  },

  /**
   * Full-text search by name or brand: the search service first, then the legacy search if that fails for
   * any reason (network, blocked, error, unexpected answer). The legacy search can be slow, so it waits longer.
   */
  async search(query: string): Promise<FoodInput[]> {
    const q = query.trim();
    if (!q) return [];
    if (isOffline()) throw new FoodApiError('offline');
    try {
      const { status, body } = await getJson(searchUrl(q), 8_000);
      const parsed = status < 400 ? parseSearchResponse(body) : null;
      if (parsed) return parsed;
    } catch {
      // fall through to the legacy search
    }
    const { status, body } = await getJson(legacySearchUrl(q), 20_000);
    const parsed = status < 400 ? parseSearchResponse(body) : null;
    if (!parsed) throw new FoodApiError('server');
    return parsed;
  },
};
