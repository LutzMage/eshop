import { err, ok } from 'neverthrow';
import type { ProductRepository } from '../../src/products/application/product-repository.js';
import type { Product } from '../../src/products/domain/product.js';
import { ProductError } from '../../src/products/domain/product-error.js';
import { PRODUCT_SEED } from '../../src/products/infrastructure/seed/products.js';

/** What every ProductRepository must do, whatever stores it. */
export function productRepositoryContract(
  name: string,
  make: (seed: readonly Product[]) => Promise<ProductRepository>,
) {
  describe(`${name} (ProductRepository contract)`, () => {
    const lowStock = PRODUCT_SEED.find((p) => p.stock === 2)!;
    const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';
    const stockOf = async (repository: ProductRepository) =>
      (await repository.findById(lowStock.id))._unsafeUnwrap()?.stock;

    it('returns every product in seed order', async () => {
      expect(await (await make(PRODUCT_SEED)).findAll()).toEqual(ok(PRODUCT_SEED));
    });

    it('finds a product by id, and undefined for an unknown id', async () => {
      const repository = await make(PRODUCT_SEED);
      expect(await repository.findById(PRODUCT_SEED[1].id)).toEqual(ok(PRODUCT_SEED[1]));
      expect(await repository.findById(unknownId)).toEqual(ok(undefined));
    });

    it('reserves units while enough are left, down to exactly zero', async () => {
      const repository = await make(PRODUCT_SEED);
      expect(await repository.reserve(lowStock.id, 1)).toEqual(ok({ ...lowStock, stock: 1 }));
      expect(await repository.reserve(lowStock.id, 1)).toEqual(ok({ ...lowStock, stock: 0 }));
      expect(await stockOf(repository)).toBe(0);
    });

    it('refuses to reserve more than is left, changing nothing', async () => {
      const repository = await make(PRODUCT_SEED);
      expect(await repository.reserve(lowStock.id, 3)).toEqual(
        err(ProductError.insufficientStock(lowStock.id, 2)),
      );
      expect(await stockOf(repository)).toBe(2);
    });

    it('lets only one of two simultaneous buyers take the last units', async () => {
      const repository = await make(PRODUCT_SEED);
      const results = await Promise.all([
        repository.reserve(lowStock.id, 2),
        repository.reserve(lowStock.id, 2),
      ]);
      expect(results.filter((result) => result.isOk())).toHaveLength(1);
      expect(await stockOf(repository)).toBe(0);
    });

    it('releases reserved units back', async () => {
      const repository = await make(PRODUCT_SEED);
      await repository.reserve(lowStock.id, 2);
      expect(await repository.release(lowStock.id, 2)).toEqual(ok(lowStock));
    });

    it('fails with not_found for an unknown product', async () => {
      const repository = await make(PRODUCT_SEED);
      expect(await repository.reserve(unknownId, 1)).toEqual(err(ProductError.notFound(unknownId)));
      expect(await repository.release(unknownId, 1)).toEqual(err(ProductError.notFound(unknownId)));
    });
  });
}
