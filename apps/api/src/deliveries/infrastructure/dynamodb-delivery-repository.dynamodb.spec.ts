import { err } from 'neverthrow';
import { deliveryRepositoryContract } from '../../../test/contracts/delivery-repository.contract.js';
import { client, createTable, deleteTables, putItems } from '../../../test/dynamodb.js';
import { DELIVERY } from '../../../test/fixtures.js';
import { DeliveryError } from '../domain/delivery-error.js';
import { DynamoDbDeliveryRepository } from './dynamodb-delivery-repository.js';

afterAll(deleteTables);

deliveryRepositoryContract('DynamoDbDeliveryRepository', async (deliveries) => {
  const table = await createTable('deliveries');
  await putItems(table, deliveries);
  return new DynamoDbDeliveryRepository(client, table);
});

it('reports DynamoDB failures as deliveries_unavailable', async () => {
  const missing = new DynamoDbDeliveryRepository(client, 'no-such-table');
  expect(await missing.findById(DELIVERY.id)).toEqual(
    err(DeliveryError.unavailable(expect.anything())),
  );
});
