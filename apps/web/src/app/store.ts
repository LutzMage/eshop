import { configureStore } from '@reduxjs/toolkit';
import { checkoutReducer } from '../features/checkout/checkoutSlice';
import { api } from './api';

// Redux DevTools stay on (RTK's default), so reviewers can watch `checkout/started` on the live app.
export const createStore = () =>
  configureStore({
    reducer: { [api.reducerPath]: api.reducer, checkout: checkoutReducer },
    middleware: (getDefault) => getDefault().concat(api.middleware),
  });

export const store = createStore();

export type AppStore = ReturnType<typeof createStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
