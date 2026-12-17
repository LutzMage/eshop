import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Product } from './catalogApi';

type CatalogState = {
  selectedProductId: string | null;
  quantity: number;
  /** The product `quantity` was picked for; any other product starts at 1. */
  quantityProductId: string | null;
};

type Featured = Pick<Product, 'id' | 'stock'>;

const initialState: CatalogState = {
  selectedProductId: null,
  quantity: 1,
  quantityProductId: null,
};

/** The featured product's quantity: 1 unless it was picked for it, never above its stock (0 when sold out). */
export const selectQuantity = (catalog: CatalogState, product: Featured): number =>
  // The reducers keep `quantity` at 1 or more, so the stock is the only bound left to apply.
  Math.min(product.stock, catalog.quantityProductId === product.id ? catalog.quantity : 1);

const catalogSlice = createSlice({
  name: 'catalog',
  initialState,
  reducers: {
    productSelected(state, action: PayloadAction<string>) {
      state.selectedProductId = action.payload;
      state.quantity = 1;
    },
    /** Payload: the featured product, whose stock is the most that can be bought. */
    quantityIncremented(state, { payload }: PayloadAction<Featured>) {
      state.quantity = Math.max(1, Math.min(selectQuantity(state, payload) + 1, payload.stock));
      state.quantityProductId = payload.id;
    },
    quantityDecremented(state, { payload }: PayloadAction<Featured>) {
      state.quantity = Math.max(1, selectQuantity(state, payload) - 1);
      state.quantityProductId = payload.id;
    },
  },
});

export const { productSelected, quantityIncremented, quantityDecremented } = catalogSlice.actions;
export const catalogReducer = catalogSlice.reducer;

/** The chosen product, else the first one in stock, else the first one. */
export const selectFeaturedProduct = (
  products: readonly Product[],
  selectedProductId: string | null,
): Product | undefined =>
  products.find((p) => p.id === selectedProductId) ??
  products.find((p) => p.stock > 0) ??
  products[0];
