import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type CheckoutIntent = { productId: string; quantity: number };

type CheckoutState = { intent: CheckoutIntent | null };

const initialState: CheckoutState = { intent: null };

// Spec 002 opens the card and delivery modal from `started`.
const checkoutSlice = createSlice({
  name: 'checkout',
  initialState,
  reducers: {
    started(state, action: PayloadAction<CheckoutIntent>) {
      state.intent = action.payload;
    },
  },
});

export const { started } = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
