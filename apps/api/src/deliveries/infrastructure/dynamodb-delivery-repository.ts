import { type DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { ResultAsync } from 'neverthrow';
import type { DeliveryRepository } from '../application/delivery-repository.js';
import type { Delivery } from '../domain/delivery.js';
import { DeliveryError } from '../domain/delivery-error.js';

export class DynamoDbDeliveryRepository implements DeliveryRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  findById(id: string): ResultAsync<Delivery | undefined, DeliveryError> {
    return ResultAsync.fromPromise(
      this.client.send(
        new GetCommand({ TableName: this.table, Key: { id }, ConsistentRead: true }),
      ),
      DeliveryError.unavailable,
    ).map(({ Item }) => Item as Delivery | undefined);
  }
}
