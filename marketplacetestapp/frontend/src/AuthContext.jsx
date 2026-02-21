import React, { createContext, useState, useEffect, useRef } from 'react';

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    isInitialized: false,
    isAuthenticated: false,
    user: null,
    roles: [],
    loading: true,
    token: null // Add token to state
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
      console.log('Checking auth status...');
      
      // First try to get token from localStorage
      let storedToken = localStorage.getItem('marketplace_auth_token');
      
      // Check authentication status via /auth/me endpoint
      // This will check for HttpOnly session cookie
      const response = await fetch('http://localhost:5003/auth/me', {
        method: 'GET',
        credentials: 'include', // Include cookies
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      console.log('Auth response status:', response.status);
      console.log('Auth response headers:', Object.fromEntries(response.headers.entries()));

      if (response.ok) {
        const data = await response.json();
        console.log('Auth success, user data:', data);
        
        // Use stored token or fetch from server if not available
        let token = storedToken;
        if (!token) {
          try {
            const tokenResponse = await fetch('http://localhost:5003/auth/token', {
              method: 'GET',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json'
              }
            });
            
            if (tokenResponse.ok) {
              const tokenData = await tokenResponse.json();
              token = tokenData.token;
              // Store token in localStorage for future use
              localStorage.setItem('marketplace_auth_token', token);
            }
          } catch (tokenError) {
            console.error('Failed to fetch session token:', tokenError);
          }
        }
        
        setAuth(prevAuth => ({
          ...prevAuth,
          isInitialized: true,
          isAuthenticated: true,
          user: data.user,
          roles: data.roles || ['marketplace_user'], // Store the roles array with fallback
          loading: false,
          token: token
        }));
      } else {
        // Not authenticated - this is expected when not logged in
        console.log('Not authenticated (expected when not logged in)');
        const errorText = await response.text();
        console.log('Auth error response:', errorText);
        
        // Clear stored token
        localStorage.removeItem('marketplace_auth_token');
        
        setAuth(prevAuth => ({
          ...prevAuth,
          isInitialized: true,
          isAuthenticated: false,
          user: null,
          roles: [],
          loading: false,
          token: null
        }));
      }
    } catch (error) {
      console.error('Auth check failed with network error:', error);
      
      // Clear stored token on error
      localStorage.removeItem('marketplace_auth_token');
      
      setAuth(prevAuth => ({
        ...prevAuth,
        isInitialized: true,
        isAuthenticated: false,
        user: null,
        roles: [],
        loading: false,
        token: null
      }));
    }
  };

  const loginWithSocial = (provider) => {
    // Generate state for security
    const state = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    
    // Store state in sessionStorage for verification
    sessionStorage.setItem('oauth_state', state);
    
    // Redirect directly to Keycloak's authentication with identity provider hint
    if (provider === 'google') {
      const keycloakAuthUrl = `http://localhost:8080/realms/test-realm/protocol/openid-connect/auth` +
        `?client_id=marketplace-test-client` +
        `&redirect_uri=${encodeURIComponent('http://localhost:5003/auth/callback')}` +
        `&response_type=code` +
        `&scope=openid%20profile%20email` +
        `&state=${state}` +
        `&kc_idp_hint=google`;
      
      window.location.href = keycloakAuthUrl;
    } else if (provider === 'facebook') {
      const keycloakAuthUrl = `http://localhost:8080/realms/test-realm/protocol/openid-connect/auth` +
        `?client_id=marketplace-test-client` +
        `&redirect_uri=${encodeURIComponent('http://localhost:5003/auth/callback')}` +
        `&response_type=code` +
        `&scope=openid%20profile%20email` +
        `&state=${state}` +
        `&kc_idp_hint=facebook`;
      
      window.location.href = keycloakAuthUrl;
    } else {
      // Fallback to backend endpoint for other providers
      window.location.href = `http://localhost:5003/auth/${provider}`;
    }
  };

  const loginWithCredentials = async (username, password) => {
    try {
      const response = await fetch('http://localhost:5003/api/auth/login', {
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
        localStorage.setItem('marketplace_auth_token', data.token);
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
      const response = await fetch('http://localhost:5003/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      // Clear stored token
      localStorage.removeItem('marketplace_auth_token');

      // Always clear auth state regardless of response
      setAuth({
        isInitialized: true,
        isAuthenticated: false,
        user: null,
        roles: [],
        loading: false,
        token: null
      });

      // Always redirect to custom login page instead of Keycloak
      window.location.href = '/login';
    } catch (error) {
      console.error('Logout error:', error);
      
      // Clear stored token on error
      localStorage.removeItem('marketplace_auth_token');
      
      // Force logout on error
      setAuth({
        isInitialized: true,
        isAuthenticated: false,
        user: null,
        roles: [],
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

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include' // Always include cookies
      });

      if (response.status === 401) {
        // Session expired, clear token and redirect to login
        localStorage.removeItem('marketplace_auth_token');
        setAuth({
          isInitialized: true,
          isAuthenticated: false,
          user: null,
          roles: [],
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
