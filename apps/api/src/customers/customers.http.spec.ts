import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { errAsync } from 'neverthrow';
import request from 'supertest';
import { TEST_CONFIG } from '../../test/test-config.js';
import { AppModule } from '../app.module.js';
import { configureApp } from '../configure-app.js';
import { CUSTOMER_REPOSITORY, type CustomerRepository } from './application/customer-repository.js';
import { CustomerError } from './domain/customer-error.js';

async function createApp(repository?: CustomerRepository): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule.register(TEST_CONFIG)] });
  if (repository) builder = builder.overrideProvider(CUSTOMER_REPOSITORY).useValue(repository);
  const app = (await builder.compile()).createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

const ana = { fullName: 'Ana María Rojas', email: 'ana.rojas@example.com', phone: '3001234567' };
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('POST /api/v1/customers', () => {
  let app: INestApplication;
  const post = (body: object) => request(app.getHttpServer()).post('/api/v1/customers').send(body);

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => app.close());

  it('creates a new customer with 201, then updates it by email with 200 and the same id', async () => {
    const created = await post({ ...ana, fullName: '  Ana María Rojas  ' }).expect(201);
    expect(created.body).toEqual({ id: expect.stringMatching(uuidV4), ...ana });

    const updated = await post({ ...ana, email: 'Ana.Rojas@Example.COM', phone: '3109876543' });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({ ...created.body, phone: '3109876543' });
  });

  it.each([
    ['a missing field', { email: ana.email, phone: ana.phone }, 'fullName'],
    ['an invalid email', { ...ana, email: 'ana.rojas@' }, 'email must be an email'],
    ['an email over 254 characters', { ...ana, email: `${'a'.repeat(250)}@x.co` }, 'email'],
    ['a 9-digit mobile', { ...ana, phone: '300123456' }, 'phone must be a Colombian mobile'],
    ['a mobile not starting with 3', { ...ana, phone: '6011234567' }, 'phone must be'],
    ['a name that is not text', { ...ana, fullName: 42 }, 'fullName must be a string'],
    ['a 2-character name', { ...ana, fullName: 'Al' }, 'fullName must be longer'],
    ['a name that is too short once trimmed', { ...ana, fullName: '  Al  ' }, 'fullName'],
    ['an unknown field', { ...ana, isAdmin: true }, 'property isAdmin should not exist'],
  ])('answers 400 naming the problem for %s', async (_case, body, problem) => {
    const res = await post(body).expect(400);
    expect(res.body.message).toEqual(expect.arrayContaining([expect.stringContaining(problem)]));
  });

  it('is documented in Swagger with both success codes, the 400 and the 503', async () => {
    const { body: doc } = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const responses = doc.paths['/api/v1/customers'].post.responses;
    expect(Object.keys(responses).sort()).toEqual(['200', '201', '400', '503']);
    expect(doc.components.schemas.CreateCustomer.required).toEqual(
      expect.arrayContaining(['fullName', 'email', 'phone']),
    );
    expect(doc.components.schemas.ValidationError.properties.message.type).toBe('array');
  });
});

describe('POST /api/v1/customers with the repository down', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const failure = CustomerError.unavailable(new Error('table unreachable'));
    app = await createApp({
      findById: () => errAsync(failure),
      findByEmail: () => errAsync(failure),
      save: () => errAsync(failure),
    });
  });
  afterAll(() => app.close());

  it('answers 503 with a generic message', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/customers').send(ana).expect(503);
    expect(res.body.message).toBe(
      'Your details could not be saved right now. Try again in a moment.',
    );
  });
});
