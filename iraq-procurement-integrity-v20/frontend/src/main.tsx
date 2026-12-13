import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadBoot } from './lib/api';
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
import './styles/v9.css';
import './styles/v9-landing.css';
import './styles/v9-tenders.css';
import './styles/v9-suppliers.css';
import './styles/v9-docs.css';
import './styles/v9-data.css';
import './styles/v9-ask.css';
import './styles/v9-agents.css';
import './styles/v9-arch.css';
import './styles/v10-chat.css';
import './styles/v11-gemini.css';
import './styles/v11-tenders.css';
import './styles/v11-overview.css';
import './styles/v11-global.css';
import './styles/v12-overview.css';
import './styles/v13.css';
import './styles/v14.css';
import './styles/v15.css';
import './styles/v16.css';
import './styles/v17.css';
import './styles/v18.css';
import './styles/v19.css';
import './styles/v20.css';

// The database's figures are fetched before any page or data file is loaded, so every number on screen is one it gave.
loadBoot().then(async () => {
  const { default: App } = await import('./App');
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
