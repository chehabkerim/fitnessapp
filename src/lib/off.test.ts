import { barcodeVariants, legacySearchUrl, parseProductResponse, parseSearchResponse, productUrl, searchUrl } from './off';

// Response shapes follow Open Food Facts' public API (product: { status, product }; search: hits / products).
describe('Open Food Facts requests', () => {
  it('builds product and search URLs with limited fields', () => {
    expect(productUrl('3017624010701')).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/3017624010701\.json\?fields=code,product_name,/);
    expect(productUrl('1')).toContain('product_name_fr');
    expect(searchUrl('greek yoghurt')).toContain('search.openfoodfacts.org/search?q=greek%20yoghurt&page_size=25&fields=');
    expect(legacySearchUrl('oats & honey')).toContain('/cgi/search.pl?search_terms=oats%20%26%20honey&search_simple=1&action=process&json=1');
  });

  it('tries the EAN-13 / UPC-A twins of a barcode', () => {
    expect(barcodeVariants('012345678905')).toEqual(['012345678905', '0012345678905']);
    expect(barcodeVariants('0012345678905')).toEqual(['0012345678905', '012345678905']);
    expect(barcodeVariants('5000159484695')).toEqual(['5000159484695']);
    expect(barcodeVariants('abc')).toEqual([]);
    // 8 digits: EAN-8 as is, then the UPC-E expansion
    expect(barcodeVariants('01234565')).toEqual(['01234565', '0012345000065', '012345000065']);
  });
});

describe('Open Food Facts responses', () => {
  const product = { code: '5000159484695', product_name: 'Oat bar', brands: 'Brand', nutriments: { 'energy-kcal_100g': 420, proteins_100g: 8 } };

  it('reads a found product', () => {
    expect(parseProductResponse({ status: 1, product }, '5000159484695')).toMatchObject({ status: 'found', food: { name: 'Oat bar', kcal: 420, barcode: '5000159484695' } });
  });

  it('tells not found from found-but-missing-nutrition', () => {
    expect(parseProductResponse({ status: 0, status_verbose: 'product not found' }, '1')).toEqual({ status: 'not_found' });
    expect(parseProductResponse(null, '1')).toEqual({ status: 'not_found' });
    expect(parseProductResponse({ status: 1, product: { product_name: 'Tea', nutriments: {} } }, '1')).toEqual({ status: 'incomplete', name: 'Tea' });
  });

  it('reads search hits or legacy products, skipping unusable ones and duplicates', () => {
    const noEnergy = { code: '2', product_name: 'Water', nutriments: {} };
    expect(parseSearchResponse({ hits: [product, noEnergy, product] })!.map((f) => f.name)).toEqual(['Oat bar']);
    expect(parseSearchResponse({ count: 1, products: [product] })!.length).toBe(1);
    expect(parseSearchResponse({ error: 'bad request' })).toBeNull();
  });
});
