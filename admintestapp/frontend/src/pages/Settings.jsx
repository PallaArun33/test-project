import React from 'react';
import { Layout } from '../components/Layout';

export function Settings() {
  return (
    <Layout>
      <div className="page-content">
        <h1>Settings</h1>
        <p>Configure application settings here.</p>
        <div className="placeholder">
          <p>Settings options will be displayed here</p>
        </div>
      </div>
    </Layout>
  );
}
