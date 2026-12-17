import { getRandomValues } from 'node:crypto';
import type { ProviderTransactionStatus } from '../../checkout/domain/provider-transaction.js';

/** The provider's statuses: only PENDING can still change. */
export type TransactionStatus = ProviderTransactionStatus;

export interface ShippingAddress {
  readonly address: string;
  /** Apartment or notes; empty when left blank. */
  readonly addressNotes: string;
  readonly city: string;
  readonly department: string;
}

/** Integer COP cents. */
export interface OrderAmounts {
  readonly productInCents: number;
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly totalInCents: number;
}

export interface Transaction {
  readonly id: string;
  /** The order number the customer sees, and the reference the provider charges under. */
  readonly reference: string;
  readonly status: TransactionStatus;
  readonly productId: string;
  readonly quantity: number;
  readonly customerId: string;
  readonly currency: 'COP';
  readonly amounts: OrderAmounts;
  /** Set when APPROVED. */
  readonly deliveryId: string | null;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly updatedAt: string;
  // Stored only, never sent back:
  readonly idempotencyKey: string;
  /** Null until the provider answers the charge. */
  readonly providerTransactionId: string | null;
  readonly shippingAddress: ShippingAddress;
}

/** What responses show: the stored transaction without its key, provider id and address. */
export type PublicTransaction = Omit<
  Transaction,
  'idempotencyKey' | 'providerTransactionId' | 'shippingAddress'
>;

export function toPublicTransaction(transaction: Transaction): PublicTransaction {
  const { id, reference, status, productId, quantity, customerId, currency } = transaction;
  const { amounts, deliveryId, createdAt, updatedAt } = transaction;
  return {
    id,
    reference,
    status,
    productId,
    quantity,
    customerId,
    currency,
    amounts,
    deliveryId,
    createdAt,
    updatedAt,
  };
}

export function orderAmounts(
  priceInCents: number,
  quantity: number,
  fees: { readonly baseInCents: number; readonly deliveryInCents: number },
): OrderAmounts {
  const productInCents = priceInCents * quantity;
  return {
    productInCents,
    baseFeeInCents: fees.baseInCents,
    deliveryFeeInCents: fees.deliveryInCents,
    totalInCents: productInCents + fees.baseInCents + fees.deliveryInCents,
  };
}

// Crockford base32: no I, L, O or U, so the order number reads aloud without mix-ups.
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** `YUNO-` plus 8 random characters: about 10^12 combinations. */
export function newReference(): string {
  // 256 is a multiple of 32, so `% 32` keeps every character equally likely.
  const bytes = getRandomValues(new Uint8Array(8));
  return `YUNO-${Array.from(bytes, (byte) => CROCKFORD[byte % 32]).join('')}`;
}
