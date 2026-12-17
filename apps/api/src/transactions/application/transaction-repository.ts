import type { ResultAsync } from 'neverthrow';
import type { CustomerError } from '../../customers/domain/customer-error.js';
import type { DeliveryError } from '../../deliveries/domain/delivery-error.js';
import type { ProductError } from '../../products/domain/product-error.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import type { TransactionError } from '../domain/transaction-error.js';

/** Every error an order can end on: its own, and those of the modules it uses. */
export type OrderError = TransactionError | ProductError | CustomerError | DeliveryError;

/** Port: where transactions are kept. The in-memory adapter now, DynamoDB in spec 004. */
export interface TransactionRepository {
  save(transaction: Transaction): ResultAsync<void, TransactionError>;
  findById(id: string): ResultAsync<Transaction | undefined, TransactionError>;
  findByIdempotencyKey(key: string): ResultAsync<Transaction | undefined, TransactionError>;
  /** Records the provider's id for the charge and changes nothing else, so a settle in between stays. */
  setProviderTransactionId(
    id: string,
    providerTransactionId: string,
  ): ResultAsync<Transaction | undefined, TransactionError>;
  /**
   * Moves a PENDING transaction to its final status in one atomic step. Undefined when it was
   * already settled or doesn't exist: another call won, and only the winner runs side effects.
   */
  settle(
    id: string,
    status: Exclude<TransactionStatus, 'PENDING'>,
    deliveryId: string | null,
  ): ResultAsync<Transaction | undefined, TransactionError>;
}

export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');
