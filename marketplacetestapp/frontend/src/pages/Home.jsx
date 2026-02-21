import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../AuthContext';
import { Layout } from '../components/Layout';

export function Home() {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();

  if (!auth.isInitialized) {
    return <div className="container"><p>Initializing...</p></div>;
  }

  if (auth.isAuthenticated) {
    const displayName = auth.user?.username || auth.user?.firstName 
      ? `${auth.user?.firstName || ''} ${auth.user?.lastName || ''}`.trim()
      : 'User';

    return (
      <Layout>
        <div className="home-content">
          <h1>Welcome to Marketplace</h1>
          <div className="welcome-card">
            <h2>Hello, {displayName}!</h2>
            <div className="user-info">
              <p><strong>Email:</strong> {auth.user?.email || 'Not available'}</p>
              <p><strong>Username:</strong> {auth.user?.username || 'Not available'}</p>
              <p><strong>Roles:</strong> {auth.roles?.join(', ') || 'None'}</p>
            </div>
            <p>Use the sidebar to navigate to different sections of the marketplace.</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <div className="container">
      <h1>Marketplace Test App</h1>
      <p>Welcome to the Marketplace Test Application</p>
      <button onClick={() => navigate('/login')}>Login user</button>
    </div>
  );
}
