import React from 'react';
import { Layout } from '../components/Layout';

export function Orders() {
  return (
    <Layout>
      <div className="page-content">
        <h1>Orders</h1>
        <p>View and manage marketplace orders.</p>
        <div className="placeholder">
          <p>Orders list will be displayed here</p>
        </div>
      </div>
    </Layout>
  );
}
