import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { documentClient } from './dynamodb-client.js';

describe('documentClient', () => {
  it('builds one client per config and reuses it', () => {
    const config = { endpoint: 'http://localhost:8000' };
    expect(documentClient(config)).toBe(documentClient(config));
  });

  it('leaves the endpoint and credentials to the SDK in AWS', async () => {
    const inAws = documentClient({});
    expect(inAws).toBeInstanceOf(DynamoDBDocumentClient);
    expect(await inAws.config.endpoint?.()).toBeUndefined();
  });
});
