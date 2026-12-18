import type { DynamoDbConfig } from '../config.js';

/** Each table's partition key: the adapters read and write by these, and the CDK stack creates them. */
export const TABLE_KEYS = {
  products: 'id',
  customers: 'pk',
  transactions: 'pk',
  deliveries: 'id',
} as const satisfies Record<keyof DynamoDbConfig['tables'], string>;
