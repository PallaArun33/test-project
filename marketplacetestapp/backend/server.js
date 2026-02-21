import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import authService from './services/authService.js';
import { authenticateUser, requireRole, optionalAuth } from './middleware/auth.js';

const app = express();
const PORT = 5003;
const prisma = new PrismaClient();

// Environment variables
const KEYCLOAK_URL = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const REALM = process.env.REALM || 'test-realm';
const CLIENT_ID = process.env.CLIENT_ID || 'marketplace-test-client';
const CLIENT_SECRET = process.env.CLIENT_SECRET || 'your-client-secret';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3002';
const SESSION_SECRET = process.env.SESSION_SECRET || 'your-super-secret-session-key-change-in-production';

// Hardcoded user details (for testing)
const HARDCODED_USER = {
  userId: 'ea6f710b-0e05-4bde-92dc-99b09134444d',
  email: 'peter@gmail.com',
  username: 'Peter',
  password: 'password123',
};

// Middleware setup
app.use(cookieParser());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

app.use(cors({
  origin: [FRONTEND_URL, 'http://localhost:3001', 'http://localhost:3002'], // Allow both marketplace and admin frontends
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'Marketplace Backend is running' });
});

// OAuth callback endpoint (handles responses from Keycloak)
app.get('/auth/callback', async (req, res) => {
  try {
    const { code, state, error, error_description } = req.query;

    console.log('OAuth callback received:', { code: !!code, state, error, error_description });

    if (error) {
      console.error('OAuth error:', error);
      console.error('OAuth error description:', error_description);
      return res.redirect(`${FRONTEND_URL}/login?error=oauth_failed&details=${encodeURIComponent(error_description || error)}`);
    }

    if (!code) {
      console.error('No authorization code received');
      return res.redirect(`${FRONTEND_URL}/login?error=no_code`);
    }

    // Note: State verification is handled on the frontend since we're using sessionStorage
    // In a production environment, you might want to implement server-side state verification

    // Exchange code for tokens
    const redirectUri = `${req.protocol}://${req.get('host')}/auth/callback`;
    const tokens = await authService.exchangeCodeForTokens(code, redirectUri);

    // Verify and decode the access token
    const user = await authService.verifyKeycloakToken(tokens.access_token);

    // Sync user with database and assign application-specific role
    const dbUser = await authService.syncUserWithDatabase(user, prisma);

    // Create application-specific user object with marketplace role
    const appUser = {
      ...user,
      realm_access: { roles: ['marketplace_user'] }, // Always assign marketplace role
      app_role: dbUser.role || 'marketplace_user' // Use database role
    };

    // Create session token
    const sessionToken = authService.createSessionToken(appUser);

    // Set secure HttpOnly cookie
    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    });

    // Store refresh token in session (server-side only)
    req.session.refreshToken = tokens.refresh_token;
    req.session.keycloakUserId = user.sub;

    // Redirect to frontend with success indicator
    res.redirect(`${FRONTEND_URL}/dashboard?auth=success`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=callback_failed`);
  }
});

// Get current session token for cross-app authentication
app.get('/auth/token', authenticateUser, (req, res) => {
  try {
    // Get the session token from the cookie
    const sessionToken = req.cookies?.session;
    
    console.log('Token request received');
    console.log('Session token found:', !!sessionToken);
    console.log('User from token:', req.user?.preferred_username);
    
    if (!sessionToken) {
      console.log('No session token found in cookies');
      return res.status(401).json({ error: 'No session token found' });
    }

    console.log('Returning session token for cross-app use');
    res.json({
      token: sessionToken
    });
  } catch (error) {
    console.error('Error getting session token:', error);
    res.status(500).json({ error: 'Failed to get session token' });
  }
});

// Get current user info
app.get('/auth/me', authenticateUser, async (req, res) => {
  console.log('GET /auth/me - Request received');
  console.log('Headers:', req.headers);
  console.log('Cookies:', req.cookies);
  console.log('req.user.sub:', req.user.sub);
  console.log('HARDCODED_USER.userId:', HARDCODED_USER.userId);
  console.log('Are they equal?', req.user.sub === HARDCODED_USER.userId);
  
  try {
    // Check if it's the hardcoded user (for testing)
    if (req.user.sub === HARDCODED_USER.userId) {
      return res.json({
        user: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
          firstName: 'Peter',
          lastName: 'User',
          role: 'marketplace_user'
        },
        roles: ['marketplace_user'],
        isAuthenticated: true
      });
    }

    // Get user from database (for real OAuth users)
    const dbUser = await prisma.user.findUnique({
      where: { keycloakId: req.user.sub },
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        role: true
      }
    });

    if (!dbUser) {
      return res.status(404).json({ error: 'User not found in database' });
    }

    // Always provide marketplace_user role for this app
    const appRoles = ['marketplace_user'];
    
    // Add additional roles based on database role if needed
    if (dbUser.role && dbUser.role !== 'marketplace_user') {
      appRoles.push(dbUser.role);
    }

    res.json({
      user: dbUser,
      roles: appRoles,
      isAuthenticated: true
    });
  } catch (error) {
    console.error('Error fetching user info:', error);
    res.status(500).json({ error: 'Failed to fetch user info' });
  }
});

// Logout endpoint
app.post('/auth/logout', optionalAuth, (req, res) => {
  try {
    // Clear session cookie
    res.clearCookie('session');
    
    // Clear server session
    req.session.destroy((err) => {
      if (err) {
        console.error('Session destruction error:', err);
      }
    });

    // Return success without Keycloak logout URL
    // Frontend will handle redirect to custom login page
    res.json({
      message: 'Logout successful'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Legacy endpoints (keeping for backward compatibility)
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
        role: 'marketplace_user',
      },
    });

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

// Login endpoint (for hardcoded user and manual login)
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    // Validate against hardcoded user
    if (username === HARDCODED_USER.username && password === HARDCODED_USER.password) {
      const sessionToken = jwt.sign(
        {
          sub: HARDCODED_USER.userId,
          preferred_username: HARDCODED_USER.username,
          email: HARDCODED_USER.email,
          realm_access: {
            roles: ['marketplace_user'],
          },
          session_type: 'marketplace'
        },
        process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
        { expiresIn: '24h' }
      );

      // Set secure HttpOnly cookie
      res.cookie('session', sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
      });

      return res.json({
        message: 'Login successful',
        token: sessionToken,
        user: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
        },
      });
    }

    // Try to find user in database
    const user = await prisma.user.findUnique({
      where: { username },
    });

    if (!user || !user.password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Create session token
    const sessionToken = jwt.sign(
      {
        sub: user.keycloakId || user.id,
        preferred_username: user.username,
        email: user.email,
        realm_access: {
          roles: [user.role],
        },
        session_type: 'marketplace'
      },
      process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
      { expiresIn: '24h' }
    );

    // Set secure HttpOnly cookie
    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    res.json({
      message: 'Login successful',
      token: sessionToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Protected route - Marketplace user only
app.get('/api/protected', authenticateUser, requireRole('marketplace_user'), (req, res) => {
  res.json({
    message: 'Marketplace protected resource',
    user: req.user.preferred_username,
    roles: req.user.realm_access?.roles || [],
  });
});

// Get user info (legacy endpoint)
app.get('/api/user', authenticateUser, async (req, res) => {
  try {
    // Check if it's the hardcoded user
    if (req.user.sub === HARDCODED_USER.userId) {
      return res.json({
        username: HARDCODED_USER.username,
        email: HARDCODED_USER.email,
        roles: ['marketplace_user'],
        dbUser: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
          firstName: 'Peter',
          lastName: 'User',
          role: 'marketplace_user',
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
app.post('/api/auth/cross-app-verify', async (req, res) => {
  try {
    const { token: crossAppToken } = req.body;

    if (!crossAppToken) {
      return res.status(400).json({ error: 'Token is required' });
    }

    let verifiedUser = null;

    // Try verifying as session token first
    try {
      verifiedUser = authService.verifySessionToken(crossAppToken);
    } catch (error) {
      // Not a session token, try Keycloak verification
      try {
        verifiedUser = await authService.verifyKeycloakToken(crossAppToken);
      } catch (keycloakErr) {
        console.error('Cross-app token verification failed:', keycloakErr.message);
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
    }

    // Issue a new marketplace-scoped session token
    const marketplaceToken = authService.createSessionToken({
      ...verifiedUser,
      realm_access: {
        roles: ['marketplace_user']
      }
    });

    res.json({
      message: 'Cross-app verification successful',
      token: marketplaceToken,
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

// Legacy logout endpoint
app.post('/api/auth/logout', optionalAuth, (req, res) => {
  try {
    res.clearCookie('session');
    
    req.session.destroy((err) => {
      if (err) {
        console.error('Session destruction error:', err);
      }
    });

    // Return success without Keycloak logout URL
    // Frontend will handle redirect to custom login page
    res.json({
      message: 'Logout successful'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

app.listen(PORT, () => {
  console.log(`Marketplace Backend running on http://localhost:${PORT}`);
  console.log(`OAuth callback URL: http://localhost:${PORT}/auth/callback`);
  console.log(`Keycloak should be running on ${process.env.KEYCLOAK_URL || 'http://localhost:8080'}`);
  console.log(`Frontend should redirect directly to Keycloak for Google/Facebook authentication`);
});
