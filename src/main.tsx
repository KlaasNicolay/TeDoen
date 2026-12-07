import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/instrument-sans';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { flush, loadState } from './lib/store';
import { startSync } from './lib/sync';
import { applyTheme } from './lib/theme';
import './styles.css';

applyTheme();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

// Bewaar direct wanneer de app naar de achtergrond gaat; op iOS kan hij daarna worden afgesloten.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flush();
});

void loadState().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  startSync();
});

registerSW({ immediate: true });
