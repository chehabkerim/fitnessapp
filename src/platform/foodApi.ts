// Open Food Facts client (same on web and native; only the headers differ, see http.*.ts).
// On the web the service worker answers these requests network-first with a cached copy when offline.
import { barcodeVariants, legacySearchUrl, parseProductResponse, parseSearchResponse, productUrl, searchUrl, type ProductLookup } from '../lib/off';
import type { FoodInput } from '../lib/nutrition';
import { appHeaders } from './http';

export type FoodApiErrorKind = 'offline' | 'timeout' | 'server';

export class FoodApiError extends Error {
  constructor(public kind: FoodApiErrorKind) {
    super(kind === 'offline' ? 'No connection.' : kind === 'timeout' ? 'Open Food Facts took too long to answer.' : 'Open Food Facts had a problem.');
  }
}

const TIMEOUT_MS = 12_000;

async function getJson(url: string): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json', ...appHeaders }, signal: controller.signal });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // not JSON (an error page)
    }
    return { status: res.status, body };
  } catch {
    if (controller.signal.aborted) throw new FoodApiError('timeout');
    // fetch rejects on network failure (offline, DNS, blocked): all read as "no connection".
    throw new FoodApiError('offline');
  } finally {
    clearTimeout(timer);
  }
}

export const foodApi = {
  /** Looks a barcode up, trying its EAN-13/UPC-A twin too. */
  async lookup(barcode: string): Promise<ProductLookup> {
    let last: ProductLookup = { status: 'not_found' };
    for (const code of barcodeVariants(barcode)) {
      const { status, body } = await getJson(productUrl(code));
      if (status >= 500) throw new FoodApiError('server');
      last = parseProductResponse(body, code);
      if (last.status !== 'not_found') return last;
    }
    return last;
  },

  /** Full-text search by name or brand. Uses the search service, falling back to the legacy search. */
  async search(query: string): Promise<FoodInput[]> {
    const q = query.trim();
    if (!q) return [];
    try {
      const { status, body } = await getJson(searchUrl(q));
      const parsed = status < 400 ? parseSearchResponse(body) : null;
      if (parsed) return parsed;
    } catch (e) {
      if (e instanceof FoodApiError && e.kind === 'offline') throw e;
    }
    const { status, body } = await getJson(legacySearchUrl(q));
    const parsed = status < 400 ? parseSearchResponse(body) : null;
    if (!parsed) throw new FoodApiError('server');
    return parsed;
  },
};
