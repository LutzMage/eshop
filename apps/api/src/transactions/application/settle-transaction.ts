import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { okAsync, type ResultAsync } from 'neverthrow';
import {
  DELIVERY_REPOSITORY,
  type DeliveryRepository,
} from '../../deliveries/application/delivery-repository.js';
import {
  PRODUCT_REPOSITORY,
  type ProductRepository,
} from '../../products/application/product-repository.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import {
  type OrderError,
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from './transaction-repository.js';

/** Applies the provider's status once: approval ships the order, anything else frees the stock. */
@Injectable()
export class SettleTransaction {
  constructor(
    @Inject(TRANSACTION_REPOSITORY) private readonly transactions: TransactionRepository,
    @Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository,
    @Inject(DELIVERY_REPOSITORY) private readonly deliveries: DeliveryRepository,
  ) {}

  // settle on PENDING only → the winner alone creates the delivery or releases the stock.
  execute(
    transaction: Transaction,
    status: TransactionStatus,
  ): ResultAsync<Transaction, OrderError> {
    if (status === 'PENDING') return okAsync(transaction);
    const deliveryId = status === 'APPROVED' ? randomUUID() : null;
    return this.transactions
      .settle(transaction.id, status, deliveryId)
      .andThen((settled): ResultAsync<Transaction, OrderError> => {
        // Another call settled it first and ran the side effects: show what it stored.
        if (!settled) {
          return this.transactions.findById(transaction.id).map((stored) => stored ?? transaction);
        }
        // shortcut: if this side effect fails, the transaction stays settled without it and
        // nothing retries; spec 004 can write both in one DynamoDB transaction.
        const effect: ResultAsync<unknown, OrderError> = deliveryId
          ? this.deliveries.save({
              id: deliveryId,
              transactionId: settled.id,
              productId: settled.productId,
              quantity: settled.quantity,
              customerId: settled.customerId,
              ...settled.shippingAddress,
              status: 'PREPARING',
              createdAt: settled.updatedAt,
            })
          : this.products.release(settled.productId, settled.quantity);
        return effect.map(() => settled);
      });
  }
}
