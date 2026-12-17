import { err } from 'neverthrow';
import { productRepositoryContract } from '../../../test/contracts/product-repository.contract.js';
import { client, createTable, deleteTables, seedProducts } from '../../../test/dynamodb.js';
import { ProductError } from '../domain/product-error.js';
import { DynamoDbProductRepository } from './dynamodb-product-repository.js';
import { PRODUCT_SEED } from './seed/products.js';

afterAll(deleteTables);

productRepositoryContract('DynamoDbProductRepository', async (seed) => {
  const table = await createTable('products');
  await seedProducts(table, seed);
  return new DynamoDbProductRepository(client, table);
});

it('reports DynamoDB failures as repository_failure', async () => {
  const missing = new DynamoDbProductRepository(client, 'no-such-table');
  const failure = err(ProductError.repositoryFailure(expect.anything()));
  expect(await missing.findAll()).toEqual(failure);
  expect(await missing.findById(PRODUCT_SEED[0].id)).toEqual(failure);
  expect(await missing.reserve(PRODUCT_SEED[0].id, 1)).toEqual(failure);
});
