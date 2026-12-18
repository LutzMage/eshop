import { ok } from 'neverthrow';
import type { ProductRepository } from '../../src/products/application/product-repository.js';
import type { Product } from '../../src/products/domain/product.js';
import { PRODUCT_SEED } from '../../src/products/infrastructure/seed/products.js';

/** What every ProductRepository must do, whatever stores it. */
export function productRepositoryContract(
  name: string,
  make: (seed: readonly Product[]) => Promise<ProductRepository>,
) {
  describe(`${name} (ProductRepository contract)`, () => {
    const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';

    it('returns every product in seed order', async () => {
      expect(await (await make(PRODUCT_SEED)).findAll()).toEqual(ok(PRODUCT_SEED));
    });

    it('finds a product by id, and undefined for an unknown id', async () => {
      const repository = await make(PRODUCT_SEED);
      expect(await repository.findById(PRODUCT_SEED[1].id)).toEqual(ok(PRODUCT_SEED[1]));
      expect(await repository.findById(unknownId)).toEqual(ok(undefined));
    });
  });
}
