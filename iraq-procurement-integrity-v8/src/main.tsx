import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/base.css';
import './styles/charts.css';
import './styles/map.css';
import './styles/landing.css';
import './styles/oversight.css';
import './styles/tenders.css';
import './styles/tender.css';
import './styles/contracts.css';
import './styles/network.css';
import './styles/cases.css';
import './styles/ministries.css';
import './styles/analytics.css';
import './styles/fabric.css';
import './styles/brief.css';
import './styles/overview.css';
import './styles/overview8.css';
import './styles/projects.css';
import './styles/spending.css';
import './styles/ask.css';
import './styles/data.css';
import './styles/agents.css';
import './styles/built.css';
import './styles/tour.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
