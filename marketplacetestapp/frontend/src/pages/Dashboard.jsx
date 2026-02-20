import React, { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../AuthContext';
import { Layout } from '../components/Layout';

export function Dashboard() {
  const auth = useContext(AuthContext);
  const [apiData, setApiData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userInfo, setUserInfo] = useState(null);

  useEffect(() => {
    if (auth.token) {
      // Fetch protected resource
      auth.apiCall('http://localhost:5002/api/protected')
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
      auth.apiCall('http://localhost:5002/api/user')
        .then((res) => res.json())
        .then((data) => {
          setUserInfo(data);
        })
        .catch((err) => {
          console.error('Error fetching user info:', err);
        });
    }
  }, [auth.token, auth.apiCall]);

  if (loading) {
    return <Layout><p>Loading protected resource...</p></Layout>;
  }

  return (
    <Layout>
      <div className="dashboard-content">
        <h1>Marketplace Dashboard</h1>
        <div className="success">Marketplace Dashboard - Protected Resource</div>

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
              window.open(`http://localhost:3001/dashboard?crossAppToken=${encodeURIComponent(auth.token)}`, '_blank');
            }}
            style={{ marginRight: '10px', background: '#007bff', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            Go to Admin Dashboard
          </button>
        </div>
      </div>
    </Layout>
  );
}
