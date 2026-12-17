import { createStore } from '../../app/store';
import { cardSaved, type CheckoutState, closed, initialCheckout, started } from './checkoutSlice';
import { loadProgress, PROGRESS_KEY, saveProgress, saveProgressOnChange } from './progress';

const MINUTE = 60_000;
const now = Date.UTC(2026, 11, 16, 12, 0);
const card = { token: 'tok_test_123', brand: 'VISA', lastFour: '4242' } as const;
const atDelivery: CheckoutState = {
  ...initialCheckout,
  step: 'delivery',
  intent: { productId: 'kurama', quantity: 1 },
  card,
};
const saved = (checkout: unknown, savedAt = now, version = 1) =>
  JSON.stringify({ version, savedAt, checkout });

beforeEach(() => localStorage.clear());

describe('saveProgress', () => {
  it('saves the checkout with a version and the time', () => {
    saveProgress(localStorage, atDelivery, now);
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY)!)).toEqual({
      version: 1,
      savedAt: now,
      checkout: atDelivery,
    });
  });

  it('removes saved progress when the checkout is back on the product page', () => {
    localStorage.setItem(PROGRESS_KEY, saved(atDelivery));
    saveProgress(localStorage, initialCheckout, now);
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it('carries on without saving when the browser refuses storage', () => {
    const refusing = {
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
      removeItem: () => {},
    } as unknown as Storage;
    expect(() => saveProgress(refusing, atDelivery, now)).not.toThrow();
  });
});

describe('loadProgress', () => {
  it('restores progress saved less than 30 minutes ago', () => {
    localStorage.setItem(PROGRESS_KEY, saved(atDelivery, now - 29 * MINUTE));
    expect(loadProgress(localStorage, now)).toEqual(atDelivery);
  });

  it('returns nothing when nothing was saved', () => {
    expect(loadProgress(localStorage, now)).toBeUndefined();
  });

  it.each([
    ['30 minutes old', saved(atDelivery, now - 30 * MINUTE)],
    ['saved in the future', saved(atDelivery, now + MINUTE)],
    ['from another version', saved(atDelivery, now, 2)],
    ['not JSON', '{"version":1,'],
    ['not an object', '42'],
    ['an unknown step', saved({ ...atDelivery, step: 'payment' })],
    ['on the product page', saved(initialCheckout)],
    ['missing the product', saved({ ...atDelivery, intent: null })],
    ['at delivery without a card', saved({ ...atDelivery, card: null })],
    ['at the summary without delivery details', saved({ ...atDelivery, step: 'summary' })],
  ])('discards progress %s and removes it', (_case, value) => {
    localStorage.setItem(PROGRESS_KEY, value);
    expect(loadProgress(localStorage, now)).toBeUndefined();
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it('returns nothing when the browser refuses storage', () => {
    const refusing = {
      getItem: () => {
        throw new DOMException('Access denied', 'SecurityError');
      },
    } as unknown as Storage;
    expect(loadProgress(refusing, now)).toBeUndefined();
  });
});

describe('saveProgressOnChange', () => {
  it('saves only the checkout slice whenever it changes, and clears it on close', () => {
    const store = createStore();
    saveProgressOnChange(store, localStorage, () => now);

    store.dispatch(started({ productId: 'kurama', quantity: 1 }));
    store.dispatch(cardSaved(card));
    const value = JSON.parse(localStorage.getItem(PROGRESS_KEY)!);
    expect(value).toEqual({ version: 1, savedAt: now, checkout: atDelivery });
    expect(Object.keys(value)).not.toContain('catalog');

    store.dispatch(closed());
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it("doesn't write when other parts of the store change", () => {
    const store = createStore(atDelivery);
    const setItem = jest.spyOn(Storage.prototype, 'setItem');
    saveProgressOnChange(store, localStorage, () => now);

    store.dispatch({ type: 'catalog/productSelected', payload: 'bunny' });

    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('starts the store from restored progress', () => {
    localStorage.setItem(PROGRESS_KEY, saved(atDelivery));
    expect(createStore(loadProgress(localStorage, now)).getState().checkout).toEqual(atDelivery);
  });
});
