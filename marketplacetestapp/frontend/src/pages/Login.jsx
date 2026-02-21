import { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AuthContext } from '../AuthContext';
import SocialLoginButton from '../components/SocialLoginButton';
import '../styles/Auth.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { loginWithSocial, loginWithCredentials } = useContext(AuthContext);

  // Check for OAuth errors in URL
  useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const oauthError = urlParams.get('error');
    if (oauthError) {
      switch (oauthError) {
        case 'oauth_failed':
          setError('Social login failed. Please try again.');
          break;
        case 'no_code':
          setError('Authorization failed. Please try again.');
          break;
        case 'state_mismatch':
          setError('Security validation failed. Please try again.');
          break;
        case 'callback_failed':
          setError('Login process failed. Please try again.');
          break;
        case 'auth_setup_failed':
          setError('Authentication service is not properly configured. Please use manual login or contact support.');
          break;
        default:
          setError('Login failed. Please try again.');
      }
      // Clean URL
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await loginWithCredentials(username, password);
      
      if (result.success) {
        navigate('/dashboard');
      } else {
        setError(result.error || 'Login failed');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSocialLogin = (provider) => {
    setError('');
    loginWithSocial(provider);
  };

  // Quick login with hardcoded credentials
  const handleQuickLogin = async () => {
    setError('');
    setLoading(true);

    try {
      const result = await loginWithCredentials('Peter', 'password123');
      
      if (result.success) {
        navigate('/dashboard');
      } else {
        setError(result.error || 'Login failed');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h1>Marketplace Login</h1>
        
        {error && <div className="error-message">{error}</div>}

        {/* Social Login Buttons */}
        <div className="social-login-section" style={{ marginBottom: '24px' }}>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'center', 
            gap: '16px',
            marginBottom: '16px' 
          }}>
            <SocialLoginButton 
              provider="google" 
              onClick={handleSocialLogin}
              disabled={loading}
            />
            <SocialLoginButton 
              provider="facebook" 
              onClick={handleSocialLogin}
              disabled={loading}
            />
          </div>
          <p style={{ 
            textAlign: 'center', 
            fontSize: '14px', 
            color: '#666',
            margin: '8px 0 0 0'
          }}>
            Click to login with Google or Facebook
          </p>
        </div>

        {/* Divider */}
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          margin: '24px 0',
          color: '#666'
        }}>
          <div style={{ flex: 1, height: '1px', backgroundColor: '#ddd' }}></div>
          <span style={{ padding: '0 16px', fontSize: '14px' }}>or</span>
          <div style={{ flex: 1, height: '1px', backgroundColor: '#ddd' }}></div>
        </div>

        {/* Manual Login Form */}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          <button type="submit" disabled={loading} className="submit-btn">
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center' }}>
          <p style={{ marginBottom: '10px', color: '#666' }}>Or use test credentials:</p>
          <button 
            type="button" 
            onClick={handleQuickLogin} 
            disabled={loading}
            style={{ 
              background: '#28a745', 
              color: 'white', 
              padding: '10px 20px', 
              border: 'none', 
              borderRadius: '4px', 
              cursor: 'pointer',
              width: '100%'
            }}
          >
            Quick Login (Peter)
          </button>
        </div>

        <p className="auth-link">
          Don't have an account? <Link to="/register">Register here</Link>
        </p>
      </div>
    </div>
  );
}
