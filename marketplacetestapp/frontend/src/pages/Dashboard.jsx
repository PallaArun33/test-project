import React, { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../AuthContext';
import { Layout } from '../components/Layout';
import { AdminDashboardEmbed } from '../components/AdminDashboardEmbed';

// Environment variables
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5003';

export function Dashboard() {
  const auth = useContext(AuthContext);
  const [apiData, setApiData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userInfo, setUserInfo] = useState(null);

  useEffect(() => {
    if (auth.isAuthenticated && auth.user) {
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
    } else if (auth.isInitialized && !auth.isAuthenticated) {
      // User is not authenticated, stop loading
      setLoading(false);
    }
  }, [auth.isAuthenticated, auth.user, auth.isInitialized, auth.apiCall]);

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
          <p><strong>Username:</strong> {auth.user?.username || userInfo?.username}</p>
          <p><strong>Email:</strong> {auth.user?.email || userInfo?.email}</p>
          <p><strong>User ID:</strong> {auth.user?.id}</p>
          <p><strong>Roles:</strong> {(auth.roles || userInfo?.roles || []).join(', ') || 'None'}</p>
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

        {/* Embedded Admin Dashboard */}
        <AdminDashboardEmbed />
      </div>
    </Layout>
  );
}
