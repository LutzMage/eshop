import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { err, errAsync, ok, okAsync, type ResultAsync } from 'neverthrow';
import {
  PAYMENTS_PROVIDER,
  type PaymentsProvider,
} from '../../checkout/application/payments-provider.js';
import type { ProviderTransaction } from '../../checkout/domain/provider-transaction.js';
import { APP_CONFIG, type AppConfig } from '../../config.js';
import {
  CUSTOMER_REPOSITORY,
  type CustomerRepository,
} from '../../customers/application/customer-repository.js';
import type { Customer } from '../../customers/domain/customer.js';
import {
  PRODUCT_REPOSITORY,
  type ProductRepository,
} from '../../products/application/product-repository.js';
import type { Product } from '../../products/domain/product.js';
import { newReference, orderAmounts, type Transaction } from '../domain/transaction.js';
import { TransactionError } from '../domain/transaction-error.js';
import { SettleTransaction } from './settle-transaction.js';
import {
  type OrderError,
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from './transaction-repository.js';

export interface PlaceOrder {
  readonly idempotencyKey: string;
  readonly productId: string;
  readonly quantity: number;
  readonly customerId: string;
  readonly cardToken: string;
  readonly acceptanceToken: string;
  readonly personalDataToken: string;
  readonly shippingAddress: {
    readonly address: string;
    readonly addressNotes?: string;
    readonly city: string;
    readonly department: string;
  };
}

export interface PlacedOrder {
  readonly transaction: Transaction;
  /** False when the key had already placed this same order. */
  readonly created: boolean;
}

type ChargeOutcome =
  | { readonly kind: 'charged'; readonly charge: ProviderTransaction }
  | { readonly kind: 'refused' }
  | { readonly kind: 'unclear' };

const logger = new Logger('CreateTransaction');

@Injectable()
export class CreateTransaction {
  constructor(
    @Inject(TRANSACTION_REPOSITORY) private readonly transactions: TransactionRepository,
    @Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository,
    @Inject(CUSTOMER_REPOSITORY) private readonly customers: CustomerRepository,
    @Inject(PAYMENTS_PROVIDER) private readonly provider: PaymentsProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly settle: SettleTransaction,
  ) {}

  // key already used? → same order returns it, another order is a conflict; else place it.
  execute(order: PlaceOrder): ResultAsync<PlacedOrder, OrderError> {
    return this.transactions
      .findByIdempotencyKey(order.idempotencyKey)
      .andThen((existing) => (existing ? alreadyPlaced(existing, order) : this.place(order)));
  }

  // product → customer → claim the key, take the stock and save PENDING in one write → charge.
  // The key is checked again inside that write, so a simultaneous request with it can't place twice.
  private place(order: PlaceOrder): ResultAsync<PlacedOrder, OrderError> {
    return this.products
      .findById(order.productId)
      .andThen((product) =>
        product ? ok(product) : err(TransactionError.unknownProduct(order.productId)),
      )
      .andThen((product) =>
        this.customers
          .findById(order.customerId)
          .andThen((customer) =>
            customer
              ? ok({ product, customer })
              : err(TransactionError.unknownCustomer(order.customerId)),
          ),
      )
      .andThen(({ product, customer }) =>
        this.transactions
          .placeOrder(this.newTransaction(order, product))
          .andThen(({ transaction, placed }) =>
            placed
              ? this.charge(transaction, customer, order).map((charged) => ({
                  transaction: charged,
                  created: true,
                }))
              : alreadyPlaced(transaction, order),
          ),
      );
  }

  private newTransaction(order: PlaceOrder, product: Product): Transaction {
    const now = new Date().toISOString();
    const transaction: Transaction = {
      id: randomUUID(),
      reference: newReference(),
      status: 'PENDING',
      productId: product.id,
      quantity: order.quantity,
      customerId: order.customerId,
      currency: 'COP',
      amounts: orderAmounts(product.priceInCents, order.quantity, this.config.fees),
      deliveryId: null,
      createdAt: now,
      updatedAt: now,
      idempotencyKey: order.idempotencyKey,
      providerTransactionId: null,
      shippingAddress: {
        ...order.shippingAddress,
        addressNotes: order.shippingAddress.addressNotes ?? '',
      },
    };
    return transaction;
  }

  // A refusal means no charge exists; anything unclear means one may, so it stays PENDING and
  // the next read looks it up by reference.
  private charge(
    transaction: Transaction,
    customer: Customer,
    order: PlaceOrder,
  ): ResultAsync<Transaction, OrderError> {
    return this.provider
      .charge({
        reference: transaction.reference,
        amountInCents: transaction.amounts.totalInCents,
        currency: 'COP',
        customerEmail: customer.email,
        cardToken: order.cardToken,
        acceptanceToken: order.acceptanceToken,
        personalDataToken: order.personalDataToken,
      })
      .map((charge): ChargeOutcome => ({ kind: 'charged', charge }))
      .orElse((error) => {
        logger.warn(`Charge for ${transaction.reference} failed: ${error.kind}`, error.cause);
        return ok<ChargeOutcome, never>({
          kind: error.kind === 'charge_refused' ? 'refused' : 'unclear',
        });
      })
      .andThen((outcome): ResultAsync<Transaction, OrderError> => {
        switch (outcome.kind) {
          case 'charged':
            return this.transactions
              .setProviderTransactionId(transaction.id, outcome.charge.id)
              .andThen((updated) =>
                this.settle.execute(updated ?? transaction, outcome.charge.status),
              );
          case 'refused':
            return this.settle.execute(transaction, 'ERROR');
          case 'unclear':
            return okAsync(transaction);
        }
      });
  }
}

/** The key's earlier order: returned again if it's the same order, a conflict otherwise. */
function alreadyPlaced(
  existing: Transaction,
  order: PlaceOrder,
): ResultAsync<PlacedOrder, OrderError> {
  const { address, addressNotes = '', city, department } = order.shippingAddress;
  const shipTo = existing.shippingAddress;
  const same =
    existing.productId === order.productId &&
    existing.quantity === order.quantity &&
    existing.customerId === order.customerId &&
    shipTo.address === address &&
    shipTo.addressNotes === addressNotes &&
    shipTo.city === city &&
    shipTo.department === department;
  return same
    ? okAsync({ transaction: existing, created: false })
    : errAsync(TransactionError.idempotencyConflict());
}
