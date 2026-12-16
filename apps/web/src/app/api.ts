import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE } from '../shared/config';

/** Base API: each feature adds its endpoints with `api.injectEndpoints`. */
export const api = createApi({
  baseQuery: fetchBaseQuery({ baseUrl: API_BASE }),
  endpoints: () => ({}),
});
