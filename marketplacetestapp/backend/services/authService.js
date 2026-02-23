import jwt from 'jsonwebtoken';
import axios from 'axios';
import jwksRsa from 'jwks-rsa';

const KEYCLOAK_URL = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const REALM = process.env.REALM || 'test-realm';
const CLIENT_ID = process.env.CLIENT_ID || 'marketplace-test-client';
const CLIENT_SECRET = process.env.CLIENT_SECRET || 'your-client-secret';
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';

// JWKS client for Keycloak token verification using jwks-rsa
const jwksClient = jwksRsa({
  jwksUri: `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/certs`,
  cache: true,
  cacheMaxAge: 3600000, // 1 hour
  rateLimit: true,
  jwksRequestsPerMinute: 10
});

class AuthService {
  // Exchange authorization code for tokens
  async exchangeCodeForTokens(code, redirectUri) {
    try {
      console.log('Exchanging code for tokens:', { 
        code: code.substring(0, 10) + '...', 
        redirectUri,
        clientId: CLIENT_ID,
        keycloakUrl: KEYCLOAK_URL,
        realm: REALM
      });

      const tokenEndpoint = `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`;
      console.log('Token endpoint:', tokenEndpoint);

      const response = await axios.post(
        tokenEndpoint,
        new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          code,
          redirect_uri: redirectUri
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );
      
      console.log('Token exchange successful');
      return response.data;
    } catch (error) {
      console.error('Token exchange failed:', {
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        message: error.message
      });
      throw new Error(`Failed to exchange authorization code for tokens: ${error.response?.data?.error_description || error.message}`);
    }
  }

  // Verify JWT token using Keycloak JWKS
  async verifyKeycloakToken(token) {
    try {
      const decoded = jwt.decode(token, { complete: true });
      if (!decoded) {
        throw new Error('Invalid token format');
      }

      // Get signing key using jwks-rsa
      const getKey = (header, callback) => {
        jwksClient.getSigningKey(header.kid, (err, key) => {
          if (err) {
            return callback(err);
          }
          const signingKey = key.getPublicKey();
          callback(null, signingKey);
        });
      };

      return new Promise((resolve, reject) => {
        jwt.verify(token, getKey, {
          algorithms: ['RS256'],
          issuer: `${KEYCLOAK_URL}/realms/${REALM}`,
          // Remove audience check as Keycloak tokens might have different audience values
          // audience: CLIENT_ID
        }, (err, verified) => {
          if (err) {
            console.error('Token verification failed:', err.message);
            reject(new Error('Invalid or expired token'));
          } else {
            // Manually check if the token is for our client (optional additional security)
            if (verified.azp && verified.azp !== CLIENT_ID) {
              console.warn('Token authorized party (azp) does not match client ID:', verified.azp);
            }
            resolve(verified);
          }
        });
      });
    } catch (error) {
      console.error('Token verification failed:', error.message);
      throw new Error('Invalid or expired token');
    }
  }

  // Create session token for HttpOnly cookie
  createSessionToken(user) {
    return jwt.sign(
      {
        sub: user.sub,
        email: user.email,
        preferred_username: user.preferred_username,
        given_name: user.given_name,
        family_name: user.family_name,
        realm_access: user.realm_access,
        session_type: 'marketplace',
        iat: Math.floor(Date.now() / 1000)
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
  }

  // Verify session token
  verifySessionToken(token) {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (error) {
      throw new Error('Invalid session token');
    }
  }

  // Refresh tokens using refresh token
  async refreshTokens(refreshToken) {
    try {
      const response = await axios.post(
        `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`,
        new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          refresh_token: refreshToken
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );
      return response.data;
    } catch (error) {
      console.error('Token refresh failed:', error.response?.data || error.message);
      throw new Error('Failed to refresh tokens');
    }
  }

  // Get Keycloak logout URL
  getLogoutUrl(redirectUri) {
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      post_logout_redirect_uri: redirectUri
    });
    return `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/logout?${params}`;
  }

  // Generate authorization URL for social login
  generateAuthUrl(provider, redirectUri, state) {
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid profile email',
      state,
      kc_idp_hint: provider, // 'google' or 'facebook'
      prompt: 'select_account' // Force account selection
    });
    return `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/auth?${params.toString()}`;
  }

  // Sync user with database
  async syncUserWithDatabase(keycloakUser, prisma) {
    try {
      const existingUser = await prisma.user.findUnique({
        where: { keycloakId: keycloakUser.sub }
      });

      if (existingUser) {
        // Update existing user
        return await prisma.user.update({
          where: { keycloakId: keycloakUser.sub },
          data: {
            email: keycloakUser.email,
            username: keycloakUser.preferred_username || keycloakUser.email,
            firstName: keycloakUser.given_name,
            lastName: keycloakUser.family_name,
            lastLogin: new Date()
          }
        });
      } else {
        // Create new user
        return await prisma.user.create({
          data: {
            keycloakId: keycloakUser.sub,
            email: keycloakUser.email,
            username: keycloakUser.preferred_username || keycloakUser.email,
            firstName: keycloakUser.given_name || '',
            lastName: keycloakUser.family_name || '',
            role: 'marketplace_user',
            lastLogin: new Date()
          }
        });
      }
    } catch (error) {
      console.error('User sync failed:', error);
      throw new Error('Failed to sync user with database');
    }
  }
}

export default new AuthService();