import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './pages.css';
class PageBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return <App />;
    return <main className="wrap inside" role="alert">
      <h1>We couldn’t load this page</h1>
      <p>Check your connection and reload. If you were submitting a request, check your account before trying again.</p>
      <button className="solid" onClick={() => location.reload()}>Reload page</button>
      <a className="action" href="/">Return home</a>
    </main>;
  }
}
createRoot(document.getElementById('root')).render(<React.StrictMode><PageBoundary /></React.StrictMode>);