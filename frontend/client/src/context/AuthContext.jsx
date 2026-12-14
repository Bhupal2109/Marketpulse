import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ApiError, AUTH_UNAUTHORIZED_EVENT } from '../services/api.js';
import {
  getProfile,
  login as loginRequest,
  register as registerRequest,
} from '../services/authService.js';
import {
  clearAccessToken,
  getAccessToken,
  storeAccessToken,
} from '../services/authStorage.js';

const AuthContext = createContext(null);

function readProfile(response) {
  const user = response?.data?.user;
  if (!user
      || typeof user._id !== 'string'
      || typeof user.name !== 'string'
      || typeof user.email !== 'string'
      || typeof user.role !== 'string') {
    throw new ApiError('The profile response did not contain a valid user.', 502);
  }
  return user;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const restorePromiseRef = useRef(null);
  const sessionOperationRef = useRef(0);
  const unauthorizedHandledRef = useRef(false);

  const handleUnauthorized = useCallback(() => {
    if (unauthorizedHandledRef.current) return;
    unauthorizedHandledRef.current = true;
    sessionOperationRef.current += 1;
    clearAccessToken();
    setUser(null);
    setSessionError('');
    setLoading(false);
  }, []);

  useEffect(() => {
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [handleUnauthorized]);

  const restoreSession = useCallback(() => {
    if (restorePromiseRef.current) return restorePromiseRef.current;

    let token;
    try {
      token = getAccessToken();
    } catch {
      setUser(null);
      setSessionError('Browser session storage is unavailable. Check your browser settings and try again.');
      setLoading(false);
      return Promise.resolve(null);
    }

    if (!token) {
      setUser(null);
      setSessionError('');
      setLoading(false);
      return Promise.resolve(null);
    }

    const operationId = sessionOperationRef.current;
    setLoading(true);
    setSessionError('');

    let pending;
    pending = (async () => {
      try {
        const response = await getProfile(token);
        if (sessionOperationRef.current !== operationId || getAccessToken() !== token) return null;

        const restoredUser = readProfile(response);
        setUser(restoredUser);
        setSessionError('');
        unauthorizedHandledRef.current = false;
        return restoredUser;
      } catch (error) {
        if (sessionOperationRef.current !== operationId || getAccessToken() !== token) return null;

        if (error instanceof ApiError && error.status === 401) {
          handleUnauthorized();
        } else {
          setUser(null);
          setSessionError('Unable to verify your session. Check your connection and try again.');
        }
        return null;
      } finally {
        if (sessionOperationRef.current === operationId) setLoading(false);
        if (restorePromiseRef.current === pending) restorePromiseRef.current = null;
      }
    })();

    restorePromiseRef.current = pending;
    return pending;
  }, [handleUnauthorized]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const login = useCallback(async (credentials) => {
    const operationId = sessionOperationRef.current + 1;
    sessionOperationRef.current = operationId;
    setSessionError('');

    let token;
    let tokenStored = false;
    try {
      const response = await loginRequest(credentials);
      if (sessionOperationRef.current !== operationId) return null;
      token = response?.data?.token;
      if (typeof token !== 'string' || !token) {
        throw new ApiError('The sign-in response did not include an access token.', 502);
      }

      try {
        storeAccessToken(token);
      } catch {
        throw new ApiError('Unable to save your sign-in session in this browser.', 0);
      }
      tokenStored = true;
      unauthorizedHandledRef.current = false;

      const profileResponse = await getProfile(token);
      if (sessionOperationRef.current !== operationId || getAccessToken() !== token) return null;

      const authenticatedUser = readProfile(profileResponse);
      setUser(authenticatedUser);
      setSessionError('');
      return authenticatedUser;
    } catch (error) {
      if (sessionOperationRef.current === operationId && tokenStored) {
        if (error instanceof ApiError && error.status === 401) {
          handleUnauthorized();
        } else {
          setUser(null);
          setSessionError('Unable to load your profile. Check your connection and try again.');
        }
      }
      throw error;
    }
  }, [handleUnauthorized]);

  const register = useCallback((details) => registerRequest(details), []);

  const logout = useCallback(() => {
    sessionOperationRef.current += 1;
    restorePromiseRef.current = null;
    unauthorizedHandledRef.current = true;
    clearAccessToken();
    setUser(null);
    setSessionError('');
    setLoading(false);
  }, []);

  const value = useMemo(() => ({
    user,
    isAuthenticated: user !== null,
    loading,
    sessionError,
    login,
    register,
    logout,
    restoreSession,
  }), [user, loading, sessionError, login, register, logout, restoreSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
