import React from 'react';
import { Layout } from '../components/Layout';

export function Users() {
  return (
    <Layout>
      <div className="page-content">
        <h1>Users Management</h1>
        <p>Manage application users here.</p>
        <div className="placeholder">
          <p>Users list will be displayed here</p>
        </div>
      </div>
    </Layout>
  );
}
