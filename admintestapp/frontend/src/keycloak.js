import Keycloak from 'keycloak-js';

const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8080',
  realm: import.meta.env.VITE_KEYCLOAK_REALM || 'test-realm',
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'admin-test-client',
});

export default keycloak;
