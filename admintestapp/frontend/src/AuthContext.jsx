import React, { createContext, useState, useEffect, useRef } from 'react';

// Environment variables
const KEYCLOAK_URL = import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8080';
const KEYCLOAK_REALM = import.meta.env.VITE_KEYCLOAK_REALM || 'test-realm';
const KEYCLOAK_CLIENT_ID = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'admin-test-client';
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5004';

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    isInitialized: false,
    isAuthenticated: false,
    user: null,
    loading: true,
    token: null // Add token to state for iframe mode
  });
  const initStarted = useRef(false);

  useEffect(() => {
    // Prevent double initialization in React strict mode
    if (initStarted.current) {
      return;
    }
    initStarted.current = true;

    // Check for OAuth callback with state verification
    const urlParams = new URLSearchParams(window.location.search);
    const state = urlParams.get('state');
    const authSuccess = urlParams.get('auth');
    
    if (state) {
      // Verify state parameter
      const storedState = sessionStorage.getItem('oauth_state');
      if (state !== storedState) {
        console.error('OAuth state mismatch');
        window.location.href = '/login?error=state_mismatch';
        return;
      }
      // Clear stored state
      sessionStorage.removeItem('oauth_state');
    }

    // Clean URL if it has OAuth parameters
    if (state || authSuccess) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      // First check if there's a crossAppToken in URL parameters
      const urlParams = new URLSearchParams(window.location.search);
      const crossAppToken = urlParams.get('crossAppToken');
      
      if (crossAppToken) {
        console.log('Found crossAppToken in URL, attempting verification...');
        // Verify the cross-app token with the backend
        try {
          const verifyResponse = await fetch(`${BACKEND_URL}/api/auth/cross-app-verify`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ token: crossAppToken })
          });

          if (verifyResponse.ok) {
            const verifyData = await verifyResponse.json();
            console.log('Cross-app token verification successful:', verifyData);
            
            // Store the admin token in localStorage for future use
            localStorage.setItem('admin_auth_token', verifyData.token);
            
            // Store the token for iframe mode and set authenticated state
            setAuth({
              isInitialized: true,
              isAuthenticated: true,
              user: {
                ...verifyData.user,
                realm_access: { roles: ['admin'] } // Ensure admin role for cross-app users
              },
              loading: false,
              token: verifyData.token
            });
            
            // Remove the token from URL to clean it up
            const newUrl = new URL(window.location);
            newUrl.searchParams.delete('crossAppToken');
            window.history.replaceState({}, '', newUrl);
            return; // Exit early since we're authenticated via cross-app token
          } else {
            const errorText = await verifyResponse.text();
            console.error('Cross-app token verification failed:', verifyResponse.status, errorText);
          }
        } catch (error) {
          console.error('Cross-app token verification error:', error);
        }
      }

      // Check if we have a stored admin token
      const storedToken = localStorage.getItem('admin_auth_token');
      if (storedToken) {
        // Try to use the stored token
        try {
          const response = await fetch(`${BACKEND_URL}/auth/me`, {
            method: 'GET',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${storedToken}`
            }
          });

          if (response.ok) {
            const data = await response.json();
            console.log('Stored token verification successful:', data);
            setAuth({
              isInitialized: true,
              isAuthenticated: true,
              user: {
                ...data.user,
                realm_access: { roles: data.roles || ['admin'] }
              },
              loading: false,
              token: storedToken
            });
            return;
          } else {
            // Token is invalid, remove it
            localStorage.removeItem('admin_auth_token');
          }
        } catch (error) {
          console.error('Stored token verification failed:', error);
          localStorage.removeItem('admin_auth_token');
        }
      }

      // Check authentication status via /auth/me endpoint
      // This will check for HttpOnly session cookie
      const response = await fetch(`${BACKEND_URL}/auth/me`, {
        method: 'GET',
        credentials: 'include', // Include cookies
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        console.log('Auth check successful:', data);
        setAuth({
          isInitialized: true,
          isAuthenticated: true,
          user: {
            ...data.user,
            realm_access: { roles: data.roles || ['admin'] } // Ensure roles are available
          },
          loading: false,
          token: null // No token needed for cookie-based auth
        });
      } else {
        // Not authenticated
        setAuth({
          isInitialized: true,
          isAuthenticated: false,
          user: null,
          loading: false,
          token: null
        });
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      setAuth({
        isInitialized: true,
        isAuthenticated: false,
        user: null,
        loading: false,
        token: null
      });
    }
  };

  const loginWithSocial = (provider) => {
    // Generate state for security
    const state = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    
    // Store state in sessionStorage for verification
    sessionStorage.setItem('oauth_state', state);
    
    // Redirect directly to Keycloak's authentication with identity provider hint
    if (provider === 'google') {
      const keycloakAuthUrl = `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/auth` +
        `?client_id=${KEYCLOAK_CLIENT_ID}` +
        `&redirect_uri=${encodeURIComponent(`${BACKEND_URL}/auth/callback`)}` +
        `&response_type=code` +
        `&scope=openid%20profile%20email` +
        `&state=${state}` +
        `&kc_idp_hint=google`;
      
      window.location.href = keycloakAuthUrl;
    } else if (provider === 'facebook') {
      const keycloakAuthUrl = `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/auth` +
        `?client_id=${KEYCLOAK_CLIENT_ID}` +
        `&redirect_uri=${encodeURIComponent(`${BACKEND_URL}/auth/callback`)}` +
        `&response_type=code` +
        `&scope=openid%20profile%20email` +
        `&state=${state}` +
        `&kc_idp_hint=facebook`;
      
      window.location.href = keycloakAuthUrl;
    } else {
      // Fallback to backend endpoint for other providers or demo mode
      const isDemoMode = true; // Set to false when Keycloak is properly configured
      
      if (isDemoMode) {
        window.location.href = `${BACKEND_URL}/auth/demo-${provider}`;
      } else {
        // Redirect to backend social login endpoint
        window.location.href = `${BACKEND_URL}/auth/${provider}`;
      }
    }
  };

  const loginWithCredentials = async (username, password) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Login failed');
      }

      // Store token directly from login response if provided
      if (data.token) {
        localStorage.setItem('admin_auth_token', data.token);
      }

      // Refresh auth status after successful login
      await checkAuthStatus();
      return { success: true };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: error.message };
    }
  };

  const logout = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      // Clear stored token
      localStorage.removeItem('admin_auth_token');

      // Always clear auth state regardless of response
      setAuth({
        isInitialized: true,
        isAuthenticated: false,
        user: null,
        loading: false,
        token: null
      });

      // Always redirect to custom login page instead of Keycloak
      window.location.href = '/login';
    } catch (error) {
      console.error('Logout error:', error);
      
      // Clear stored token on error
      localStorage.removeItem('admin_auth_token');
      
      // Force logout on error
      setAuth({
        isInitialized: true,
        isAuthenticated: false,
        user: null,
        loading: false,
        token: null
      });
      window.location.href = '/login';
    }
  };

  // Helper function to make authenticated API calls
  const apiCall = async (url, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    // If we have a token (iframe mode), use Bearer authentication
    if (auth.token) {
      headers.Authorization = `Bearer ${auth.token}`;
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include' // Always include cookies
      });

      if (response.status === 401) {
        // Session expired, clear token and redirect to login
        localStorage.removeItem('admin_auth_token');
        setAuth({
          isInitialized: true,
          isAuthenticated: false,
          user: null,
          loading: false,
          token: null
        });
        window.location.href = '/login';
        throw new Error('Session expired');
      }

      return response;
    } catch (error) {
      console.error('API call failed:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ 
      ...auth, 
      loginWithSocial, 
      loginWithCredentials,
      logout, 
      apiCall,
      checkAuthStatus
    }}>
      {children}
    </AuthContext.Provider>
  );
}
