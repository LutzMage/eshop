import { deliveryRepositoryContract } from '../../../test/contracts/delivery-repository.contract.js';
import { InMemoryDeliveryRepository } from './in-memory-delivery-repository.js';

deliveryRepositoryContract(
  'InMemoryDeliveryRepository',
  async () => new InMemoryDeliveryRepository(),
);
