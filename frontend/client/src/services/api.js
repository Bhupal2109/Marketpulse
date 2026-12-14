import { getAccessToken } from './authStorage.js';

const defaultApiBaseUrl = '/api';
export const AUTH_UNAUTHORIZED_EVENT = 'marketpulse:unauthorized';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || defaultApiBaseUrl
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export async function apiRequest(
  path,
  { method = 'GET', body, token, signal, skipAuth = false } = {},
) {
  const headers = { Accept: 'application/json' };
  const accessToken = token ?? (skipAuth ? null : getAccessToken());
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${API_BASE_URL}/${path.replace(/^\/+/, '')}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(signal === undefined ? {} : { signal }),
  });
  const responseText = await response.text();
  let payload = null;

  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new ApiError('The server returned an invalid response.', response.status);
    }
  }

  if (!response.ok) {
    if (response.status === 401 && accessToken && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    }

    throw new ApiError(
      typeof payload?.message === 'string'
        ? payload.message
        : `The request failed with status ${response.status}.`,
      response.status,
      Array.isArray(payload?.errors) ? payload.errors : [],
    );
  }

  return payload;
}
