import type { Delivery } from '../src/deliveries/domain/delivery.js';
import type { Transaction } from '../src/transactions/domain/transaction.js';

/** A delivery as Phase 3 will create it on approval. */
export const DELIVERY: Delivery = {
  id: '0c9e8a1f-5b2d-4e6a-9f3c-7d1e2b4a6c8e',
  transactionId: '3f2a1b4c-6d5e-4f7a-8b9c-0d1e2f3a4b5c',
  productId: '1b5abcae-afb2-4198-9ffd-57a3410b2338',
  quantity: 1,
  customerId: '6f1c2a5e-3b7d-4c8e-9a10-2b3c4d5e6f70',
  address: 'Calle 10 # 43-12',
  addressNotes: 'Apartamento 501',
  city: 'Medellín',
  department: 'Antioquia',
  status: 'PREPARING',
  createdAt: '2026-12-17T15:04:05.000Z',
};

/** A placed order, still waiting for the provider. */
export const TRANSACTION: Transaction = {
  id: '3f2a1b4c-6d5e-4f7a-8b9c-0d1e2f3a4b5c',
  reference: 'YUNO-7F3K9Q2M',
  status: 'PENDING',
  productId: '1b5abcae-afb2-4198-9ffd-57a3410b2338',
  quantity: 1,
  customerId: '6f1c2a5e-3b7d-4c8e-9a10-2b3c4d5e6f70',
  currency: 'COP',
  amounts: {
    productInCents: 16_000_000,
    baseFeeInCents: 300_000,
    deliveryFeeInCents: 1_200_000,
    totalInCents: 17_500_000,
  },
  deliveryId: null,
  createdAt: '2026-12-17T15:04:05.000Z',
  updatedAt: '2026-12-17T15:04:05.000Z',
  idempotencyKey: '9b2e4c6a-1d3f-4a5b-8c7d-0e1f2a3b4c5d',
  providerTransactionId: null,
  shippingAddress: {
    address: 'Calle 10 # 43-12',
    addressNotes: 'Apartamento 501',
    city: 'Medellín',
    department: 'Antioquia',
  },
};
