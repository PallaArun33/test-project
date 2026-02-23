import React, { useContext, useState } from 'react';
import { AuthContext } from '../AuthContext';
import '../styles/AdminDashboardEmbed.css';

// Environment variables
const ADMIN_APP_URL = import.meta.env.VITE_ADMIN_APP_URL || 'http://localhost:3001';

export function AdminDashboardEmbed() {
  const auth = useContext(AuthContext);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeError, setIframeError] = useState(false);

  if (!auth.isAuthenticated) {
    return (
      <div className="admin-embed-container">
        <div className="admin-embed-header">
          <h3>🔐 Admin Dashboard</h3>
        </div>
        <div className="admin-embed-content">
          <p>Please log in to access the admin dashboard.</p>
        </div>
      </div>
    );
  }

  const adminDashboardUrl = `${ADMIN_APP_URL}/dashboard?crossAppToken=${encodeURIComponent(auth.token)}`;

  const handleIframeLoad = () => {
    setIframeLoaded(true);
    setIframeError(false);
  };

  const handleIframeError = () => {
    setIframeError(true);
    setIframeLoaded(false);
  };

  return (
    <div className="admin-embed-container">
      <div className="admin-embed-header">
        <h3>🔐 Admin Dashboard</h3>
        <div className="admin-embed-controls">
          <button 
            className="refresh-btn"
            onClick={() => {
              const iframe = document.getElementById('admin-iframe');
              if (iframe) {
                iframe.src = iframe.src;
              }
            }}
            title="Refresh Admin Dashboard"
          >
            🔄
          </button>
        </div>
      </div>
      <div className="admin-embed-content">
        {!iframeLoaded && !iframeError && (
          <div className="iframe-loading">
            <p>Loading Admin Dashboard...</p>
          </div>
        )}
        {iframeError && (
          <div className="iframe-error">
            <p>Unable to load Admin Dashboard. Please ensure the admin app is running on {ADMIN_APP_URL.replace('http://', '').replace('https://', '')}</p>
            <button onClick={() => window.open(adminDashboardUrl, '_blank')}>
              Open in New Tab
            </button>
          </div>
        )}
        <iframe
          id="admin-iframe"
          src={adminDashboardUrl}
          className="admin-iframe"
          onLoad={handleIframeLoad}
          onError={handleIframeError}
          title="Admin Dashboard"
          style={{ display: iframeError ? 'none' : 'block' }}
        />
      </div>
    </div>
  );
}