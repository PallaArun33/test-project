import jwt from 'jsonwebtoken';
import axios from 'axios';
import jwksClient from 'jwks-client';

const KEYCLOAK_URL = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const REALM = process.env.REALM || 'test-realm';
const CLIENT_ID = process.env.CLIENT_ID || 'admin-test-client';
const CLIENT_SECRET = process.env.CLIENT_SECRET || 'your-client-secret';
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';

// JWKS client for Keycloak token verification
const jwksClientInstance = jwksClient({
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
      const response = await axios.post(
        `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`,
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
      return response.data;
    } catch (error) {
      console.error('Token exchange failed:', error.response?.data || error.message);
      throw new Error('Failed to exchange authorization code for tokens');
    }
  }

  // Verify JWT token using Keycloak JWKS
  async verifyKeycloakToken(token) {
    try {
      const decoded = jwt.decode(token, { complete: true });
      if (!decoded) {
        throw new Error('Invalid token format');
      }

      const key = await jwksClientInstance.getSigningKey(decoded.header.kid);
      const signingKey = key.getPublicKey();

      const verified = jwt.verify(token, signingKey, {
        algorithms: ['RS256'],
        issuer: `${KEYCLOAK_URL}/realms/${REALM}`,
        audience: CLIENT_ID
      });

      return verified;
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
        realm_access: user.realm_access,
        session_type: 'admin',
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
      kc_idp_hint: provider // 'google' or 'facebook'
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
            username: keycloakUser.preferred_username,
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
            username: keycloakUser.preferred_username,
            firstName: keycloakUser.given_name || '',
            lastName: keycloakUser.family_name || '',
            role: 'admin',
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