import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type CheckoutStep = 'product' | 'card' | 'delivery' | 'summary' | 'payment';
export type CheckoutIntent = { productId: string; quantity: number };

/** What the payments provider returns for a card. The number and CVC never reach the store. */
export type SavedCard = { token: string; brand: 'VISA' | 'MASTERCARD'; lastFour: string };

export type DeliveryDetails = {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  /** Apartment or notes; empty when left blank. */
  addressNotes: string;
  city: string;
  department: string;
};

/** The order being paid: its key sends it once; its transaction id is known once it's placed. */
export type Payment = { idempotencyKey: string; transactionId: string | null };

export type CheckoutState = {
  step: CheckoutStep;
  intent: CheckoutIntent | null;
  card: SavedCard | null;
  delivery: DeliveryDetails | null;
  customerId: string | null;
  payment: Payment | null;
};

export const initialCheckout: CheckoutState = {
  step: 'product',
  intent: null,
  card: null,
  delivery: null,
  customerId: null,
  payment: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckout,
  reducers: {
    started: (_state, action: PayloadAction<CheckoutIntent>) => ({
      ...initialCheckout,
      step: 'card',
      intent: action.payload,
    }),
    cardSaved(state, action: PayloadAction<SavedCard>) {
      if (!state.intent) return;
      state.card = action.payload;
      state.step = 'delivery';
    },
    /** A different card is entered on the card step, whichever step this came from. */
    cardCleared(state) {
      if (!state.intent || state.step === 'payment') return;
      state.card = null;
      state.step = 'card';
    },
    /** The delivery fields as typed, so a refresh or "1 Card" keeps them before Continue. */
    deliveryDrafted(state, action: PayloadAction<DeliveryDetails>) {
      if (state.step === 'delivery') state.delivery = action.payload;
    },
    deliverySaved(state, action: PayloadAction<{ delivery: DeliveryDetails; customerId: string }>) {
      if (state.step !== 'delivery' || !state.card) return;
      state.delivery = action.payload.delivery;
      state.customerId = action.payload.customerId;
      state.step = 'summary';
    },
    // A payment in progress is never left for an earlier step: only "Try another card" goes back.
    backToCard(state) {
      if (state.intent && state.step !== 'payment') state.step = 'card';
    },
    backToDelivery(state) {
      if (state.card && state.step !== 'payment') state.step = 'delivery';
    },
    /** Pay with both documents accepted: once, from a complete summary. */
    paymentStarted(state, action: PayloadAction<{ idempotencyKey: string }>) {
      if (state.step !== 'summary' || !state.card || !state.delivery || !state.customerId) return;
      state.payment = { idempotencyKey: action.payload.idempotencyKey, transactionId: null };
      state.step = 'payment';
    },
    orderPlaced(state, action: PayloadAction<{ transactionId: string }>) {
      if (state.step === 'payment' && state.payment) {
        state.payment.transactionId = action.payload.transactionId;
      }
    },
    /** The card token isn't needed once paid, so it isn't kept. */
    paymentApproved(state) {
      if (state.step === 'payment') state.card = null;
    },
    /** After a failed payment: a new card, keeping the delivery details and customer. */
    anotherCardChosen(state) {
      if (state.step !== 'payment') return;
      state.step = 'card';
      state.card = null;
      state.payment = null;
    },
    /** "Close checkout" and "Back to the shop". */
    closed: () => initialCheckout,
  },
});

export const {
  started,
  cardSaved,
  cardCleared,
  deliveryDrafted,
  deliverySaved,
  backToCard,
  backToDelivery,
  paymentStarted,
  orderPlaced,
  paymentApproved,
  anotherCardChosen,
  closed,
} = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
