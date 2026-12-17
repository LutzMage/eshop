import { err, ok } from 'neverthrow';
import { ProductError } from '../domain/product-error.js';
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

describe('InMemoryProductRepository stock', () => {
  const lowStock = PRODUCT_SEED.find((p) => p.stock === 2)!;
  const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';
  const stockOf = async (repository: InMemoryProductRepository) =>
    (await repository.findById(lowStock.id))._unsafeUnwrap()?.stock;

  it('reserves units while enough are left, down to exactly zero', async () => {
    const repository = new InMemoryProductRepository(PRODUCT_SEED);

    expect(await repository.reserve(lowStock.id, 1)).toEqual(ok({ ...lowStock, stock: 1 }));
    expect(await repository.reserve(lowStock.id, 1)).toEqual(ok({ ...lowStock, stock: 0 }));
    expect(await stockOf(repository)).toBe(0);
  });

  it('refuses to reserve more than is left, changing nothing', async () => {
    const repository = new InMemoryProductRepository(PRODUCT_SEED);

    expect(await repository.reserve(lowStock.id, 3)).toEqual(
      err(ProductError.insufficientStock(lowStock.id, 2)),
    );
    expect(await stockOf(repository)).toBe(2);
  });

  it('releases reserved units back', async () => {
    const repository = new InMemoryProductRepository(PRODUCT_SEED);
    await repository.reserve(lowStock.id, 2);

    expect(await repository.release(lowStock.id, 2)).toEqual(ok(lowStock));
  });

  it('fails with not_found for an unknown product', async () => {
    const repository = new InMemoryProductRepository(PRODUCT_SEED);

    expect(await repository.reserve(unknownId, 1)).toEqual(err(ProductError.notFound(unknownId)));
    expect(await repository.release(unknownId, 1)).toEqual(err(ProductError.notFound(unknownId)));
  });

  it('never changes the seed it started from', async () => {
    const repository = new InMemoryProductRepository(PRODUCT_SEED);
    await repository.reserve(lowStock.id, 2);

    expect(lowStock.stock).toBe(2);
    expect(await stockOf(new InMemoryProductRepository(PRODUCT_SEED))).toBe(2);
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
