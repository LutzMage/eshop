import type { Product } from './catalogApi';
import {
  catalogReducer,
  productSelected,
  quantityDecremented,
  quantityIncremented,
  selectFeaturedProduct,
} from './catalogSlice';

const initial = catalogReducer(undefined, { type: 'init' });

describe('catalog reducer', () => {
  it('starts with nothing selected and a quantity of 1', () => {
    expect(initial).toEqual({ selectedProductId: null, quantity: 1 });
  });

  it('selecting a product resets the quantity to 1', () => {
    const withTwo = catalogReducer(initial, quantityIncremented(5));
    expect(withTwo.quantity).toBe(2);
    expect(catalogReducer(withTwo, productSelected('p2'))).toEqual({
      selectedProductId: 'p2',
      quantity: 1,
    });
  });

  it('never increments past the stock', () => {
    let state = initial;
    for (let i = 0; i < 4; i++) state = catalogReducer(state, quantityIncremented(2));
    expect(state.quantity).toBe(2);
    expect(catalogReducer(initial, quantityIncremented(0)).quantity).toBe(1);
  });

  it('never decrements below 1', () => {
    expect(catalogReducer(initial, quantityDecremented()).quantity).toBe(1);
  });
});

describe('selectFeaturedProduct', () => {
  const product = (id: string, stock: number) => ({ id, stock }) as Product;
  const soldOut = product('sold-out', 0);
  const inStock = product('in-stock', 3);

  it('returns the selected product, even when it is sold out', () => {
    expect(selectFeaturedProduct([inStock, soldOut], 'sold-out')).toBe(soldOut);
  });

  it('falls back to the first product in stock', () => {
    expect(selectFeaturedProduct([soldOut, inStock], null)).toBe(inStock);
    expect(selectFeaturedProduct([soldOut, inStock], 'gone-from-catalog')).toBe(inStock);
  });

  it('falls back to the first product when nothing is in stock, and to none when empty', () => {
    expect(selectFeaturedProduct([soldOut], null)).toBe(soldOut);
    expect(selectFeaturedProduct([], null)).toBeUndefined();
  });
});
