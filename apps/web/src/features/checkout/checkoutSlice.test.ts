import { createStore } from '../../app/store';
import { started } from './checkoutSlice';

describe('checkout slice', () => {
  it('starts with no purchase intent', () => {
    expect(createStore().getState().checkout.intent).toBeNull();
  });

  it('records the product and quantity on checkout/started', () => {
    const store = createStore();
    const action = started({ productId: 'moon-mug-id', quantity: 2 });

    store.dispatch(action);

    expect(action.type).toBe('checkout/started');
    expect(store.getState().checkout.intent).toEqual({ productId: 'moon-mug-id', quantity: 2 });
  });
});
