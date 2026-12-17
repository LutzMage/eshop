import { createStore } from '../../app/store';
import {
  backToCard,
  backToDelivery,
  cardCleared,
  cardSaved,
  checkoutReducer,
  type CheckoutState,
  closed,
  type DeliveryDetails,
  deliveryDrafted,
  deliverySaved,
  initialCheckout,
  paymentRequested,
  started,
} from './checkoutSlice';

const card = { token: 'tok_test_123', brand: 'VISA', lastFour: '4242' } as const;
const delivery: DeliveryDetails = {
  fullName: 'Ana María Rojas',
  email: 'ana.rojas@example.com',
  phone: '3001234567',
  address: 'Carrera 7 # 45-12',
  addressNotes: 'Apto 301',
  city: 'Bogotá',
  department: 'Bogotá D.C.',
};
const atSummary: CheckoutState = {
  step: 'summary',
  intent: { productId: 'kurama', quantity: 1 },
  card,
  delivery,
  customerId: 'c1',
};

describe('checkout slice', () => {
  it('starts on the product page with nothing chosen', () => {
    expect(createStore().getState().checkout).toEqual(initialCheckout);
    expect(initialCheckout).toEqual({
      step: 'product',
      intent: null,
      card: null,
      delivery: null,
      customerId: null,
    });
  });

  it('records the product and quantity on checkout/started and opens the card step', () => {
    const store = createStore();
    const action = started({ productId: 'kurama', quantity: 2 });

    store.dispatch(action);

    expect(action.type).toBe('checkout/started');
    expect(store.getState().checkout).toEqual({
      ...initialCheckout,
      step: 'card',
      intent: { productId: 'kurama', quantity: 2 },
    });
  });

  it('starts over when a new checkout starts', () => {
    const state = checkoutReducer(atSummary, started({ productId: 'bunny', quantity: 3 }));
    expect(state).toEqual({
      ...initialCheckout,
      step: 'card',
      intent: { productId: 'bunny', quantity: 3 },
    });
  });

  it('keeps the tokenized card and moves to delivery', () => {
    const atCard = checkoutReducer(undefined, started({ productId: 'kurama', quantity: 1 }));
    expect(checkoutReducer(atCard, cardSaved(card))).toEqual({
      ...atCard,
      step: 'delivery',
      card,
    });
  });

  it('forgets the card on "Use a different card", staying on the card step', () => {
    const state = checkoutReducer({ ...atSummary, step: 'card' }, cardCleared());
    expect(state).toEqual({ ...atSummary, step: 'card', card: null });
  });

  it('goes back to the card step when the card is cleared from a later step', () => {
    expect(checkoutReducer(atSummary, cardCleared())).toEqual({
      ...atSummary,
      step: 'card',
      card: null,
    });
  });

  it('saves the delivery details only from the delivery step', () => {
    const atCard: CheckoutState = { ...atSummary, step: 'card', delivery: null, customerId: null };
    expect(checkoutReducer(atCard, deliverySaved({ delivery, customerId: 'c1' }))).toBe(atCard);
  });

  it('keeps the delivery details and customer id and moves to the summary', () => {
    const atDelivery: CheckoutState = {
      ...atSummary,
      step: 'delivery',
      delivery: null,
      customerId: null,
    };
    expect(checkoutReducer(atDelivery, deliverySaved({ delivery, customerId: 'c1' }))).toEqual(
      atSummary,
    );
  });

  it('keeps the delivery details as typed, only on the delivery step', () => {
    const atDelivery: CheckoutState = { ...atSummary, step: 'delivery', delivery: null };
    const typed = { ...delivery, phone: '300 123 4567' };
    expect(checkoutReducer(atDelivery, deliveryDrafted(typed))).toEqual({
      ...atDelivery,
      delivery: typed,
    });
    expect(checkoutReducer(atSummary, deliveryDrafted(typed))).toBe(atSummary);
  });

  it('goes back a step keeping everything entered', () => {
    expect(checkoutReducer(atSummary, backToDelivery())).toEqual({
      ...atSummary,
      step: 'delivery',
    });
    expect(checkoutReducer({ ...atSummary, step: 'delivery' }, backToCard())).toEqual({
      ...atSummary,
      step: 'card',
    });
  });

  it('ignores step moves when no checkout is open', () => {
    for (const action of [backToCard(), backToDelivery(), cardSaved(card), cardCleared()]) {
      expect(checkoutReducer(initialCheckout, action)).toBe(initialCheckout);
    }
  });

  it('needs a saved card before the delivery details can move on', () => {
    const atCard: CheckoutState = {
      ...atSummary,
      step: 'card',
      card: null,
      delivery: null,
      customerId: null,
    };
    expect(checkoutReducer(atCard, deliverySaved({ delivery, customerId: 'c1' }))).toBe(atCard);
  });

  it('forgets everything on close', () => {
    expect(checkoutReducer(atSummary, closed())).toEqual(initialCheckout);
  });

  it('records the payment request with both acceptance tokens and changes nothing yet', () => {
    const action = paymentRequested({ acceptanceToken: 'acc', personalDataToken: 'pd' });
    expect(action).toEqual({
      type: 'checkout/paymentRequested',
      payload: { acceptanceToken: 'acc', personalDataToken: 'pd' },
    });
    expect(checkoutReducer(atSummary, action)).toBe(atSummary);
  });
});
