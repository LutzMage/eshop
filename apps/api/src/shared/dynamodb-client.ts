import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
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
