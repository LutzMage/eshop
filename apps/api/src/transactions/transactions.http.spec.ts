import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { okAsync } from 'neverthrow';
import request from 'supertest';
import { TEST_CONFIG } from '../../test/test-config.js';
import { AppModule } from '../app.module.js';
import {
  PAYMENTS_PROVIDER,
  type PaymentsProvider,
} from '../checkout/application/payments-provider.js';
import { configureApp } from '../configure-app.js';
import { PRODUCT_SEED } from '../products/infrastructure/seed/products.js';

const bunny = PRODUCT_SEED.find((p) => p.stock === 6)!;
const lowStock = PRODUCT_SEED.find((p) => p.stock === 2)!;
const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';

describe('Transactions API', () => {
  let app: INestApplication;
  let customerId: string;
  const api = () => request(app.getHttpServer());
  // The provider takes every charge and later reports it approved.
  const provider: PaymentsProvider = {
    getCheckout: jest.fn<PaymentsProvider['getCheckout']>(),
    charge: (charge) =>
      okAsync({ id: 'provider-1', reference: charge.reference, status: 'PENDING' }),
    findTransaction: () =>
      okAsync({ id: 'provider-1', reference: 'YUNO-00000000', status: 'APPROVED' }),
  };
  const body = (changes: object = {}) => ({
    productId: bunny.id,
    quantity: 1,
    customerId,
    cardToken: 'tok_test_4242',
    acceptanceToken: 'acceptance_test',
    personalDataToken: 'personal_data_test',
    shippingAddress: {
      address: 'Calle 10 # 43-12',
      addressNotes: 'Apartamento 501',
      city: 'Medellín',
      department: 'Antioquia',
    },
    ...changes,
  });
  const post = (payload: object, key: string | null = randomUUID()) => {
    const req = api().post('/api/v1/transactions');
    return (key === null ? req : req.set('Idempotency-Key', key)).send(payload);
  };
  const stockOf = async (id: string) =>
    (await api().get(`/api/v1/products/${id}/stock`)).body.available;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule.register(TEST_CONFIG)] })
      .overrideProvider(PAYMENTS_PROVIDER)
      .useValue(provider)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const customer = await api()
      .post('/api/v1/customers')
      .send({ fullName: 'Ana María Rojas', email: 'ana.rojas@example.com', phone: '3001234567' });
    customerId = customer.body.id;
  });
  afterAll(() => app.close());

  it('places an order (201), and the same key returns it again (200) with the stock dropped once', async () => {
    const key = randomUUID();

    const first = await post(body({ quantity: 2 }), key).expect(201);
    const again = await post(body({ quantity: 2 }), key).expect(200);

    expect(again.body).toEqual(first.body);
    expect(first.body).toMatchObject({ status: 'PENDING', quantity: 2, deliveryId: null });
    for (const hidden of ['idempotencyKey', 'providerTransactionId', 'shippingAddress']) {
      expect(first.body).not.toHaveProperty(hidden);
    }
    expect(await stockOf(bunny.id)).toBe(4);
    await post(body({ quantity: 1 }), key)
      .expect(422)
      .expect(({ body: error }) =>
        expect(error.message).toBe('This Idempotency-Key was already used for a different order.'),
      );
  });

  it('settles on read: APPROVED with a delivery holding the address', async () => {
    const placed = await post(body()).expect(201);

    const read = await api().get(`/api/v1/transactions/${placed.body.id}`).expect(200);
    const delivery = await api().get(`/api/v1/deliveries/${read.body.deliveryId}`).expect(200);

    expect(read.body.status).toBe('APPROVED');
    expect(delivery.body).toMatchObject({
      transactionId: placed.body.id,
      address: 'Calle 10 # 43-12',
      addressNotes: 'Apartamento 501',
      department: 'Antioquia',
      status: 'PREPARING',
    });
  });

  it('returns 409 for more units than in stock, leaving the stock unchanged', async () => {
    await post(body({ productId: lowStock.id, quantity: 3 })).expect(409);
    expect(await stockOf(lowStock.id)).toBe(2);
  });

  it('returns 422 for an unknown product or customer', async () => {
    await post(body({ productId: unknownId })).expect(422);
    await post(body({ customerId: unknownId })).expect(422);
  });

  it.each([
    ['no Idempotency-Key', () => post(body(), null)],
    ['a key that is not a UUID', () => post(body(), 'abc')],
    ['quantity 0', () => post(body({ quantity: 0 }))],
    ['an unknown field', () => post(body({ priceInCents: 1 }))],
    [
      'an unknown address field',
      () => post(body({ shippingAddress: { ...body().shippingAddress, zip: '050001' } })),
    ],
    [
      'a department not in the list',
      () => post(body({ shippingAddress: { ...body().shippingAddress, department: 'Narnia' } })),
    ],
    ['no card token', () => post(body({ cardToken: undefined }))],
  ])('returns 400 for %s, with its messages as a list like Swagger says', async (_case, send) => {
    const { body: error } = await send().expect(400);
    expect(error.message).toEqual(expect.arrayContaining([expect.any(String)]));
  });

  it('returns 404 for an unknown transaction and 400 for an id that is not a UUID', async () => {
    await api().get(`/api/v1/transactions/${unknownId}`).expect(404);
    await api().get('/api/v1/transactions/abc').expect(400);
  });

  it('documents both endpoints, the Idempotency-Key header and every response', async () => {
    const { body: doc } = await api().get('/api/docs-json').expect(200);
    const create = doc.paths['/api/v1/transactions'].post;

    expect(create.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: true }),
      ]),
    );
    expect(Object.keys(create.responses)).toEqual(
      expect.arrayContaining(['200', '201', '400', '409', '422', '503']),
    );
    expect(Object.keys(doc.paths['/api/v1/transactions/{id}'].get.responses)).toEqual(
      expect.arrayContaining(['200', '400', '404', '503']),
    );
    expect(doc.components.schemas.Transaction.required).toEqual(
      expect.arrayContaining(['id', 'reference', 'status', 'amounts', 'deliveryId']),
    );
  });
});
