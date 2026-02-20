import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthContext } from './AuthContext';

export function ProtectedRoute({ children, requiredRole }) {
  const auth = useContext(AuthContext);

  if (!auth.isInitialized) {
    return <div className="container"><p>Loading...</p></div>;
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" />;
  }

  // Handle both Keycloak roles and hardcoded user roles
  const userRoles = auth.user?.realm_access?.roles || [];
  if (requiredRole && !userRoles.includes(requiredRole)) {
    return (
      <div className="container">
        <h1>Access Denied</h1>
        <div className="error">You do not have the required role: {requiredRole}</div>
      </div>
    );
  }

  return children;
}
