import { deliveryRepositoryContract } from '../../../test/contracts/delivery-repository.contract.js';
import { InMemoryDeliveryRepository } from './in-memory-delivery-repository.js';

deliveryRepositoryContract('InMemoryDeliveryRepository', async (deliveries) => {
  const repository = new InMemoryDeliveryRepository();
  deliveries.forEach((delivery) => repository.add(delivery));
  return repository;
});
