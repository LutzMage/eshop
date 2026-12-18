import { transactionRepositoryContract } from '../../../test/contracts/transaction-repository.contract.js';
import { InMemoryDeliveryRepository } from '../../deliveries/infrastructure/in-memory-delivery-repository.js';
import { InMemoryProductRepository } from '../../products/infrastructure/in-memory-product-repository.js';
import { InMemoryTransactionRepository } from './in-memory-transaction-repository.js';

transactionRepositoryContract('InMemoryTransactionRepository', async (seed) => {
  const products = new InMemoryProductRepository(seed);
  const deliveries = new InMemoryDeliveryRepository();
  return {
    transactions: new InMemoryTransactionRepository(products, deliveries),
    products,
    deliveries,
  };
});
