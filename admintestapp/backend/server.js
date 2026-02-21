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
const PORT = 5004;
const prisma = new PrismaClient();

// Environment variables
const KEYCLOAK_URL = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const REALM = process.env.REALM || 'test-realm';
const CLIENT_ID = process.env.CLIENT_ID || 'admin-test-client';
const CLIENT_SECRET = process.env.CLIENT_SECRET || 'your-client-secret';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3001';
const SESSION_SECRET = process.env.SESSION_SECRET || 'your-super-secret-session-key-change-in-production';

// Hardcoded admin user details (for testing)
const HARDCODED_USER = {
  userId: 'bfbe9d2f-0119-4233-a1ec-65b0376d0b1c',
  email: 'john@gmail.com',
  username: 'John',
  password: 'Admin123!',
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
  origin: [FRONTEND_URL, 'http://localhost:3002'], // Allow both admin and marketplace frontends
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'Admin Backend is running' });
});

// Demo social login endpoints (for testing without Keycloak setup)
app.get('/auth/demo-google', async (req, res) => {
  try {
    // Simulate successful Google login
    const demoUser = {
      sub: 'demo-google-user-123',
      email: 'demo.google@example.com',
      preferred_username: 'GoogleUser',
      given_name: 'Google',
      family_name: 'User',
      realm_access: { roles: ['admin'] }
    };

    // Create session token
    const sessionToken = authService.createSessionToken(demoUser);

    // Set secure HttpOnly cookie
    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    // Redirect to frontend
    res.redirect(`${FRONTEND_URL}/dashboard?demo=google`);
  } catch (error) {
    console.error('Demo Google auth error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=demo_failed`);
  }
});

app.get('/auth/demo-facebook', async (req, res) => {
  try {
    // Simulate successful Facebook login
    const demoUser = {
      sub: 'demo-facebook-user-456',
      email: 'demo.facebook@example.com',
      preferred_username: 'FacebookUser',
      given_name: 'Facebook',
      family_name: 'User',
      realm_access: { roles: ['admin'] }
    };

    // Create session token
    const sessionToken = authService.createSessionToken(demoUser);

    // Set secure HttpOnly cookie
    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    // Redirect to frontend
    res.redirect(`${FRONTEND_URL}/dashboard?demo=facebook`);
  } catch (error) {
    console.error('Demo Facebook auth error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=demo_failed`);
  }
});

// Social login initiation endpoints
app.get('/auth/google', (req, res) => {
  try {
    const state = crypto.randomBytes(32).toString('hex');
    req.session.authState = state;
    
    const redirectUri = `${req.protocol}://${req.get('host')}/auth/callback`;
    const authUrl = authService.generateAuthUrl('google', redirectUri, state);
    
    console.log('Generated Google auth URL:', authUrl);
    res.redirect(authUrl);
  } catch (error) {
    console.error('Google auth error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=auth_setup_failed`);
  }
});

app.get('/auth/facebook', (req, res) => {
  try {
    const state = crypto.randomBytes(32).toString('hex');
    req.session.authState = state;
    
    const redirectUri = `${req.protocol}://${req.get('host')}/auth/callback`;
    const authUrl = authService.generateAuthUrl('facebook', redirectUri, state);
    
    console.log('Generated Facebook auth URL:', authUrl);
    res.redirect(authUrl);
  } catch (error) {
    console.error('Facebook auth error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=auth_setup_failed`);
  }
});

// OAuth callback endpoint
app.get('/auth/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      console.error('OAuth error:', error);
      return res.redirect(`${FRONTEND_URL}/login?error=oauth_failed`);
    }

    if (!code) {
      return res.redirect(`${FRONTEND_URL}/login?error=no_code`);
    }

    // Verify state parameter
    if (state !== req.session.authState) {
      console.error('State mismatch:', { received: state, expected: req.session.authState });
      return res.redirect(`${FRONTEND_URL}/login?error=state_mismatch`);
    }

    // Exchange code for tokens
    const redirectUri = `${req.protocol}://${req.get('host')}/auth/callback`;
    const tokens = await authService.exchangeCodeForTokens(code, redirectUri);

    // Verify and decode the access token
    const user = await authService.verifyKeycloakToken(tokens.access_token);

    // Sync user with database
    await authService.syncUserWithDatabase(user, prisma);

    // Create session token
    const sessionToken = authService.createSessionToken(user);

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

    // Clear auth state
    delete req.session.authState;

    // Redirect to frontend
    res.redirect(`${FRONTEND_URL}/dashboard`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.redirect(`${FRONTEND_URL}/login?error=callback_failed`);
  }
});

// Get current user info
app.get('/auth/me', authenticateUser, async (req, res) => {
  try {
    console.log('Auth/me request for user:', req.user.preferred_username, 'sub:', req.user.sub);
    
    // Check if it's the hardcoded user
    if (req.user.sub === HARDCODED_USER.userId) {
      const response = {
        user: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
          firstName: 'John',
          lastName: 'Admin',
          role: 'admin'
        },
        roles: ['admin'],
        isAuthenticated: true
      };
      console.log('Returning hardcoded user data:', response);
      return res.json(response);
    }

    // Get user from database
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

    const response = {
      user: dbUser,
      roles: req.user.realm_access?.roles || ['admin'], // Default to admin if no roles
      isAuthenticated: true
    };
    console.log('Returning database user data:', response);
    res.json(response);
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
        role: 'admin',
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
            roles: ['admin'],
          },
          session_type: 'admin'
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
        session_type: 'admin'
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

// Protected route - Admin only
app.get('/api/protected', authenticateUser, requireRole('admin'), (req, res) => {
  res.json({
    message: 'Admin protected resource',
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
        roles: ['admin'],
        dbUser: {
          id: HARDCODED_USER.userId,
          email: HARDCODED_USER.email,
          username: HARDCODED_USER.username,
          firstName: 'John',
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
app.post('/api/auth/cross-app-verify', async (req, res) => {
  try {
    const { token: crossAppToken } = req.body;
    console.log('Cross-app verification request received');
    console.log('Token provided:', !!crossAppToken);
    console.log('Token length:', crossAppToken ? crossAppToken.length : 0);

    if (!crossAppToken) {
      console.log('No token provided in request');
      return res.status(400).json({ error: 'Token is required' });
    }

    let verifiedUser = null;

    // Try verifying as session token first (this should work for marketplace tokens)
    try {
      console.log('Attempting to verify as session token...');
      verifiedUser = authService.verifySessionToken(crossAppToken);
      console.log('Session token verification successful:', {
        username: verifiedUser.preferred_username,
        sessionType: verifiedUser.session_type,
        roles: verifiedUser.realm_access?.roles
      });
      
      // Check if it's a marketplace token
      if (verifiedUser.session_type === 'marketplace') {
        console.log('Verified marketplace token successfully');
      } else if (verifiedUser.session_type === 'admin') {
        console.log('Verified admin token successfully');
      } else {
        console.log('Unknown session type:', verifiedUser.session_type);
      }
    } catch (error) {
      console.log('Session token verification failed:', error.message);
      // Not a session token, try Keycloak verification
      try {
        console.log('Attempting to verify as Keycloak token...');
        verifiedUser = await authService.verifyKeycloakToken(crossAppToken);
        console.log('Keycloak token verification successful:', verifiedUser.preferred_username);
      } catch (keycloakErr) {
        console.error('All token verification methods failed');
        console.error('Session token error:', error.message);
        console.error('Keycloak token error:', keycloakErr.message);
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
    }

    // Issue a new admin-scoped session token
    const adminToken = authService.createSessionToken({
      ...verifiedUser,
      realm_access: {
        roles: ['admin'] // Ensure admin role is assigned
      }
    });

    console.log('Admin token created successfully for user:', verifiedUser.preferred_username);

    // Set the session cookie for the admin app
    res.cookie('session', adminToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', // Allow cross-site in iframe
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    });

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
  console.log(`Admin Backend running on http://localhost:${PORT}`);
  console.log(`Social login URLs:`);
  console.log(`  Google: http://localhost:${PORT}/auth/google`);
  console.log(`  Facebook: http://localhost:${PORT}/auth/facebook`);
});
