/** What ships to the customer once a payment is approved. */
export interface Delivery {
  readonly id: string;
  readonly transactionId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly customerId: string;
  readonly address: string;
  /** Apartment or notes; empty when left blank. */
  readonly addressNotes: string;
  readonly city: string;
  readonly department: string;
  /** Only PREPARING for now: tracking comes after this assessment. */
  readonly status: 'PREPARING';
  /** ISO 8601. */
  readonly createdAt: string;
}
