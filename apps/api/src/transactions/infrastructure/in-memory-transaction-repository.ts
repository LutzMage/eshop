import { okAsync, type ResultAsync } from 'neverthrow';
import type { TransactionRepository } from '../application/transaction-repository.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import type { TransactionError } from '../domain/transaction-error.js';

// shortcut: transactions vanish on restart; spec 004 moves them to DynamoDB.
export class InMemoryTransactionRepository implements TransactionRepository {
  private readonly byId = new Map<string, Transaction>();
  private readonly idByKey = new Map<string, string>();

  save(transaction: Transaction): ResultAsync<void, TransactionError> {
    this.byId.set(transaction.id, transaction);
    this.idByKey.set(transaction.idempotencyKey, transaction.id);
    return okAsync(undefined);
  }

  findById(id: string): ResultAsync<Transaction | undefined, TransactionError> {
    return okAsync(this.byId.get(id));
  }

  findByIdempotencyKey(key: string): ResultAsync<Transaction | undefined, TransactionError> {
    const id = this.idByKey.get(key);
    return okAsync(id === undefined ? undefined : this.byId.get(id));
  }

  setProviderTransactionId(
    id: string,
    providerTransactionId: string,
  ): ResultAsync<Transaction | undefined, TransactionError> {
    return okAsync(this.update(id, { providerTransactionId }));
  }

  // Check and write in one synchronous step, so two reads can't both settle it.
  settle(
    id: string,
    status: Exclude<TransactionStatus, 'PENDING'>,
    deliveryId: string | null,
  ): ResultAsync<Transaction | undefined, TransactionError> {
    if (this.byId.get(id)?.status !== 'PENDING') return okAsync(undefined);
    return okAsync(this.update(id, { status, deliveryId }));
  }

  private update(id: string, changes: Partial<Transaction>): Transaction | undefined {
    const stored = this.byId.get(id);
    if (!stored) return undefined;
    const updated = { ...stored, ...changes, updatedAt: new Date().toISOString() };
    this.byId.set(id, updated);
    return updated;
  }
}
