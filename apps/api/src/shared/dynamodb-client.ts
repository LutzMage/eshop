import { DynamoDBClient, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { DynamoDbConfig } from '../config.js';

const clients = new WeakMap<Pick<DynamoDbConfig, 'endpoint'>, DynamoDBDocumentClient>();

/** One client per config, shared by every repository. */
export function documentClient(config: Pick<DynamoDbConfig, 'endpoint'>): DynamoDBDocumentClient {
  let client = clients.get(config);
  if (!client) {
    client = DynamoDBDocumentClient.from(
      new DynamoDBClient(
        config.endpoint
          ? // DynamoDB Local accepts any credentials, but the SDK insists on some.
            {
              endpoint: config.endpoint,
              region: 'us-east-1',
              credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
            }
          : {},
      ),
      { marshallOptions: { removeUndefinedValues: true } },
    );
    clients.set(config, client);
  }
  return client;
}

/** Why each item of a cancelled TransactWriteItems failed, in order; undefined for other errors. */
export const cancellationReasons = (cause: unknown) =>
  cause instanceof TransactionCanceledException ? (cause.CancellationReasons ?? []) : undefined;

/**
 * DynamoDB cancels a transaction that collides with another one on the same item, even when both
 * could succeed in turn. Trying again lets the conditions, not the timing, decide.
 */
export async function retryOnConflict<T>(send: () => Promise<T>, attempts = 5): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await send();
    } catch (cause) {
      const conflict = cancellationReasons(cause)?.some(
        ({ Code }) => Code === 'TransactionConflict',
      );
      if (!conflict || attempt >= attempts) throw cause;
      await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40 * attempt));
    }
  }
}

/** Items carry their table's `pk`; the domain objects don't. */
export function withoutPk<T>(item: Record<string, unknown>): T {
  const copy = { ...item };
  delete copy.pk;
  return copy as T;
}
