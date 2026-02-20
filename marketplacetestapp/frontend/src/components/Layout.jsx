import React from 'react';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import '../styles/Layout.css';

export function Layout({ children }) {
  return (
    <div className="layout">
      <Navbar />
      <div className="layout-container">
        <Sidebar />
        <main className="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
