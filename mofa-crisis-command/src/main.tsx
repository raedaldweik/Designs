import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/base.css';
import './styles/charts.css';
import './styles/landing.css';
import './styles/watch.css';
import './styles/response.css';
import './styles/executive.css';
import './styles/fabric.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
