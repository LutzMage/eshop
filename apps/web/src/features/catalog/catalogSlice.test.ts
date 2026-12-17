import type { Product } from './catalogApi';
import {
  catalogReducer,
  productSelected,
  quantityDecremented,
  quantityIncremented,
  selectFeaturedProduct,
  selectQuantity,
} from './catalogSlice';

const initial = catalogReducer(undefined, { type: 'init' });
const mug = { id: 'mug', stock: 5 };

describe('catalog reducer', () => {
  it('starts with nothing selected and a quantity of 1', () => {
    expect(initial).toEqual({ selectedProductId: null, quantity: 1, quantityProductId: null });
  });

  it('selecting a product resets the quantity to 1', () => {
    const withTwo = catalogReducer(initial, quantityIncremented(mug));
    expect(selectQuantity(withTwo, mug)).toBe(2);
    const selected = catalogReducer(withTwo, productSelected('mug'));
    expect(selected.selectedProductId).toBe('mug');
    expect(selectQuantity(selected, mug)).toBe(1);
  });

  it('never increments past the stock', () => {
    const cat = { id: 'cat', stock: 2 };
    let state = initial;
    for (let i = 0; i < 4; i++) state = catalogReducer(state, quantityIncremented(cat));
    expect(selectQuantity(state, cat)).toBe(2);
  });

  it('never decrements below 1', () => {
    expect(selectQuantity(catalogReducer(initial, quantityDecremented(mug)), mug)).toBe(1);
  });
});

describe('selectQuantity', () => {
  let four = initial;
  for (let i = 0; i < 3; i++) four = catalogReducer(four, quantityIncremented(mug));

  it('keeps the quantity picked for the featured product', () => {
    expect(selectQuantity(four, mug)).toBe(4);
  });

  it('starts at 1 for any other product', () => {
    expect(selectQuantity(four, { id: 'cat', stock: 9 })).toBe(1);
  });

  it('never shows more than the stock left, and steps down from there', () => {
    const fewerLeft = { id: 'mug', stock: 2 };
    expect(selectQuantity(four, fewerLeft)).toBe(2);
    expect(selectQuantity(catalogReducer(four, quantityDecremented(fewerLeft)), fewerLeft)).toBe(1);
  });

  it('is 0 for a sold-out product, whether or not it was picked', () => {
    const soldOut = { id: 'mug', stock: 0 };
    expect(selectQuantity(four, soldOut)).toBe(0);
    expect(selectQuantity(initial, soldOut)).toBe(0);
    expect(selectQuantity(catalogReducer(initial, quantityIncremented(soldOut)), soldOut)).toBe(0);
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
