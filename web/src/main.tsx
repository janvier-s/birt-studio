import './lib/page-key';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './monacoSetup';
import './index.css';
import App from './App';
import { startLook } from './lib/look';

startLook();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
