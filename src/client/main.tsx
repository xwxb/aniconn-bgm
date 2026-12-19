import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { installMockEnvironment } from './utils/mockMode';

if (import.meta.env.DEV || import.meta.env.VITE_MOCK === '1') {
  installMockEnvironment();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
