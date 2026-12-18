import { randomUUID } from 'node:crypto';
import { CreateTableCommand, DeleteTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { DynamoDbConfig } from '../src/config.js';
import type { Product } from '../src/products/domain/product.js';
import { toProductItem } from '../src/products/infrastructure/dynamodb-product-repository.js';
import { documentClient } from '../src/shared/dynamodb-client.js';

/** Each table's partition key. The CDK stack's tests check its tables use the same names. */
export const TABLE_KEYS = {
  products: 'id',
  customers: 'pk',
  transactions: 'pk',
  deliveries: 'id',
} as const satisfies Record<keyof DynamoDbConfig['tables'], string>;

const endpoint = process.env.DYNAMODB_ENDPOINT;
if (!endpoint) {
  throw new Error(
    'Set DYNAMODB_ENDPOINT (npm run dynamodb:local starts one on http://localhost:8000).',
  );
}

const local = { endpoint };
export const client = documentClient(local);
const admin = new DynamoDBClient({
  endpoint,
  region: 'us-east-1',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const created: string[] = [];

/** A fresh, empty table per call, so tests never see each other's items. */
export async function createTable(kind: keyof typeof TABLE_KEYS): Promise<string> {
  const name = `test-${kind}-${randomUUID()}`;
  const key = TABLE_KEYS[kind];
  await admin.send(
    new CreateTableCommand({
      TableName: name,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [{ AttributeName: key, AttributeType: 'S' }],
      KeySchema: [{ AttributeName: key, KeyType: 'HASH' }],
    }),
  );
  created.push(name);
  return name;
}

/** Writes products the way the deploy's seed does. */
export async function seedProducts(table: string, products: readonly Product[]): Promise<void> {
  await client.send(
    new BatchWriteCommand({
      RequestItems: {
        [table]: products.map((product, position) => ({
          PutRequest: { Item: toProductItem(product, position) },
        })),
      },
    }),
  );
}

/** Writes items as they are, for tables whose items need no extra attributes. */
export async function putItems(table: string, items: readonly object[]): Promise<void> {
  if (items.length === 0) return;
  await client.send(
    new BatchWriteCommand({
      RequestItems: { [table]: items.map((item) => ({ PutRequest: { Item: { ...item } } })) },
    }),
  );
}

export async function deleteTables(): Promise<void> {
  await Promise.all(
    created.splice(0).map((name) => admin.send(new DeleteTableCommand({ TableName: name }))),
  );
}
