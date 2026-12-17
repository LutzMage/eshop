import { Inject, Injectable, Logger } from '@nestjs/common';
import { err, ok, okAsync, type ResultAsync } from 'neverthrow';
import {
  PAYMENTS_PROVIDER,
  type PaymentsProvider,
} from '../../checkout/application/payments-provider.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import { TransactionError } from '../domain/transaction-error.js';
import { SettleTransaction } from './settle-transaction.js';
import {
  type OrderError,
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from './transaction-repository.js';

/** How long a charge whose reply was lost may take to show up at the provider. Generous: settling
 * too early would tell a charged customer that no money was taken. */
export const UNKNOWN_REFERENCE_GRACE_MS = 10 * 60_000;

const logger = new Logger('GetTransaction');

@Injectable()
export class GetTransaction {
  constructor(
    @Inject(TRANSACTION_REPOSITORY) private readonly transactions: TransactionRepository,
    @Inject(PAYMENTS_PROVIDER) private readonly provider: PaymentsProvider,
    private readonly settle: SettleTransaction,
  ) {}

  // find → still PENDING? ask the provider and settle.
  execute(id: string): ResultAsync<Transaction, OrderError> {
    return this.transactions
      .findById(id)
      .andThen((transaction) =>
        transaction ? ok(transaction) : err(TransactionError.notFound(id)),
      )
      .andThen((transaction) =>
        transaction.status === 'PENDING'
          ? this.settleWithProvider(transaction)
          : okAsync(transaction),
      );
  }

  private settleWithProvider(transaction: Transaction): ResultAsync<Transaction, OrderError> {
    const lookup = transaction.providerTransactionId
      ? { id: transaction.providerTransactionId }
      : { reference: transaction.reference };
    return this.provider
      .findTransaction(lookup)
      .map((found): TransactionStatus => {
        if (found) return found.status;
        const age = Date.now() - Date.parse(transaction.createdAt);
        return age > UNKNOWN_REFERENCE_GRACE_MS ? 'ERROR' : 'PENDING';
      })
      .orElse((error) => {
        // A slow provider never breaks the status screen: show what's stored.
        logger.warn(`Couldn't read ${transaction.reference}: ${error.kind}`, error.cause);
        return ok<TransactionStatus, never>('PENDING');
      })
      .andThen((status) => this.settle.execute(transaction, status));
  }
}
