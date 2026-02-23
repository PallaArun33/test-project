import React, { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../AuthContext';
import { Layout } from '../components/Layout';

// Environment variables
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5004';
const MARKETPLACE_APP_URL = import.meta.env.VITE_MARKETPLACE_APP_URL || 'http://localhost:3002';

export function Dashboard() {
  const auth = useContext(AuthContext);
  const [apiData, setApiData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userInfo, setUserInfo] = useState(null);

  useEffect(() => {
    // Always try to fetch data, regardless of token presence (cookie-based auth)
    // Fetch protected resource
    auth.apiCall(`${BACKEND_URL}/api/protected`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setApiData(data);
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });

    // Fetch user info
    auth.apiCall(`${BACKEND_URL}/api/user`)
      .then((res) => res.json())
      .then((data) => {
        setUserInfo(data);
      })
      .catch((err) => {
        console.error('Error fetching user info:', err);
      });
  }, [auth.apiCall]);

  if (loading) {
    return <Layout><p>Loading protected resource...</p></Layout>;
  }

  return (
    <Layout>
      <div className="dashboard-content">
        <h1>Admin Dashboard</h1>
        <div className="success">Admin Dashboard - Protected Resource</div>

        <div className="user-info">
          <h2>User Information</h2>
          <p><strong>Username:</strong> {auth.user?.preferred_username || userInfo?.username}</p>
          <p><strong>Email:</strong> {auth.user?.email || userInfo?.email}</p>
          <p><strong>User ID:</strong> {auth.user?.sub}</p>
          <p><strong>Roles:</strong> {(auth.user?.realm_access?.roles || userInfo?.roles || []).join(', ') || 'None'}</p>
        </div>

        {userInfo && (
          <div className="info">
            <h2>Database User Info</h2>
            <p><strong>First Name:</strong> {userInfo.dbUser?.firstName}</p>
            <p><strong>Last Name:</strong> {userInfo.dbUser?.lastName}</p>
            <p><strong>Role:</strong> {userInfo.dbUser?.role}</p>
          </div>
        )}

        {error && <div className="error">API Error: {error}</div>}
        {apiData && (
          <div className="info">
            <h2>API Response</h2>
            <p><strong>Message:</strong> {apiData.message}</p>
            <p><strong>User from API:</strong> {apiData.user}</p>
            <p><strong>Roles from API:</strong> {apiData.roles?.join(', ')}</p>
          </div>
        )}

        <div style={{ marginTop: '20px' }}>
          <button
            onClick={() => {
              // Pass token via URL parameter for cross-app authentication
              const token = auth.token || localStorage.getItem('admin_auth_token');
              if (token) {
                window.open(`${MARKETPLACE_APP_URL}/dashboard?crossAppToken=${encodeURIComponent(token)}`, '_blank');
              } else {
                alert('No authentication token available for cross-app access');
              }
            }}
            style={{ marginRight: '10px', background: '#17a2b8', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            Go to Marketplace Dashboard
          </button>
        </div>
      </div>
    </Layout>
  );
}
