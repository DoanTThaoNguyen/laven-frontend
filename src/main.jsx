import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import Toaster from './components/Toaster.jsx';
import { store } from './store/index.js';
import { queryClient } from './lib/queryClient.js';
import './styles/index.css';
import './styles/layout.css';
import './styles/storefront.css';

// [TV2] Link trong email của backend (EmailService) không có dấu #:
//   http://localhost:5173/reset-password?token=...
// Router của app dùng hash → đổi thành http://localhost:5173/#/reset-password?token=... trước khi hiển thị.
const { pathname, search, hash } = window.location;
if (!hash && /^\/(reset-password|verify)\/?$/.test(pathname)) {
  window.history.replaceState(null, '', `/#${pathname.replace(/\/$/, '')}${search}`);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <App />
        <Toaster />
      </Provider>
    </QueryClientProvider>
  </React.StrictMode>
);
