import { ok } from 'neverthrow';
import { InMemoryProductRepository } from './in-memory-product-repository.js';
import { PRODUCT_SEED } from './seed/products.js';

describe('InMemoryProductRepository', () => {
  const repository = new InMemoryProductRepository(PRODUCT_SEED);

  it('returns every product in seed order', async () => {
    expect(await repository.findAll()).toEqual(ok(PRODUCT_SEED));
  });

  it('finds a product by id', async () => {
    const [, second] = PRODUCT_SEED;
    expect(await repository.findById(second.id)).toEqual(ok(second));
  });

  it('returns undefined for an unknown id', async () => {
    expect(await repository.findById('5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d')).toEqual(
      ok(undefined),
    );
  });
});

describe('PRODUCT_SEED', () => {
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;

  it('has 6 products with unique UUID v4 ids and unique kebab-case slugs', () => {
    expect(PRODUCT_SEED).toHaveLength(6);
    expect(new Set(PRODUCT_SEED.map((p) => p.id)).size).toBe(6);
    expect(new Set(PRODUCT_SEED.map((p) => p.slug)).size).toBe(6);
    for (const p of PRODUCT_SEED) {
      expect(p.id).toMatch(uuidV4);
      expect(p.slug).toMatch(kebab);
    }
  });

  it('prices every product in whole COP cents', () => {
    for (const p of PRODUCT_SEED) {
      expect(p.currency).toBe('COP');
      expect(Number.isInteger(p.priceInCents) && p.priceInCents > 0).toBe(true);
    }
  });

  it('covers every stock state the UI shows: plenty, normal, low and sold out', () => {
    const stocks = PRODUCT_SEED.map((p) => p.stock);
    expect(stocks.every((s) => Number.isInteger(s) && s >= 0)).toBe(true);
    expect(stocks.some((s) => s >= 12)).toBe(true);
    expect(stocks.some((s) => s > 2 && s < 12)).toBe(true);
    expect(stocks).toContain(2);
    expect(stocks).toContain(0);
  });
});
