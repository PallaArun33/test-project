import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../AuthContext';
import '../styles/Navbar.css';

export function Navbar() {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();

  const handleLogout = () => {
    auth.logout();
    // Note: auth.logout() handles the redirect internally
  };

  const displayName = auth.user?.username || auth.user?.firstName 
    ? `${auth.user?.firstName || ''} ${auth.user?.lastName || ''}`.trim()
    : 'User';

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <div className="navbar-brand">
          <h2>Marketplace Dashboard</h2>
        </div>
        <div className="navbar-user">
          <span className="user-name">{displayName}</span>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}
