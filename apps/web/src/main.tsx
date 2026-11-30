import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './app/App';
import { AppInfoProvider } from './app/AppInfo';
import { realtime } from './lib/realtime';
import './styles/global.css';
import './styles/theme-chibi.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

realtime.start();

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <AppInfoProvider>
        <App />
      </AppInfoProvider>
    </BrowserRouter>
  </StrictMode>,
);
