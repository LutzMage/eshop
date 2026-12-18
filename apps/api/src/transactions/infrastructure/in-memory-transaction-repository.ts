import { errAsync, okAsync, type ResultAsync } from 'neverthrow';
import type { InMemoryDeliveryRepository } from '../../deliveries/infrastructure/in-memory-delivery-repository.js';
import type { InMemoryProductRepository } from '../../products/infrastructure/in-memory-product-repository.js';
import type {
  OrderError,
  PlacedTransaction,
  SettleEffect,
  TransactionRepository,
} from '../application/transaction-repository.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import type { TransactionError } from '../domain/transaction-error.js';

// shortcut: transactions vanish on restart; in AWS the DynamoDB adapters keep them.
// Every write checks and changes the products, deliveries and transactions in one synchronous
// step, so Node can't run another request in between: the same guarantees DynamoDB's
// transactions give.
export class InMemoryTransactionRepository implements TransactionRepository {
  private readonly byId = new Map<string, Transaction>();
  private readonly idByKey = new Map<string, string>();

  constructor(
    private readonly products: InMemoryProductRepository,
    private readonly deliveries: InMemoryDeliveryRepository,
  ) {}

  placeOrder(transaction: Transaction): ResultAsync<PlacedTransaction, OrderError> {
    const existingId = this.idByKey.get(transaction.idempotencyKey);
    if (existingId !== undefined) {
      return okAsync({ transaction: this.byId.get(existingId)!, placed: false });
    }
    const taken = this.products.adjustStock(transaction.productId, -transaction.quantity);
    if (taken.isErr()) return errAsync(taken.error);
    this.byId.set(transaction.id, transaction);
    this.idByKey.set(transaction.idempotencyKey, transaction.id);
    return okAsync({ transaction, placed: true });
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

  settle(
    id: string,
    status: Exclude<TransactionStatus, 'PENDING'>,
    effect: SettleEffect,
  ): ResultAsync<Transaction | undefined, OrderError> {
    if (this.byId.get(id)?.status !== 'PENDING') return okAsync(undefined);
    if ('release' in effect) {
      const { productId, quantity } = effect.release;
      const released = this.products.adjustStock(productId, quantity);
      if (released.isErr()) return errAsync(released.error);
      return okAsync(this.update(id, { status, deliveryId: null }));
    }
    this.deliveries.add(effect.delivery);
    return okAsync(this.update(id, { status, deliveryId: effect.delivery.id }));
  }

  private update(id: string, changes: Partial<Transaction>): Transaction | undefined {
    const stored = this.byId.get(id);
    if (!stored) return undefined;
    const updated = { ...stored, ...changes, updatedAt: new Date().toISOString() };
    this.byId.set(id, updated);
    return updated;
  }
}
