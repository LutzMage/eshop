import { productRepositoryContract } from '../../../test/contracts/product-repository.contract.js';
import { InMemoryProductRepository } from './in-memory-product-repository.js';
import { PRODUCT_SEED } from './seed/products.js';

productRepositoryContract(
  'InMemoryProductRepository',
  async (seed) => new InMemoryProductRepository(seed),
);

describe('InMemoryProductRepository', () => {
  it('never changes the seed it started from', async () => {
    const lowStock = PRODUCT_SEED.find((p) => p.stock === 2)!;
    await new InMemoryProductRepository(PRODUCT_SEED).reserve(lowStock.id, 2);

    expect(lowStock.stock).toBe(2);
    const fresh = await new InMemoryProductRepository(PRODUCT_SEED).findById(lowStock.id);
    expect(fresh._unsafeUnwrap()?.stock).toBe(2);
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

  it('covers the stock states the UI shows: normal (3+), low (1–2) and sold out (0)', () => {
    const stocks = PRODUCT_SEED.map((p) => p.stock);
    expect(stocks.every((s) => Number.isInteger(s) && s >= 0)).toBe(true);
    expect(stocks.some((s) => s >= 3)).toBe(true);
    expect(stocks.some((s) => s === 1 || s === 2)).toBe(true);
    expect(stocks).toContain(0);
  });
});
