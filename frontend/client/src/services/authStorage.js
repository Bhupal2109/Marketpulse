const ACCESS_TOKEN_KEY = 'marketpulse_access_token';

export function getAccessToken() {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function storeAccessToken(token) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new TypeError('A non-empty access token is required.');
  }
  sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}
