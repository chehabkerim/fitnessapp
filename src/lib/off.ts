// Open Food Facts requests and responses (pure). The client that fetches is src/platform/foodApi.ts.
// Endpoints follow Open Food Facts' public API: product by barcode (API v2) and full-text search (the
// search service, with the legacy search as a fallback). Responses are read defensively.
import { expandUpcE, foodFromOff, normaliseBarcode, type FoodInput } from './nutrition';

export const OFF_HOST = 'https://world.openfoodfacts.org';
export const OFF_SEARCH_HOST = 'https://search.openfoodfacts.org';
// Names in the main European languages too: many products only have a name in their own language.
const NAME_FIELDS = ['product_name', 'abbreviated_product_name', 'generic_name', 'lc', 'lang', ...['en', 'fr', 'de', 'es', 'it', 'nl', 'pt', 'pl', 'sv', 'da'].map((l) => `product_name_${l}`)];
export const OFF_FIELDS = ['code', ...NAME_FIELDS, 'brands', 'serving_size', 'serving_quantity', 'serving_quantity_unit', 'nutriments', 'nutrition_data_per'].join(',');
export const SEARCH_PAGE_SIZE = 25;

export const productUrl = (barcode: string) => `${OFF_HOST}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`;
export const searchUrl = (query: string) => `${OFF_SEARCH_HOST}/search?q=${encodeURIComponent(query)}&page_size=${SEARCH_PAGE_SIZE}&fields=${OFF_FIELDS}`;
export const legacySearchUrl = (query: string) =>
  `${OFF_HOST}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${SEARCH_PAGE_SIZE}&fields=${OFF_FIELDS}`;

/**
 * Barcode forms to try: as scanned, then the EAN-13 / UPC-A twin (a leading 0 added or removed), and for an
 * 8-digit UPC-E its UPC-A expansion (both forms).
 */
export function barcodeVariants(raw: string): string[] {
  const n = normaliseBarcode(raw);
  if (!n) return [];
  const out = [raw.replace(/\D/g, ''), n];
  if (n.length === 13 && n.startsWith('0')) out.push(n.slice(1));
  const upcA = n.length === 8 ? expandUpcE(n) : null;
  if (upcA) out.push(`0${upcA}`, upcA);
  return [...new Set(out)];
}

export type ProductLookup =
  | { status: 'found'; food: FoodInput }
  /** Known to Open Food Facts but without the nutrition needed to log it. */
  | { status: 'incomplete'; name: string | null }
  | { status: 'not_found' };

/** Reads a product response ({ status, product }). */
export function parseProductResponse(body: unknown, barcode: string): ProductLookup {
  const b = (typeof body === 'object' && body != null ? body : {}) as Record<string, unknown>;
  const product = b.product;
  if (b.status === 0 || b.status === 'failure' || typeof product !== 'object' || product == null) return { status: 'not_found' };
  const food = foodFromOff(product, barcode);
  if (food) return { status: 'found', food };
  const name = (product as Record<string, unknown>).product_name;
  return { status: 'incomplete', name: typeof name === 'string' && name.trim() ? name.trim() : null };
}

/** Reads a search response: the search service's `hits` or the legacy `products`. Skips unusable products and duplicates. */
export function parseSearchResponse(body: unknown): FoodInput[] | null {
  const b = (typeof body === 'object' && body != null ? body : {}) as Record<string, unknown>;
  const list = Array.isArray(b.hits) ? b.hits : Array.isArray(b.products) ? b.products : null;
  if (!list) return null;
  const seen = new Set<string>();
  const out: FoodInput[] = [];
  for (const item of list) {
    const food = foodFromOff(item);
    if (!food) continue;
    const key = food.barcode ?? `${food.name}|${food.brand}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(food);
  }
  return out;
}
