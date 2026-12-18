import type { ResultAsync } from 'neverthrow';
import type { CustomerError } from '../../customers/domain/customer-error.js';
import type { Delivery } from '../../deliveries/domain/delivery.js';
import type { DeliveryError } from '../../deliveries/domain/delivery-error.js';
import type { ProductError } from '../../products/domain/product-error.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import type { TransactionError } from '../domain/transaction-error.js';

/** Every error an order can end on: its own, and those of the modules it uses. */
export type OrderError = TransactionError | ProductError | CustomerError | DeliveryError;

export interface PlacedTransaction {
  readonly transaction: Transaction;
  /** False when the idempotency key was already used: `transaction` is that earlier one. */
  readonly placed: boolean;
}

/** What settling does besides changing the status: ship the order, or free its units. */
export type SettleEffect =
  | { readonly delivery: Delivery }
  | { readonly release: { readonly productId: string; readonly quantity: number } };

/** Port: where transactions are kept. Placing and settling are each one atomic write. */
export interface TransactionRepository {
  /**
   * Claims the idempotency key, takes the units from stock and saves the PENDING transaction,
   * all or nothing. Fails with insufficient_stock (or not_found) when the units aren't there.
   */
  placeOrder(transaction: Transaction): ResultAsync<PlacedTransaction, OrderError>;
  findById(id: string): ResultAsync<Transaction | undefined, TransactionError>;
  findByIdempotencyKey(key: string): ResultAsync<Transaction | undefined, TransactionError>;
  /** Records the provider's id for the charge and changes nothing else, so a settle in between stays. */
  setProviderTransactionId(
    id: string,
    providerTransactionId: string,
  ): ResultAsync<Transaction | undefined, TransactionError>;
  /**
   * Moves a PENDING transaction to its final status and applies the effect, all or nothing.
   * Undefined when it was already settled or doesn't exist: another call won and did the effect.
   */
  settle(
    id: string,
    status: Exclude<TransactionStatus, 'PENDING'>,
    effect: SettleEffect,
  ): ResultAsync<Transaction | undefined, OrderError>;
}

export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');
