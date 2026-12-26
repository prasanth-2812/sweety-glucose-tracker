import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setAuthToken, setUnauthorizedHandler } from '../services/api';
import { loginUser } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // JWT is intentionally held in React memory only (never localStorage).
  // Refreshing the browser clears this state and requires logging in again.
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [sessionMessage, setSessionMessage] = useState('');

  const clearSession = useCallback((message = '') => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setSessionMessage(message);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession('Your session has expired. Please log in again.');
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    setAuthToken(data.token);
    setToken(data.token);
    setUser(data.user);
    setSessionMessage('');
    return data;
  }, []);

  const logout = useCallback(() => {
    clearSession('');
  }, [clearSession]);

  const clearSessionMessage = useCallback(() => {
    setSessionMessage('');
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      sessionMessage,
      login,
      logout,
      clearSessionMessage,
    }),
    [token, user, sessionMessage, login, logout, clearSessionMessage]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
