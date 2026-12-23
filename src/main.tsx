import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { StudioErrorBoundary } from './components/StudioErrorBoundary';

(window as unknown as { __MERAKI_MOUNTED__?: boolean }).__MERAKI_MOUNTED__ = true;

createRoot(document.getElementById('root')!).render(
  <StudioErrorBoundary>
    <App />
  </StudioErrorBoundary>,
);

