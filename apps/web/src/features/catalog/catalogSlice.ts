import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Product } from './catalogApi';

type CatalogState = { selectedProductId: string | null; quantity: number };

const initialState: CatalogState = { selectedProductId: null, quantity: 1 };

const catalogSlice = createSlice({
  name: 'catalog',
  initialState,
  reducers: {
    productSelected(state, action: PayloadAction<string>) {
      state.selectedProductId = action.payload;
      state.quantity = 1;
    },
    /** Payload: the featured product's stock, the most that can be bought. */
    quantityIncremented(state, action: PayloadAction<number>) {
      state.quantity = Math.max(1, Math.min(state.quantity + 1, action.payload));
    },
    quantityDecremented(state) {
      state.quantity = Math.max(1, state.quantity - 1);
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
