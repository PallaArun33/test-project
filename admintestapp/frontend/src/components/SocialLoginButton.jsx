import React from 'react';

const SocialLoginButton = ({ provider, onClick, disabled = false }) => {
  const getProviderConfig = (provider) => {
    switch (provider.toLowerCase()) {
      case 'google':
        return {
          name: 'Google',
          icon: (
            <svg width="24" height="24" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
          )
        };
      case 'facebook':
        return {
          name: 'Facebook',
          icon: (
            <svg width="24" height="24" viewBox="0 0 24 24">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" fill="#1877F2"/>
            </svg>
          )
        };
      default:
        return {
          name: provider,
          icon: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="12" r="10" fill="currentColor"/>
            </svg>
          )
        };
    }
  };

  const config = getProviderConfig(provider);

  // Create a stable ID based on provider (not random)
  const buttonId = `social-login-btn-${provider}`;

  React.useEffect(() => {
    // Remove any existing styles for this button
    const existingStyle = document.getElementById(`style-${buttonId}`);
    if (existingStyle) {
      existingStyle.remove();
    }

    // Add ultra-specific CSS to override everything
    const style = document.createElement('style');
    style.id = `style-${buttonId}`;
    style.textContent = `
      /* Ultra-specific selectors to override everything */
      button#${buttonId},
      button#${buttonId}:link,
      button#${buttonId}:visited,
      button#${buttonId}:hover,
      button#${buttonId}:active,
      button#${buttonId}:focus,
      button#${buttonId}:focus-visible,
      button#${buttonId}:focus-within,
      button#${buttonId}:target,
      button#${buttonId}:enabled,
      button#${buttonId}:disabled,
      button#${buttonId}[disabled],
      .auth-container button#${buttonId},
      .auth-card button#${buttonId},
      div button#${buttonId},
      form button#${buttonId} {
        background-color: white !important;
        background: white !important;
        background-image: none !important;
        border: 1px solid #d1d5db !important;
        border-radius: 8px !important;
        width: 64px !important;
        height: 64px !important;
        min-width: 64px !important;
        min-height: 64px !important;
        max-width: 64px !important;
        max-height: 64px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        cursor: ${disabled ? 'not-allowed' : 'pointer'} !important;
        opacity: ${disabled ? 0.5 : 1} !important;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06) !important;
        transition: all 0.2s ease-in-out !important;
        outline: none !important;
        text-decoration: none !important;
        color: inherit !important;
        font-family: inherit !important;
        font-size: inherit !important;
        line-height: inherit !important;
        margin: 0 !important;
        padding: 0 !important;
        position: relative !important;
        overflow: hidden !important;
      }
      
      /* Hover state */
      button#${buttonId}:hover:not(:disabled) {
        background-color: #f9fafb !important;
        background: #f9fafb !important;
        box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05) !important;
      }
      
      /* Active state */
      button#${buttonId}:active {
        background-color: white !important;
        background: white !important;
        transform: translateY(1px) !important;
      }
      
      /* Focus state */
      button#${buttonId}:focus {
        background-color: white !important;
        background: white !important;
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
      }
      
      /* Visited state - this is the key one! */
      button#${buttonId}:visited {
        background-color: white !important;
        background: white !important;
        color: inherit !important;
      }
      
      /* Disabled state */
      button#${buttonId}:disabled,
      button#${buttonId}[disabled] {
        background-color: white !important;
        background: white !important;
        opacity: 0.5 !important;
        cursor: not-allowed !important;
      }
      
      /* Override any potential pseudo-elements */
      button#${buttonId}::before,
      button#${buttonId}::after {
        display: none !important;
      }
    `;
    document.head.appendChild(style);

    return () => {
      const styleToRemove = document.getElementById(`style-${buttonId}`);
      if (styleToRemove) {
        styleToRemove.remove();
      }
    };
  }, [buttonId, disabled]);

  // Force re-render and style application
  const [forceUpdate, setForceUpdate] = React.useState(0);
  
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setForceUpdate(prev => prev + 1);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  return (
    <button
      id={buttonId}
      onClick={() => onClick(provider)}
      disabled={disabled}
      title={`Login with ${config.name}`}
      type="button"
      style={{
        backgroundColor: 'white',
        background: 'white',
        border: '1px solid #d1d5db',
        borderRadius: '8px',
        width: '64px',
        height: '64px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
        transition: 'all 0.2s ease-in-out',
        outline: 'none',
        textDecoration: 'none',
        margin: 0,
        padding: 0
      }}
    >
      {config.icon}
    </button>
  );
};

export default SocialLoginButton;