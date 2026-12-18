import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { okAsync, type ResultAsync } from 'neverthrow';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import {
  type OrderError,
  type SettleEffect,
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from './transaction-repository.js';

/** Applies the provider's status once: approval ships the order, anything else frees the stock. */
@Injectable()
export class SettleTransaction {
  constructor(
    @Inject(TRANSACTION_REPOSITORY) private readonly transactions: TransactionRepository,
  ) {}

  // settle on PENDING only, with its effect in the same write → the winner alone ships or frees.
  execute(
    transaction: Transaction,
    status: TransactionStatus,
  ): ResultAsync<Transaction, OrderError> {
    if (status === 'PENDING') return okAsync(transaction);
    const effect: SettleEffect =
      status === 'APPROVED'
        ? {
            delivery: {
              id: randomUUID(),
              transactionId: transaction.id,
              productId: transaction.productId,
              quantity: transaction.quantity,
              customerId: transaction.customerId,
              ...transaction.shippingAddress,
              status: 'PREPARING',
              createdAt: new Date().toISOString(),
            },
          }
        : { release: { productId: transaction.productId, quantity: transaction.quantity } };
    return this.transactions
      .settle(transaction.id, status, effect)
      .andThen((settled): ResultAsync<Transaction, OrderError> =>
        settled
          ? okAsync(settled)
          : // Another call settled it first and did the effect: show what it stored.
            this.transactions.findById(transaction.id).map((stored) => stored ?? transaction),
      );
  }
}
