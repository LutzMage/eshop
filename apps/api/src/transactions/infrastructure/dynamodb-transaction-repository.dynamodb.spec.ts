import { err } from 'neverthrow';
import { transactionRepositoryContract } from '../../../test/contracts/transaction-repository.contract.js';
import { client, createTable, deleteTables, seedProducts } from '../../../test/dynamodb.js';
import { DELIVERY, TRANSACTION } from '../../../test/fixtures.js';
import { DynamoDbDeliveryRepository } from '../../deliveries/infrastructure/dynamodb-delivery-repository.js';
import { DynamoDbProductRepository } from '../../products/infrastructure/dynamodb-product-repository.js';
import { TransactionError } from '../domain/transaction-error.js';
import { DynamoDbTransactionRepository } from './dynamodb-transaction-repository.js';

afterAll(deleteTables);

transactionRepositoryContract('DynamoDbTransactionRepository', async (seed) => {
  const tables = {
    products: await createTable('products'),
    customers: 'unused',
    transactions: await createTable('transactions'),
    deliveries: await createTable('deliveries'),
  };
  await seedProducts(tables.products, seed);
  return {
    transactions: new DynamoDbTransactionRepository(client, tables),
    products: new DynamoDbProductRepository(client, tables.products),
    deliveries: new DynamoDbDeliveryRepository(client, tables.deliveries),
  };
});

it('reports DynamoDB failures as transactions_unavailable', async () => {
  const missing = new DynamoDbTransactionRepository(client, {
    products: 'no-such-table',
    customers: 'no-such-table',
    transactions: 'no-such-table',
    deliveries: 'no-such-table',
  });
  const failure = err(TransactionError.unavailable(expect.anything()));
  expect(await missing.placeOrder(TRANSACTION)).toEqual(failure);
  expect(await missing.findById(TRANSACTION.id)).toEqual(failure);
  expect(await missing.findByIdempotencyKey(TRANSACTION.idempotencyKey)).toEqual(failure);
  expect(await missing.setProviderTransactionId(TRANSACTION.id, 'p1')).toEqual(failure);
  expect(await missing.settle(TRANSACTION.id, 'APPROVED', { delivery: DELIVERY })).toEqual(failure);
});
