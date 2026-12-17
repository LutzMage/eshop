import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE } from '../shared/config';

/** Base API: each feature adds its endpoints with `api.injectEndpoints`. */
export const api = createApi({
  // Absolute on the page's own origin: same requests in the browser, and valid for Node's
  // `Request` in tests (RTK Query builds one before calling fetch).
  baseQuery: fetchBaseQuery({ baseUrl: `${window.location.origin}${API_BASE}` }),
  // Products: fresh stock after a purchase. CheckoutSettings: fresh acceptance tokens for each charge.
  tagTypes: ['Products', 'CheckoutSettings'],
  endpoints: () => ({}),
});
