import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import { registerSW } from 'virtual:pwa-register';
import { flush } from './lib/store';
import './styles.css';
import './ui/app.js';

// Bewaar direct wanneer de app naar de achtergrond gaat; op iOS kan hij daarna worden afgesloten.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flush();
});

registerSW({ immediate: true });
