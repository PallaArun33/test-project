import React, { useState, useContext } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../AuthContext';
import '../styles/Sidebar.css';

// Environment variables
const ADMIN_APP_URL = import.meta.env.VITE_ADMIN_APP_URL || 'http://localhost:3001';

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(true);
  const auth = useContext(AuthContext);

  const menuItems = [
    { label: 'Home', path: '/home', icon: '🏠' },
    { label: 'Dashboard', path: '/dashboard', icon: '📊' },
    { label: 'Products', path: '/products', icon: '📦' },
    { label: 'Orders', path: '/orders', icon: '🛒' },
    { label: 'Settings', path: '/settings', icon: '⚙️' },
  ];

  const handleNavigation = (path) => {
    navigate(path);
  };

  const handleAdminDashboard = () => {
    if (auth.token) {
      window.open(`${ADMIN_APP_URL}/dashboard?crossAppToken=${encodeURIComponent(auth.token)}`, '_blank');
    } else {
      // If not logged in, just open admin login page
      window.open(`${ADMIN_APP_URL}/login`, '_blank');
    }
  };

  return (
    <div className={`sidebar ${isOpen ? 'open' : 'closed'}`}>
      <button className="toggle-btn" onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? '◀' : '▶'}
      </button>
      <div className="sidebar-menu">
        {menuItems.map((item) => (
          <button
            key={item.path}
            className={`menu-item ${location.pathname === item.path ? 'active' : ''}`}
            onClick={() => handleNavigation(item.path)}
            title={item.label}
          >
            <span className="menu-icon">{item.icon}</span>
            {isOpen && <span className="menu-label">{item.label}</span>}
          </button>
        ))}

        {/* Admin Dashboard - Cross-app navigation */}
        <div className="sidebar-divider"></div>
        <button
          className="menu-item admin-dashboard-btn"
          onClick={handleAdminDashboard}
          title="Admin Dashboard"
        >
          <span className="menu-icon">🔐</span>
          {isOpen && <span className="menu-label">Admin Dashboard</span>}
        </button>
      </div>
    </div>
  );
}
