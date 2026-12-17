import { err, errAsync, ok, okAsync } from 'neverthrow';
import type { Product } from '../domain/product.js';
import { ProductError } from '../domain/product-error.js';
import { GetProduct } from './get-product.js';
import { GetProductStock } from './get-product-stock.js';
import { ListProducts } from './list-products.js';
import type { ProductRepository } from './product-repository.js';

const product: Product = {
  id: '0b8f5c4e-2d1a-4f3b-9c6d-7e8f9a0b1c2d',
  slug: 'test-item',
  name: 'Test item',
  description: 'Only exists in tests.',
  priceInCents: 1_000_000,
  currency: 'COP',
  stock: 3,
};
const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';
const failure = ProductError.repositoryFailure(new Error('table unreachable'));

const working: ProductRepository = {
  findAll: () => okAsync([product]),
  findById: (id) => okAsync(id === product.id ? product : undefined),
  reserve: () => okAsync(product),
  release: () => okAsync(product),
};
const broken: ProductRepository = {
  findAll: () => errAsync(failure),
  findById: () => errAsync(failure),
  reserve: () => errAsync(failure),
  release: () => errAsync(failure),
};

describe('ListProducts', () => {
  it('returns every product', async () => {
    expect(await new ListProducts(working).execute()).toEqual(ok([product]));
  });

  it('passes a repository failure along', async () => {
    expect(await new ListProducts(broken).execute()).toEqual(err(failure));
  });
});

describe('GetProduct', () => {
  it('returns the product with that id', async () => {
    expect(await new GetProduct(working).execute(product.id)).toEqual(ok(product));
  });

  it('fails with not_found for an unknown id', async () => {
    expect(await new GetProduct(working).execute(unknownId)).toEqual(
      err(ProductError.notFound(unknownId)),
    );
  });

  it('passes a repository failure along', async () => {
    expect(await new GetProduct(broken).execute(product.id)).toEqual(err(failure));
  });
});

describe('GetProductStock', () => {
  const stockOf = (repository: ProductRepository) =>
    new GetProductStock(new GetProduct(repository));

  it("returns the product's available stock", async () => {
    expect(await stockOf(working).execute(product.id)).toEqual(
      ok({ productId: product.id, available: 3 }),
    );
  });

  it('fails with not_found for an unknown id', async () => {
    expect(await stockOf(working).execute(unknownId)).toEqual(
      err(ProductError.notFound(unknownId)),
    );
  });

  it('passes a repository failure along', async () => {
    expect(await stockOf(broken).execute(product.id)).toEqual(err(failure));
  });
});
