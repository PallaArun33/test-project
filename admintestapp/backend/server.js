import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const app = express();
const PORT = 5001;
const prisma = new PrismaClient();

// Hardcoded admin user details
const HARDCODED_USER = {
  userId: 'ea6f710b-0e05-4bde-92dc-99b09134444d',
  email: 'peter@gmail.com',
  username: 'Peter',
  password: 'password123', // In production, this should be hashed
};

// Keycloak configuration
const KEYCLOAK_URL = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const REALM = process.env.REALM || 'test-realm';
const CLIENT_ID = process.env.CLIENT_ID || 'admin-test-client';
const CLIENT_SECRET = process.env.CLIENT_SECRET || 'your-client-secret';
const JWKS_URL = `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/certs`;

app.use(cors());
app.use(express.json());

let cachedJWKS = null;
let jwksExpiry = 0;

// Fetch JWKS from Keycloak
async function getJWKS() {
  const now = Date.now();
  if (cachedJWKS && jwksExpiry > now) {
    return cachedJWKS;
  }

  try {
    const response = await axios.get(JWKS_URL);
    cachedJWKS = response.data;
    jwksExpiry = now + 3600000;
    return cachedJWKS;
  } catch (error) {
    console.error('Failed to fetch JWKS:', error.message);
    throw new Error('Unable to fetch JWKS');
  }
}

// JWT verification middleware
async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }

  const token = authHeader.substring(7);

  try {
    // First, try to verify with the hardcoded secret (for hardcoded user)
    try {
      const decoded = jwt.verify(token, 'your-secret-key', {
        algorithms: ['HS256'],
      });
      req.user = decoded;
      return next();
    } catch (err) {
      // If hardcoded secret fails, try Keycloak verification
    }

    // Verify with Keycloak
    const decoded = jwt.decode(token, { complete: true });
    if (!decoded) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const jwks = await getJWKS();
    const key = jwks.keys.find(k => k.kid === decoded.header.kid);
    if (!key) {
      return res.status(401).json({ error: 'Signing key not found' });
    }

    const publicKeyObject = crypto.createPublicKey({ key, format: 'jwk' });
    const publicKey = publicKeyObject.export({ format: 'pem', type: 'spki' });

    const verified = jwt.verify(token, publicKey, {
      algorithms: ['RS256'],
      issuer: `${KEYCLOAK_URL}/realms/${REALM}`,
    });

    req.user = verified;
    next();
  } catch (error) {
    console.error('Token verification failed:', error.message);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Role check middleware
function checkRole(requiredRole) {
  return (req, res, next) => {
    const userRoles = req.user.realm_access?.roles || [];
    if (!userRoles.includes(requiredRole)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'Admin Backend is running' });
});

// Register endpoint
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, username, password, firstName, lastName } = req.body;

    if (!email || !username || !password) {
      return res.status(400).json({ error: 'Email, username, and password are required' });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email or username already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user in database
    const user = await prisma.user.create({
      data: {
        email,
        username,
        password: hashedPassword,
        firstName,
        lastName,
        role: 'admin',
      },
    });

    // Register user in Keycloak
    try {
      const keycloakToken = await getKeycloakAdminToken();
      const keycloakUser = await registerUserInKeycloak(
        keycloakToken,
        email,
        username,
        password,
        firstName,
        lastName
      );

      // Update user with Keycloak ID
      await prisma.user.update({
        where: { id: user.id },
        data: { keycloakId: keycloakUser.id },
      });
    } catch (keycloakError) {
      console.error('Keycloak registration failed:', keycloakError.message);
    }

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    // Validate against hardcoded user
    if (username === HARDCODED_USER.username && password === HARDCODED_USER.password) {
      // Create a simple JWT token for the hardcoded user
      const token = jwt.sign(
        {
          sub: HARDCODED_USER.userId,
          preferred_username: HARDCODED_USER.username,
          email: HARDCODED_USER.email,
          realm_access: {
            roles: ['admin'],
          },
        },
        'your-secret-key', // In production, use a proper secret from environment
        { expiresIn: '24h' }
      );

      return res.json({
        message: 'Login successful',
        token: token,
        user: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
        },
      });
    }

    // Try to find user in database (for other users)
    const user = await prisma.user.findUnique({
      where: { username },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Get token from Keycloak
    try {
      const keycloakToken = await getKeycloakToken(username, password);
      res.json({
        message: 'Login successful',
        token: keycloakToken.access_token,
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
        },
      });
    } catch (keycloakError) {
      console.error('Keycloak token error:', keycloakError.message);
      res.status(401).json({ error: 'Authentication failed' });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Protected route - Admin only
app.get('/api/protected', verifyToken, checkRole('admin'), (req, res) => {
  res.json({
    message: 'Admin protected resource',
    user: req.user.preferred_username,
    roles: req.user.realm_access?.roles || [],
  });
});

// Get user info
app.get('/api/user', verifyToken, async (req, res) => {
  try {
    // Check if it's the hardcoded user
    if (req.user.sub === HARDCODED_USER.userId) {
      return res.json({
        username: HARDCODED_USER.username,
        email: HARDCODED_USER.email,
        roles: ['admin'],
        dbUser: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
          firstName: 'Peter',
          lastName: 'Admin',
          role: 'admin',
        },
      });
    }

    const user = await prisma.user.findUnique({
      where: { keycloakId: req.user.sub },
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        role: true,
      },
    });

    res.json({
      username: req.user.preferred_username,
      email: req.user.email,
      roles: req.user.realm_access?.roles || [],
      dbUser: user,
    });
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// Cross-app token verification endpoint
// Accepts a marketplace token, verifies it, and issues an admin-scoped token
app.post('/api/auth/cross-app-verify', async (req, res) => {
  try {
    const { token: marketplaceToken } = req.body;

    if (!marketplaceToken) {
      return res.status(400).json({ error: 'Token is required' });
    }

    let verifiedUser = null;

    // Try verifying as a hardcoded user token (HS256)
    try {
      const decoded = jwt.verify(marketplaceToken, 'your-secret-key', {
        algorithms: ['HS256'],
      });
      verifiedUser = decoded;
    } catch (err) {
      // Not a hardcoded token, try Keycloak verification
    }

    // If not a hardcoded token, verify with Keycloak JWKS
    if (!verifiedUser) {
      try {
        const decoded = jwt.decode(marketplaceToken, { complete: true });
        if (!decoded) {
          return res.status(401).json({ error: 'Invalid token format' });
        }

        const jwks = await getJWKS();
        const key = jwks.keys.find(k => k.kid === decoded.header.kid);
        if (!key) {
          return res.status(401).json({ error: 'Signing key not found' });
        }

        const publicKeyObject = crypto.createPublicKey({ key, format: 'jwk' });
        const publicKey = publicKeyObject.export({ format: 'pem', type: 'spki' });

        verifiedUser = jwt.verify(marketplaceToken, publicKey, {
          algorithms: ['RS256'],
          issuer: `${KEYCLOAK_URL}/realms/${REALM}`,
        });
      } catch (keycloakErr) {
        console.error('Keycloak token verification failed:', keycloakErr.message);
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
    }

    // Issue a new admin-scoped token for the verified user
    const adminToken = jwt.sign(
      {
        sub: verifiedUser.sub,
        preferred_username: verifiedUser.preferred_username,
        email: verifiedUser.email,
        realm_access: {
          roles: ['admin'],
        },
        cross_app: true, // Flag to indicate this is a cross-app token
      },
      'your-secret-key',
      { expiresIn: '1h' } // Shorter expiry for cross-app tokens
    );

    res.json({
      message: 'Cross-app verification successful',
      token: adminToken,
      user: {
        sub: verifiedUser.sub,
        preferred_username: verifiedUser.preferred_username,
        email: verifiedUser.email,
      },
    });
  } catch (error) {
    console.error('Cross-app verification error:', error);
    res.status(500).json({ error: 'Cross-app verification failed' });
  }
});

// Logout endpoint
app.post('/api/auth/logout', verifyToken, (req, res) => {
  try {
    // Token is already verified, just return success
    // Frontend will handle clearing tokens and redirecting
    res.json({
      message: 'Logout successful',
      redirectUrl: '/',
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Helper function to get Keycloak admin token
async function getKeycloakAdminToken() {
  try {
    const response = await axios.post(
      `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`,
      new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );
    return response.data.access_token;
  } catch (error) {
    throw new Error('Failed to get Keycloak admin token');
  }
}

// Helper function to register user in Keycloak
async function registerUserInKeycloak(token, email, username, password, firstName, lastName) {
  try {
    const response = await axios.post(
      `${KEYCLOAK_URL}/admin/realms/${REALM}/users`,
      {
        username,
        email,
        firstName,
        lastName,
        enabled: true,
        credentials: [
          {
            type: 'password',
            value: password,
            temporary: false,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  } catch (error) {
    throw new Error('Failed to register user in Keycloak');
  }
}

// Helper function to get Keycloak token
async function getKeycloakToken(username, password) {
  try {
    const response = await axios.post(
      `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`,
      new URLSearchParams({
        grant_type: 'password',
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        username,
        password,
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );
    return response.data;
  } catch (error) {
    throw new Error('Failed to get token from Keycloak');
  }
}

app.listen(PORT, () => {
  console.log(`Admin Backend running on http://localhost:${PORT}`);
});
