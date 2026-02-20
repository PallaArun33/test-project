import React from 'react';
import { Layout } from '../components/Layout';

export function Products() {
  return (
    <Layout>
      <div className="page-content">
        <h1>Products</h1>
        <p>Browse and manage marketplace products.</p>
        <div className="placeholder">
          <p>Products list will be displayed here</p>
        </div>
      </div>
    </Layout>
  );
}
