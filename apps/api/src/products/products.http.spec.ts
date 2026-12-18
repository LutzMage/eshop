import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { errAsync } from 'neverthrow';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { configureApp } from '../configure-app.js';
import { TEST_CONFIG } from '../../test/test-config.js';
import { PRODUCT_REPOSITORY, type ProductRepository } from './application/product-repository.js';
import { ProductError } from './domain/product-error.js';
import type { InMemoryProductRepository } from './infrastructure/in-memory-product-repository.js';
import { PRODUCT_SEED } from './infrastructure/seed/products.js';

async function createApp(repository?: ProductRepository): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule.register(TEST_CONFIG)] });
  if (repository) builder.overrideProvider(PRODUCT_REPOSITORY).useValue(repository);
  const app = (await builder.compile()).createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';
const lowStock = PRODUCT_SEED.find((p) => p.stock === 2)!;

describe('Products API', () => {
  let app: INestApplication;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => app.close());

  describe('GET /api/v1/products', () => {
    it('returns the 6 products with every field', async () => {
      const res = await api().get('/api/v1/products').expect(200);
      expect(res.body).toHaveLength(6);
      for (const product of res.body) {
        expect(Object.keys(product).sort()).toEqual(
          ['currency', 'description', 'id', 'name', 'priceInCents', 'slug', 'stock'].sort(),
        );
      }
      expect(res.body).toEqual(PRODUCT_SEED);
    });
  });

  describe('GET /api/v1/products/:id', () => {
    it('returns the product', async () => {
      const res = await api().get(`/api/v1/products/${lowStock.id}`).expect(200);
      expect(res.body).toEqual(lowStock);
    });

    it('returns 404 for an unknown UUID', async () => {
      const res = await api().get(`/api/v1/products/${unknownId}`).expect(404);
      expect(res.body).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: `No product has the id ${unknownId}.`,
      });
    });

    it('returns 400 for an id that is not a UUID', async () => {
      const res = await api().get('/api/v1/products/abc').expect(400);
      expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
    });
  });

  describe('GET /api/v1/products/:id/stock', () => {
    it("returns the product's available stock", async () => {
      const res = await api().get(`/api/v1/products/${lowStock.id}/stock`).expect(200);
      expect(res.body).toEqual({ productId: lowStock.id, available: 2 });
    });

    it('returns 404 for an unknown UUID and 400 for a malformed id', async () => {
      await api().get(`/api/v1/products/${unknownId}/stock`).expect(404);
      await api().get('/api/v1/products/abc/stock').expect(400);
    });
  });

  describe('security', () => {
    it("sends helmet's headers and no X-Powered-By", async () => {
      const res = await api().get('/api/v1/products').expect(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('gives a foreign origin no CORS access', async () => {
      const res = await api()
        .get('/api/v1/products')
        .set('Origin', 'https://elsewhere.example')
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Swagger', () => {
    it('serves the UI at /api/docs', async () => {
      const res = await api().get('/api/docs').expect(200);
      expect(res.headers['content-type']).toContain('text/html');
    });

    it('documents the three endpoints, the Product schema and the error responses', async () => {
      const { body: doc } = await api().get('/api/docs-json').expect(200);
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/products',
          '/api/v1/products/{id}',
          '/api/v1/products/{id}/stock',
        ]),
      );
      expect(doc.components.schemas.Product.required).toEqual(
        expect.arrayContaining(['id', 'slug', 'priceInCents', 'stock']),
      );
      for (const path of ['/api/v1/products/{id}', '/api/v1/products/{id}/stock']) {
        expect(Object.keys(doc.paths[path].get.responses)).toEqual(
          expect.arrayContaining(['200', '400', '404', '503']),
        );
      }
    });
  });
});

describe('Products API stock across app instances', () => {
  it('shows reserved stock, and every new app starts from the seed', async () => {
    const first = await createApp();
    first.get<InMemoryProductRepository>(PRODUCT_REPOSITORY).adjustStock(lowStock.id, -1);
    const reserved = await request(first.getHttpServer()).get(
      `/api/v1/products/${lowStock.id}/stock`,
    );
    await first.close();

    const second = await createApp();
    const fresh = await request(second.getHttpServer()).get(
      `/api/v1/products/${lowStock.id}/stock`,
    );
    await second.close();

    expect(reserved.body.available).toBe(1);
    expect(fresh.body.available).toBe(2);
  });
});

describe('Products API with a failing repository', () => {
  let app: INestApplication;
  const failure = ProductError.repositoryFailure(new Error('table unreachable'));

  beforeAll(async () => {
    app = await createApp({
      findAll: () => errAsync(failure),
      findById: () => errAsync(failure),
    });
  });
  afterAll(() => app.close());

  it('answers 503 with a generic message and no internals', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(503);
    expect(res.body).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'The catalog is unavailable right now. Try again in a moment.',
    });
  });
});
