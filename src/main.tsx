import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import { App } from './app/App';
import { applyTheme, initialTheme } from './lib/theme';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

// Apply the saved theme before the first paint (no flash of the wrong theme).
applyTheme(initialTheme());

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
