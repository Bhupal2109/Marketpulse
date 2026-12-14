const defaultApiBaseUrl = 'http://localhost:3000/api';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || defaultApiBaseUrl
).replace(/\/+$/, '');
