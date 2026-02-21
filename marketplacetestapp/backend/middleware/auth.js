import authService from '../services/authService.js';

// Authentication middleware that checks for session cookie
export const authenticateUser = async (req, res, next) => {
  try {
    // Check for session cookie first
    const sessionToken = req.cookies?.session;
    
    if (sessionToken) {
      try {
        const decoded = authService.verifySessionToken(sessionToken);
        req.user = decoded;
        return next();
      } catch (error) {
        // Session token invalid, clear cookie and continue to check Authorization header
        res.clearCookie('session');
      }
    }

    // Fallback to Authorization header (for API calls)
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = authHeader.substring(7);
    
    // Try to verify as session token first
    try {
      const decoded = authService.verifySessionToken(token);
      req.user = decoded;
      return next();
    } catch (error) {
      // Not a session token, try Keycloak token
      try {
        const decoded = await authService.verifyKeycloakToken(token);
        req.user = decoded;
        return next();
      } catch (keycloakError) {
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
    }
  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
};

// Role-based authorization middleware
export const requireRole = (requiredRole) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // For marketplace app, any authenticated user gets marketplace_user role
    if (requiredRole === 'marketplace_user') {
      // Always allow marketplace_user role for authenticated users in marketplace app
      return next();
    }

    // For other roles, check the user's actual roles
    const userRoles = req.user.realm_access?.roles || [];
    
    if (!userRoles.includes(requiredRole)) {
      return res.status(403).json({ 
        error: `You do not have the required role: ${requiredRole}`,
        userRoles: userRoles,
        message: 'Insufficient permissions'
      });
    }

    next();
  };
};

// Optional authentication middleware (doesn't fail if no token)
export const optionalAuth = async (req, res, next) => {
  try {
    const sessionToken = req.cookies?.session;
    const authHeader = req.headers.authorization;

    if (sessionToken) {
      try {
        const decoded = authService.verifySessionToken(sessionToken);
        req.user = decoded;
      } catch (error) {
        res.clearCookie('session');
      }
    } else if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      try {
        const decoded = authService.verifySessionToken(token);
        req.user = decoded;
      } catch (error) {
        try {
          const decoded = await authService.verifyKeycloakToken(token);
          req.user = decoded;
        } catch (keycloakError) {
          // Ignore error for optional auth
        }
      }
    }

    next();
  } catch (error) {
    console.error('Optional auth error:', error);
    next();
  }
};