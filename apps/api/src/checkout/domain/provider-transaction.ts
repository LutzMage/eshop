/** A charge's states at the payments provider. Only PENDING can still change. */
export const PROVIDER_TRANSACTION_STATUSES = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
] as const;

export type ProviderTransactionStatus = (typeof PROVIDER_TRANSACTION_STATUSES)[number];

/** What the provider needs to charge an order. Amounts are integer COP cents. */
export interface ProviderCharge {
  /** Our order number; the provider accepts each reference once. */
  readonly reference: string;
  readonly amountInCents: number;
  readonly currency: 'COP';
  readonly customerEmail: string;
  readonly cardToken: string;
  /** The end-user policy the customer accepted; each token works for one charge. */
  readonly acceptanceToken: string;
  /** The personal-data authorization the customer accepted; also one charge each. */
  readonly personalDataToken: string;
}

export interface ProviderTransaction {
  readonly id: string;
  readonly reference: string;
  readonly status: ProviderTransactionStatus;
}
