import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthContext } from './AuthContext';

export function ProtectedRoute({ children, requiredRole }) {
  const auth = useContext(AuthContext);

  console.log('ProtectedRoute render:', {
    loading: auth.loading,
    isInitialized: auth.isInitialized,
    isAuthenticated: auth.isAuthenticated,
    user: auth.user,
    roles: auth.roles
  });

  if (auth.loading || !auth.isInitialized) {
    return (
      <div className="container" style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh' 
      }}>
        <div>Loading protected resource...</div>
      </div>
    );
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Check role requirements if specified
  if (requiredRole) {
    // For marketplace app, any authenticated user gets marketplace_user role
    if (requiredRole === 'marketplace_user') {
      // Always allow authenticated users to access marketplace features
      return children;
    }

    // For other specific roles, check the roles array
    const userRoles = auth.roles || [];
    
    if (!userRoles.includes(requiredRole)) {
      return (
        <div className="container">
          <h1>Access Denied</h1>
          <div className="error">
            You do not have the required role: {requiredRole}
            <br />
            Your roles: {userRoles.join(', ') || 'marketplace_user'}
          </div>
        </div>
      );
    }
  }

  return children;
}
