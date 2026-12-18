import { err } from 'neverthrow';
import { customerRepositoryContract } from '../../../test/contracts/customer-repository.contract.js';
import { client, createTable, deleteTables } from '../../../test/dynamodb.js';
import { CustomerError } from '../domain/customer-error.js';
import { DynamoDbCustomerRepository } from './dynamodb-customer-repository.js';

afterAll(deleteTables);

customerRepositoryContract(
  'DynamoDbCustomerRepository',
  async () => new DynamoDbCustomerRepository(client, await createTable('customers')),
);

it('reports DynamoDB failures as customers_unavailable', async () => {
  const missing = new DynamoDbCustomerRepository(client, 'no-such-table');
  const failure = err(CustomerError.unavailable(expect.anything()));
  expect(await missing.findById('c1')).toEqual(failure);
  expect(
    await missing.upsert({
      id: 'c1',
      fullName: 'Ana',
      email: 'ana@example.com',
      phone: '3001234567',
    }),
  ).toEqual(failure);
});
