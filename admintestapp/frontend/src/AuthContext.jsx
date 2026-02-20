import React, { createContext, useState, useEffect, useRef } from 'react';
import keycloak from './keycloak';

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    isInitialized: false,
    isAuthenticated: false,
    user: null,
    token: null,
  });
  const initStarted = useRef(false);

  useEffect(() => {
    // Prevent double initialization in React strict mode
    if (initStarted.current) {
      return;
    }
    initStarted.current = true;

    // Check if coming from marketplace app with cross-app token in URL
    const urlParams = new URLSearchParams(window.location.search);
    const crossAppToken = urlParams.get('crossAppToken');

    if (crossAppToken) {
      // Exchange the marketplace token for an admin token via backend
      fetch('http://localhost:5001/api/auth/cross-app-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: crossAppToken }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.token) {
            const decodedToken = JSON.parse(atob(data.token.split('.')[1]));
            setAuth({
              isInitialized: true,
              isAuthenticated: true,
              user: decodedToken,
              token: data.token,
            });
          } else {
            console.error('Cross-app verification failed:', data.error);
            setAuth((prev) => ({ ...prev, isInitialized: true }));
          }
          // Clean the URL - remove crossAppToken parameter
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, '', cleanUrl);
        })
        .catch((error) => {
          console.error('Cross-app verification error:', error);
          setAuth((prev) => ({ ...prev, isInitialized: true }));
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, '', cleanUrl);
        });
      return;
    }

    // Check if user is already logged in via localStorage (hardcoded user)
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (storedToken && storedUser) {
      try {
        const decodedToken = JSON.parse(atob(storedToken.split('.')[1]));
        setAuth({
          isInitialized: true,
          isAuthenticated: true,
          user: decodedToken,
          token: storedToken,
        });
        return;
      } catch (error) {
        console.error('Error parsing stored token:', error);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }

    // Try Keycloak initialization
    keycloak
      .init({
        onLoad: 'check-sso',
        silentCheckSsoRedirectUri: window.location.origin + '/silent-check-sso.html',
        pkceMethod: 'S256'
      })
      .then((authenticated) => {
        setAuth({
          isInitialized: true,
          isAuthenticated: authenticated,
          user: authenticated ? keycloak.tokenParsed : null,
          token: authenticated ? keycloak.token : null,
        });
      })
      .catch(() => {
        setAuth((prev) => ({ ...prev, isInitialized: true }));
      });
  }, []);

  const login = () => {
    keycloak.login();
  };

  const logout = () => {
    // Clear localStorage
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    // Clear auth state
    setAuth({
      isInitialized: true,
      isAuthenticated: false,
      user: null,
      token: null,
    });

    // Logout from Keycloak with redirect
    keycloak.logout({ redirectUri: window.location.origin });
  };

  // Helper function to make authenticated API calls
  const apiCall = async (url, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (auth.token) {
      headers.Authorization = `Bearer ${auth.token}`;
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      if (response.status === 401) {
        // Token expired, try to refresh
        try {
          await keycloak.updateToken(30);
          headers.Authorization = `Bearer ${keycloak.token}`;
          return fetch(url, { ...options, headers });
        } catch (error) {
          keycloak.logout();
          throw new Error('Session expired');
        }
      }

      return response;
    } catch (error) {
      console.error('API call failed:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ ...auth, login, logout, apiCall }}>
      {children}
    </AuthContext.Provider>
  );
}
