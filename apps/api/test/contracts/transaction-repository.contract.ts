import { randomUUID } from 'node:crypto';
import { err, ok } from 'neverthrow';
import type { DeliveryRepository } from '../../src/deliveries/application/delivery-repository.js';
import type { ProductRepository } from '../../src/products/application/product-repository.js';
import type { Product } from '../../src/products/domain/product.js';
import { ProductError } from '../../src/products/domain/product-error.js';
import { PRODUCT_SEED } from '../../src/products/infrastructure/seed/products.js';
import type { TransactionRepository } from '../../src/transactions/application/transaction-repository.js';
import type { Transaction } from '../../src/transactions/domain/transaction.js';
import { DELIVERY, TRANSACTION } from '../fixtures.js';

export interface OrderStores {
  readonly transactions: TransactionRepository;
  readonly products: ProductRepository;
  readonly deliveries: DeliveryRepository;
}

/** What every TransactionRepository must do, whatever stores it, with the stock it changes. */
export function transactionRepositoryContract(
  name: string,
  make: (seed: readonly Product[]) => Promise<OrderStores>,
) {
  describe(`${name} (TransactionRepository contract)`, () => {
    const kurama = PRODUCT_SEED.find((p) => p.stock === 2)!;
    const unknownId = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';
    const newOrder = (changes: Partial<Transaction> = {}): Transaction => ({
      ...TRANSACTION,
      id: randomUUID(),
      idempotencyKey: randomUUID(),
      productId: kurama.id,
      quantity: 1,
      ...changes,
    });
    const stockOf = async ({ products }: OrderStores) =>
      (await products.findById(kurama.id))._unsafeUnwrap()?.stock;
    const release = (transaction: Transaction) => ({
      release: { productId: transaction.productId, quantity: transaction.quantity },
    });

    it('places an order: takes the stock and finds it by id and by key', async () => {
      const stores = await make(PRODUCT_SEED);
      const order = newOrder();

      expect(await stores.transactions.placeOrder(order)).toEqual(
        ok({ transaction: order, placed: true }),
      );
      expect(await stockOf(stores)).toBe(1);
      expect(await stores.transactions.findById(order.id)).toEqual(ok(order));
      expect(await stores.transactions.findByIdempotencyKey(order.idempotencyKey)).toEqual(
        ok(order),
      );
      expect(await stores.transactions.findById(unknownId)).toEqual(ok(undefined));
      expect(await stores.transactions.findByIdempotencyKey(unknownId)).toEqual(ok(undefined));
    });

    it('returns the earlier order for a used key, taking the stock once', async () => {
      const stores = await make(PRODUCT_SEED);
      const first = newOrder();
      await stores.transactions.placeOrder(first);
      const again = newOrder({ idempotencyKey: first.idempotencyKey });

      expect(await stores.transactions.placeOrder(again)).toEqual(
        ok({ transaction: first, placed: false }),
      );
      expect(await stockOf(stores)).toBe(1);
      expect(await stores.transactions.findById(again.id)).toEqual(ok(undefined));
    });

    it('refuses more units than are left, saving nothing', async () => {
      const stores = await make(PRODUCT_SEED);
      const order = newOrder({ quantity: 3 });

      expect(await stores.transactions.placeOrder(order)).toEqual(
        err(ProductError.insufficientStock(kurama.id, 2)),
      );
      expect(await stockOf(stores)).toBe(2);
      expect(await stores.transactions.findByIdempotencyKey(order.idempotencyKey)).toEqual(
        ok(undefined),
      );
    });

    it('fails with not_found for an unknown product', async () => {
      const stores = await make(PRODUCT_SEED);
      expect(await stores.transactions.placeOrder(newOrder({ productId: unknownId }))).toEqual(
        err(ProductError.notFound(unknownId)),
      );
    });

    it('lets only one of two simultaneous orders take the last units', async () => {
      const stores = await make(PRODUCT_SEED);

      const results = await Promise.all([
        stores.transactions.placeOrder(newOrder({ quantity: 2 })),
        stores.transactions.placeOrder(newOrder({ quantity: 2 })),
      ]);

      expect(results.filter((result) => result.isOk())).toHaveLength(1);
      expect(results.find((result) => result.isErr())?._unsafeUnwrapErr().kind).toBe(
        'insufficient_stock',
      );
      expect(await stockOf(stores)).toBe(0);
    });

    it('places one order when two requests bring the same key at once', async () => {
      const stores = await make(PRODUCT_SEED);
      const first = newOrder();
      const second = newOrder({ idempotencyKey: first.idempotencyKey });

      const results = (
        await Promise.all([
          stores.transactions.placeOrder(first),
          stores.transactions.placeOrder(second),
        ])
      ).map((result) => result._unsafeUnwrap());

      expect(results.filter((result) => result.placed)).toHaveLength(1);
      expect(results[0].transaction.id).toBe(results[1].transaction.id);
      expect(await stockOf(stores)).toBe(1);
    });

    it('settles an approval once, storing its delivery', async () => {
      const stores = await make(PRODUCT_SEED);
      const order = newOrder();
      await stores.transactions.placeOrder(order);
      const delivery = { ...DELIVERY, id: randomUUID(), transactionId: order.id };

      const settled = await stores.transactions.settle(order.id, 'APPROVED', { delivery });

      expect(settled._unsafeUnwrap()).toMatchObject({
        id: order.id,
        status: 'APPROVED',
        deliveryId: delivery.id,
      });
      expect(await stores.deliveries.findById(delivery.id)).toEqual(ok(delivery));
      expect(await stores.transactions.settle(order.id, 'DECLINED', release(order))).toEqual(
        ok(undefined),
      );
      expect((await stores.transactions.findById(order.id))._unsafeUnwrap()?.status).toBe(
        'APPROVED',
      );
      expect(await stockOf(stores)).toBe(1);
    });

    it('settles a decline once, putting the units back', async () => {
      const stores = await make(PRODUCT_SEED);
      const order = newOrder();
      await stores.transactions.placeOrder(order);

      const settled = await stores.transactions.settle(order.id, 'DECLINED', release(order));

      expect(settled._unsafeUnwrap()).toMatchObject({ status: 'DECLINED', deliveryId: null });
      expect(await stockOf(stores)).toBe(2);
      expect(await stores.transactions.settle(order.id, 'ERROR', release(order))).toEqual(
        ok(undefined),
      );
      expect(await stockOf(stores)).toBe(2);
    });

    it('applies one effect when two settles race', async () => {
      const stores = await make(PRODUCT_SEED);
      const order = newOrder();
      await stores.transactions.placeOrder(order);

      const results = await Promise.all([
        stores.transactions.settle(order.id, 'DECLINED', release(order)),
        stores.transactions.settle(order.id, 'DECLINED', release(order)),
      ]);

      expect(results.filter((result) => result._unsafeUnwrap() !== undefined)).toHaveLength(1);
      expect(await stockOf(stores)).toBe(2);
    });

    it('records the provider id without touching the status', async () => {
      const stores = await make(PRODUCT_SEED);
      const order = newOrder();
      await stores.transactions.placeOrder(order);
      await stores.transactions.settle(order.id, 'DECLINED', release(order));

      expect(
        (await stores.transactions.setProviderTransactionId(order.id, 'p1'))._unsafeUnwrap(),
      ).toMatchObject({ status: 'DECLINED', providerTransactionId: 'p1' });
    });

    it('answers undefined for an unknown id', async () => {
      const { transactions } = await make(PRODUCT_SEED);
      expect(await transactions.setProviderTransactionId(unknownId, 'p1')).toEqual(ok(undefined));
      expect(
        await transactions.settle(unknownId, 'ERROR', release(newOrder({ id: unknownId }))),
      ).toEqual(ok(undefined));
    });
  });
}
