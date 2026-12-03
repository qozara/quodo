import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.js';
import { registerQuodoServiceWorker } from './hooks/usePwaUpdate.js';
import './index.css';

registerQuodoServiceWorker(registerSW);

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
