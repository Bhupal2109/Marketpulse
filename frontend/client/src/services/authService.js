import { apiRequest } from './api.js';

export function login(credentials) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: credentials,
    skipAuth: true,
  });
}

export function register(details) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: details,
    skipAuth: true,
  });
}

export function getProfile(token) {
  return apiRequest('/users/profile', { token });
}
