import {
  defaultAmount,
  foodFromOff,
  formatAmount,
  formatGrams,
  formatKcal,
  macroSplit,
  expandUpcE,
  normaliseBarcode,
  nutrientsFor,
  parseServingSize,
  sumNutrients,
  unitsFor,
  type FoodNutrition,
} from './nutrition';

const oats: FoodNutrition = { basis: 'per100', measure: 'g', servingSize: 40, kcal: 375, protein: 13, carbs: 60, fat: 7.5 };
const bar: FoodNutrition = { basis: 'serving', measure: 'g', servingSize: null, kcal: 220, protein: 20, carbs: 18, fat: 8 };
const milk: FoodNutrition = { basis: 'per100', measure: 'ml', servingSize: null, kcal: 46, protein: 3.4, carbs: 4.8, fat: 1.6 };

describe('scaling', () => {
  it('scales per-100 foods by grams and by servings', () => {
    expect(nutrientsFor(oats, 80, 'g')).toEqual({ kcal: 300, protein: 10.4, carbs: 48, fat: 6 });
    expect(nutrientsFor(oats, 1.5, 'serving')).toMatchObject({ kcal: 225, carbs: 36 });
  });

  it('scales per-serving foods by servings, and by grams only when the serving weight is known', () => {
    expect(nutrientsFor(bar, 2, 'serving')).toEqual({ kcal: 440, protein: 40, carbs: 36, fat: 16 });
    expect(nutrientsFor(bar, 30, 'g')).toBeNull();
    expect(nutrientsFor({ ...bar, servingSize: 60 }, 30, 'g')).toMatchObject({ kcal: 110, protein: 10 });
  });

  it('uses millilitres for liquids and refuses other units', () => {
    expect(nutrientsFor(milk, 250, 'ml')).toMatchObject({ kcal: 115 });
    expect(nutrientsFor(milk, 250, 'g')).toBeNull();
    expect(nutrientsFor(milk, 1, 'serving')).toBeNull();
    expect(nutrientsFor(milk, -1, 'ml')).toBeNull();
  });

  it('offers the units a food can be logged in, and a sensible default', () => {
    expect(unitsFor(oats)).toEqual(['g', 'serving']);
    expect(unitsFor(bar)).toEqual(['serving']);
    expect(unitsFor(milk)).toEqual(['ml']);
    expect(defaultAmount(oats)).toEqual({ amount: 1, unit: 'serving' });
    expect(defaultAmount(milk)).toEqual({ amount: 100, unit: 'ml' });
  });

  it('keeps unknown macros unknown', () => {
    expect(nutrientsFor({ ...oats, fat: null }, 100, 'g')!.fat).toBeNull();
  });
});

describe('totals', () => {
  it('sums entries; a macro is unknown only when every entry lacks it', () => {
    expect(sumNutrients([])).toEqual({ kcal: 0, protein: null, carbs: null, fat: null });
    expect(sumNutrients([{ kcal: 100, protein: 5, carbs: null, fat: 1 }, { kcal: 50, protein: null, carbs: null, fat: 2 }])).toEqual({ kcal: 150, protein: 5, carbs: null, fat: 3 });
  });

  it('splits energy by macro (4/4/9 kcal per g)', () => {
    const s = macroSplit({ kcal: 0, protein: 25, carbs: 25, fat: 0 })!;
    expect([s.protein, s.carbs, s.fat]).toEqual([0.5, 0.5, 0]);
    expect(macroSplit({ kcal: 100, protein: null, carbs: null, fat: null })).toBeNull();
  });
});

describe('formatting', () => {
  it('formats kcal, grams and amounts', () => {
    expect(formatKcal(249.5)).toBe('250');
    expect(formatKcal(1834.2)).toBe('1,834');
    expect([formatGrams(4.46), formatGrams(4.04), formatGrams(23.4), formatGrams(null)]).toEqual(['4.5', '4', '23', '–']);
    expect(formatAmount(150, 'g')).toBe('150 g');
    expect(formatAmount(1, 'serving')).toBe('1 serving');
    expect(formatAmount(1.5, 'serving', '30 g')).toBe('1.5 servings');
    expect(formatAmount(1, 'serving', 'bar')).toBe('bar');
    expect(formatAmount(2, 'serving', 'slice')).toBe('2 × slice');
  });
});

describe('serving sizes and barcodes', () => {
  it('parses serving sizes', () => {
    expect(parseServingSize('30 g')).toEqual({ size: 30, measure: 'g' });
    expect(parseServingSize('1 bar (40 g)')).toEqual({ size: 40, measure: 'g' });
    expect(parseServingSize('250ml')).toEqual({ size: 250, measure: 'ml' });
    expect(parseServingSize('33 cl')).toEqual({ size: 330, measure: 'ml' });
    expect(parseServingSize('2,5 g')).toEqual({ size: 2.5, measure: 'g' });
    expect(parseServingSize('1 slice')).toBeNull();
    expect(parseServingSize(null)).toBeNull();
  });

  it('normalises barcodes', () => {
    expect(normaliseBarcode('5000159484695')).toBe('5000159484695');
    expect(normaliseBarcode('012345678905')).toBe('0012345678905'); // UPC-A as EAN-13
    expect(normaliseBarcode(' 4006381-333931 ')).toBe('4006381333931');
    expect(normaliseBarcode('12ab')).toBeNull();
  });

  it('expands UPC-E to UPC-A', () => {
    expect(expandUpcE('01234565')).toBe('012345000065'); // last digit 5–9
    expect(expandUpcE('04252614')).toBe('042100005264'); // last digit 0–2
    expect(expandUpcE('01234531')).toBe('012300000451'); // last digit 3
    expect(expandUpcE('01234541')).toBe('012340000051'); // last digit 4
    expect(expandUpcE('51234565')).toBeNull(); // not number system 0/1
    expect(expandUpcE('1234567')).toBeNull();
  });
});

describe('Open Food Facts products', () => {
  // Shapes follow the Open Food Facts product format (product_name, brands, serving_*, nutriments.*_100g / *_serving).
  it('reads per-100 g values, the serving and the first brand', () => {
    const f = foodFromOff({
      code: '3017624010701',
      product_name: 'Chocolate hazelnut spread',
      brands: 'Brand A, Brand B',
      serving_size: '15 g',
      serving_quantity: 15,
      nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, 'energy-kcal_serving': 80.9 },
    })!;
    expect(f).toEqual({
      barcode: '3017624010701',
      name: 'Chocolate hazelnut spread',
      brand: 'Brand A',
      basis: 'per100',
      measure: 'g',
      servingSize: 15,
      servingLabel: '15 g',
      kcal: 539,
      protein: 6.3,
      carbs: 57.5,
      fat: 30.9,
    });
  });

  it('converts kJ when kcal is missing, and handles string numbers and liquids', () => {
    const f = foodFromOff({ product_name: 'Cola', serving_size: '330 ml', serving_quantity: '330', nutriments: { energy_100g: '180', carbohydrates_100g: '10.6' } }, '5449000000996')!;
    expect(f.kcal).toBeCloseTo(43.02);
    expect(f).toMatchObject({ barcode: '5449000000996', measure: 'ml', servingSize: 330, carbs: 10.6, protein: null });
  });

  it('falls back to per-serving values', () => {
    const f = foodFromOff({ product_name: 'Protein bar', serving_size: '1 bar (60 g)', nutriments: { 'energy-kcal_serving': 220, proteins_serving: 20 } })!;
    expect(f).toMatchObject({ basis: 'serving', servingSize: 60, kcal: 220, protein: 20 });
  });

  it('finds a name in the product language, English, any language, or falls back to the brand or barcode', () => {
    const n = { 'energy-kcal_100g': 100 };
    expect(foodFromOff({ product_name: '', lc: 'fr', product_name_fr: 'Yaourt nature', product_name_en: 'Plain yoghurt', nutriments: n })!.name).toBe('Yaourt nature');
    expect(foodFromOff({ product_name: '', product_name_en: 'Plain yoghurt', nutriments: n })!.name).toBe('Plain yoghurt');
    expect(foodFromOff({ product_name_de: 'Naturjoghurt', nutriments: n })!.name).toBe('Naturjoghurt');
    expect(foodFromOff({ brands: 'Dairy Co', nutriments: n })!.name).toBe('Dairy Co product');
    expect(foodFromOff({ nutriments: n }, '5000000000017')!.name).toBe('Product 5000000000017');
  });

  it('skips products without energy or anything to call them', () => {
    expect(foodFromOff({ product_name: '', nutriments: { 'energy-kcal_100g': 100 } })).toBeNull();
    expect(foodFromOff({ product_name: 'Mystery', nutriments: {} })).toBeNull();
    expect(foodFromOff(null)).toBeNull();
  });
});
