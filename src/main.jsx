import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App.jsx';
import Toaster from './components/Toaster.jsx';
import { store } from './store/index.js';
import './styles/index.css';
import './styles/layout.css';
import './styles/storefront.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
      <Toaster />
    </Provider>
  </React.StrictMode>
);
