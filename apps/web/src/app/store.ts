import { configureStore } from '@reduxjs/toolkit';
import { catalogReducer, productSelected } from '../features/catalog/catalogSlice';
import { checkoutReducer, type CheckoutState } from '../features/checkout/checkoutSlice';
import { api } from './api';

// Redux DevTools stay on (RTK's default), so reviewers can watch `checkout/started` on the live app.
export const createStore = (checkout?: CheckoutState) => {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer, catalog: catalogReducer, checkout: checkoutReducer },
    middleware: (getDefault) => getDefault().concat(api.middleware),
    preloadedState: checkout && { checkout },
  });
  // Feature the restored checkout's product, so closing it returns focus to its Pay button.
  if (checkout?.intent) store.dispatch(productSelected(checkout.intent.productId));
  return store;
};

export type AppStore = ReturnType<typeof createStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
