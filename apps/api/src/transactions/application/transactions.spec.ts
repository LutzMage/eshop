import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { err, errAsync, okAsync } from 'neverthrow';
import { TEST_CONFIG } from '../../../test/test-config.js';
import type { PaymentsProvider } from '../../checkout/application/payments-provider.js';
import { CheckoutError } from '../../checkout/domain/checkout-error.js';
import type { ProviderTransactionStatus } from '../../checkout/domain/provider-transaction.js';
import { InMemoryCustomerRepository } from '../../customers/infrastructure/in-memory-customer-repository.js';
import { InMemoryDeliveryRepository } from '../../deliveries/infrastructure/in-memory-delivery-repository.js';
import { ProductError } from '../../products/domain/product-error.js';
import { InMemoryProductRepository } from '../../products/infrastructure/in-memory-product-repository.js';
import { PRODUCT_SEED } from '../../products/infrastructure/seed/products.js';
import { TransactionError } from '../domain/transaction-error.js';
import { InMemoryTransactionRepository } from '../infrastructure/in-memory-transaction-repository.js';
import { CreateTransaction, type PlaceOrder } from './create-transaction.js';
import { GetTransaction, UNKNOWN_REFERENCE_GRACE_MS } from './get-transaction.js';
import { SettleTransaction } from './settle-transaction.js';

const bunny = PRODUCT_SEED.find((p) => p.stock === 6)!;
const ana = {
  id: '6f1c2a5e-3b7d-4c8e-9a10-2b3c4d5e6f70',
  fullName: 'Ana María Rojas',
  email: 'ana.rojas@example.com',
  phone: '3001234567',
};
const order: PlaceOrder = {
  idempotencyKey: '9b2e4c6a-1d3f-4a5b-8c7d-0e1f2a3b4c5d',
  productId: bunny.id,
  quantity: 2,
  customerId: ana.id,
  cardToken: 'tok_test_4242',
  acceptanceToken: 'acceptance_test',
  personalDataToken: 'personal_data_test',
  shippingAddress: { address: 'Calle 10 # 43-12', city: 'Medellín', department: 'Antioquia' },
};

/** The provider answers a charge with this status, and later reads with `readStatus`. */
function setup(chargeStatus: ProviderTransactionStatus = 'PENDING') {
  const transactions = new InMemoryTransactionRepository();
  const products = new InMemoryProductRepository(PRODUCT_SEED);
  const customers = new InMemoryCustomerRepository();
  const deliveries = new InMemoryDeliveryRepository();
  let readStatus: ProviderTransactionStatus | undefined = 'PENDING';
  const provider = {
    getCheckout: jest.fn<PaymentsProvider['getCheckout']>(),
    charge: jest.fn<PaymentsProvider['charge']>((charge) =>
      okAsync({ id: 'provider-1', reference: charge.reference, status: chargeStatus }),
    ),
    findTransaction: jest.fn<PaymentsProvider['findTransaction']>((by) =>
      okAsync(
        readStatus && {
          id: 'provider-1',
          reference: 'reference' in by ? by.reference : 'YUNO-00000000',
          status: readStatus,
        },
      ),
    ),
  };
  const settle = new SettleTransaction(transactions, products, deliveries);
  const create = new CreateTransaction(
    transactions,
    products,
    customers,
    provider,
    TEST_CONFIG,
    settle,
  );
  void customers.save(ana);
  return {
    transactions,
    products,
    deliveries,
    provider,
    create,
    get: new GetTransaction(transactions, provider, settle),
    readsAs: (status: ProviderTransactionStatus | undefined) => (readStatus = status),
    stock: async () => (await products.findById(bunny.id))._unsafeUnwrap()?.stock,
    place: async () => (await create.execute(order))._unsafeUnwrap().transaction,
  };
}

beforeEach(() => {
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('CreateTransaction', () => {
  it('reserves the stock, saves the order PENDING and charges the total with a new reference', async () => {
    const { create, provider, stock } = setup();

    const { transaction, created } = (await create.execute(order))._unsafeUnwrap();

    expect(created).toBe(true);
    expect(transaction).toMatchObject({
      status: 'PENDING',
      productId: bunny.id,
      quantity: 2,
      customerId: ana.id,
      currency: 'COP',
      amounts: {
        productInCents: bunny.priceInCents * 2,
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_200_000,
        totalInCents: bunny.priceInCents * 2 + 1_500_000,
      },
      deliveryId: null,
      providerTransactionId: 'provider-1',
      shippingAddress: { ...order.shippingAddress, addressNotes: '' },
    });
    expect(transaction.reference).toMatch(/^YUNO-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(provider.charge).toHaveBeenCalledWith({
      reference: transaction.reference,
      amountInCents: transaction.amounts.totalInCents,
      currency: 'COP',
      customerEmail: ana.email,
      cardToken: order.cardToken,
      acceptanceToken: order.acceptanceToken,
      personalDataToken: order.personalDataToken,
    });
    expect(await stock()).toBe(4);
  });

  it('settles straight away when the charge comes back final', async () => {
    const { create, deliveries, stock } = setup('APPROVED');

    const { transaction } = (await create.execute(order))._unsafeUnwrap();

    expect(transaction.status).toBe('APPROVED');
    expect((await deliveries.findById(transaction.deliveryId!))._unsafeUnwrap()).toMatchObject({
      transactionId: transaction.id,
      address: order.shippingAddress.address,
      status: 'PREPARING',
    });
    expect(await stock()).toBe(4);
  });

  it('returns the same transaction for a repeated key and order, charging once', async () => {
    const { create, provider, stock } = setup();
    const first = (await create.execute(order))._unsafeUnwrap();

    const again = (await create.execute(order))._unsafeUnwrap();

    expect(again).toEqual({ transaction: first.transaction, created: false });
    expect(provider.charge).toHaveBeenCalledTimes(1);
    expect(await stock()).toBe(4);
  });

  it('refuses a repeated key with a different order', async () => {
    const { create } = setup();
    await create.execute(order);

    expect(await create.execute({ ...order, quantity: 1 })).toEqual(
      err(TransactionError.idempotencyConflict()),
    );
  });

  it('refuses a repeated key with another shipping address', async () => {
    const { create } = setup();
    await create.execute(order);
    const moved = { ...order.shippingAddress, address: 'Carrera 8 # 10-20' };

    expect(await create.execute({ ...order, shippingAddress: moved })).toEqual(
      err(TransactionError.idempotencyConflict()),
    );
  });

  it('fails for an unknown product or customer without reserving or charging', async () => {
    const { create, provider, stock } = setup();
    const unknown = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d';

    expect(await create.execute({ ...order, productId: unknown })).toEqual(
      err(TransactionError.unknownProduct(unknown)),
    );
    expect(await create.execute({ ...order, customerId: unknown })).toEqual(
      err(TransactionError.unknownCustomer(unknown)),
    );
    expect(provider.charge).not.toHaveBeenCalled();
    expect(await stock()).toBe(6);
  });

  it('fails with insufficient_stock, saving and charging nothing', async () => {
    const { create, provider, transactions } = setup();

    expect(await create.execute({ ...order, quantity: 7 })).toEqual(
      err(ProductError.insufficientStock(bunny.id, 6)),
    );
    expect((await transactions.findByIdempotencyKey(order.idempotencyKey))._unsafeUnwrap()).toBe(
      undefined,
    );
    expect(provider.charge).not.toHaveBeenCalled();
  });

  it('releases the stock and charges nothing when saving fails', async () => {
    const { create, provider, transactions, stock } = setup();
    const failure = TransactionError.unavailable(new Error('table unreachable'));
    jest.spyOn(transactions, 'save').mockReturnValue(errAsync(failure));

    expect(await create.execute(order)).toEqual(err(failure));
    expect(provider.charge).not.toHaveBeenCalled();
    expect(await stock()).toBe(6);
  });

  it('settles ERROR and releases the stock when the provider refuses the charge', async () => {
    const { create, provider, stock } = setup();
    provider.charge.mockReturnValue(errAsync(CheckoutError.chargeRefused(new Error('422'))));

    const { transaction } = (await create.execute(order))._unsafeUnwrap();

    expect(transaction).toMatchObject({ status: 'ERROR', deliveryId: null });
    expect(await stock()).toBe(6);
  });

  it('stays PENDING without a provider id when the charge has no clear answer', async () => {
    const { create, provider, stock } = setup();
    provider.charge.mockReturnValue(
      errAsync(CheckoutError.providerUnavailable(new Error('timeout'))),
    );

    const { transaction } = (await create.execute(order))._unsafeUnwrap();

    expect(transaction).toMatchObject({ status: 'PENDING', providerTransactionId: null });
    expect(await stock()).toBe(4);
  });
});

describe('GetTransaction', () => {
  it('fails with transaction_not_found for an unknown id', async () => {
    expect(await setup().get.execute('unknown')).toEqual(err(TransactionError.notFound('unknown')));
  });

  it('settles an approval: delivery with the address, stock kept, never asked again', async () => {
    const { get, place, provider, deliveries, readsAs, stock } = setup();
    const placed = await place();
    readsAs('APPROVED');

    const approved = (await get.execute(placed.id))._unsafeUnwrap();
    const again = (await get.execute(placed.id))._unsafeUnwrap();

    expect(provider.findTransaction).toHaveBeenCalledTimes(1);
    expect(provider.findTransaction).toHaveBeenCalledWith({ id: 'provider-1' });
    expect(approved.status).toBe('APPROVED');
    expect(again).toEqual(approved);
    expect((await deliveries.findById(approved.deliveryId!))._unsafeUnwrap()).toMatchObject({
      transactionId: placed.id,
      productId: bunny.id,
      quantity: 2,
      customerId: ana.id,
      ...order.shippingAddress,
      addressNotes: '',
      status: 'PREPARING',
    });
    expect(await stock()).toBe(4);
  });

  it('releases the stock on a decline', async () => {
    const { get, place, readsAs, stock } = setup();
    const placed = await place();
    readsAs('DECLINED');

    expect((await get.execute(placed.id))._unsafeUnwrap()).toMatchObject({
      status: 'DECLINED',
      deliveryId: null,
    });
    expect(await stock()).toBe(6);
  });

  it('stays PENDING while the provider is still processing, or when it does not answer', async () => {
    const { get, place, provider } = setup();
    const placed = await place();

    expect((await get.execute(placed.id))._unsafeUnwrap().status).toBe('PENDING');
    provider.findTransaction.mockReturnValue(
      errAsync(CheckoutError.providerUnavailable(new Error('timeout'))),
    );
    expect((await get.execute(placed.id))._unsafeUnwrap()).toEqual(placed);
  });

  describe('a charge whose reply never arrived', () => {
    async function unclear() {
      const context = setup();
      context.provider.charge.mockReturnValue(
        errAsync(CheckoutError.providerUnavailable(new Error('timeout'))),
      );
      return { ...context, placed: await context.place() };
    }

    it('is looked up by reference and settled when the provider has it', async () => {
      const { get, placed, provider, readsAs } = await unclear();
      readsAs('APPROVED');

      expect((await get.execute(placed.id))._unsafeUnwrap().status).toBe('APPROVED');
      expect(provider.findTransaction).toHaveBeenCalledWith({ reference: placed.reference });
    });

    it('stays PENDING for 10 minutes, and settles ERROR once older', async () => {
      const { get, placed, readsAs, stock } = await unclear();
      readsAs(undefined);

      expect((await get.execute(placed.id))._unsafeUnwrap().status).toBe('PENDING');
      // A provider slow to list a new charge must not turn a paid order into "no money was taken".
      jest.spyOn(Date, 'now').mockReturnValue(Date.parse(placed.createdAt) + 2 * 60_000);
      expect((await get.execute(placed.id))._unsafeUnwrap().status).toBe('PENDING');
      expect(UNKNOWN_REFERENCE_GRACE_MS).toBe(10 * 60_000);
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse(placed.createdAt) + UNKNOWN_REFERENCE_GRACE_MS + 1);
      expect((await get.execute(placed.id))._unsafeUnwrap().status).toBe('ERROR');
      expect(await stock()).toBe(6);
    });
  });

  it('settles once when two reads race: one release, one delivery', async () => {
    const declined = setup();
    const first = await declined.place();
    declined.readsAs('DECLINED');
    await Promise.all([declined.get.execute(first.id), declined.get.execute(first.id)]);
    expect(await declined.stock()).toBe(6);

    const approved = setup();
    const second = await approved.place();
    approved.readsAs('APPROVED');
    const [a, b] = await Promise.all([
      approved.get.execute(second.id),
      approved.get.execute(second.id),
    ]);
    expect(a._unsafeUnwrap().deliveryId).toBe(b._unsafeUnwrap().deliveryId);
    expect(await approved.stock()).toBe(4);
  });
});
