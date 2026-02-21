import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthContext } from './AuthContext';

export function ProtectedRoute({ children, requiredRole }) {
  const auth = useContext(AuthContext);

  if (auth.loading || !auth.isInitialized) {
    return (
      <div className="container" style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh' 
      }}>
        <div>Loading...</div>
      </div>
    );
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Check role requirements if specified
  if (requiredRole) {
    // Check multiple sources for roles
    const userRoles = [];
    
    // Check realm_access roles (from JWT token)
    if (auth.user?.realm_access?.roles) {
      userRoles.push(...auth.user.realm_access.roles);
    }
    
    // Check direct role property (from database)
    if (auth.user?.role) {
      userRoles.push(auth.user.role);
    }
    
    // For hardcoded admin user, always grant admin role
    if (auth.user?.sub === 'bfbe9d2f-0119-4233-a1ec-65b0376d0b1c') {
      userRoles.push('admin');
    }
    
    console.log('Role check:', { requiredRole, userRoles, user: auth.user });
    
    if (!userRoles.includes(requiredRole)) {
      return (
        <div className="container">
          <h1>Access Denied</h1>
          <div className="error">
            You do not have the required role: {requiredRole}
            <br />
            Your roles: {userRoles.join(', ') || 'None'}
          </div>
        </div>
      );
    }
  }

  return children;
}
