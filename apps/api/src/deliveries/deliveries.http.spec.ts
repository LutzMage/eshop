import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { errAsync } from 'neverthrow';
import request from 'supertest';
import { DELIVERY as delivery } from '../../test/fixtures.js';
import { TEST_CONFIG } from '../../test/test-config.js';
import { AppModule } from '../app.module.js';
import { configureApp } from '../configure-app.js';
import { DELIVERY_REPOSITORY, type DeliveryRepository } from './application/delivery-repository.js';
import { DeliveryError } from './domain/delivery-error.js';
import type { InMemoryDeliveryRepository } from './infrastructure/in-memory-delivery-repository.js';

async function createApp(repository?: DeliveryRepository): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule.register(TEST_CONFIG)] });
  if (repository) builder = builder.overrideProvider(DELIVERY_REPOSITORY).useValue(repository);
  const app = (await builder.compile()).createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';

describe('GET /api/v1/deliveries/:id', () => {
  let app: INestApplication;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
    app.get<InMemoryDeliveryRepository>(DELIVERY_REPOSITORY).add(delivery);
  });
  afterAll(() => app.close());

  it('returns the delivery', async () => {
    const res = await api().get(`/api/v1/deliveries/${delivery.id}`).expect(200);
    expect(res.body).toEqual(delivery);
  });

  it('returns 404 for an unknown UUID', async () => {
    const res = await api().get(`/api/v1/deliveries/${unknownId}`).expect(404);
    expect(res.body.message).toBe(`No delivery has the id ${unknownId}.`);
  });

  it('returns 400 for an id that is not a UUID', async () => {
    await api().get('/api/v1/deliveries/abc').expect(400);
  });

  it('is documented with its schema and every response', async () => {
    const { body: doc } = await api().get('/api/docs-json').expect(200);
    expect(Object.keys(doc.paths['/api/v1/deliveries/{id}'].get.responses)).toEqual(
      expect.arrayContaining(['200', '400', '404', '503']),
    );
    expect(doc.components.schemas.Delivery.required).toEqual(
      expect.arrayContaining(['id', 'transactionId', 'address', 'city', 'department', 'status']),
    );
  });
});

describe('GET /api/v1/deliveries/:id with the repository down', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const failure = DeliveryError.unavailable(new Error('table unreachable'));
    app = await createApp({ findById: () => errAsync(failure) });
  });
  afterAll(() => app.close());

  it('answers 503 with a generic message', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.id}`)
      .expect(503);
    expect(res.body.message).toBe('Deliveries are unavailable right now. Try again in a moment.');
  });
});
