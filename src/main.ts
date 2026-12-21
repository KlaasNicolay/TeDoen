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

// Een geïnstalleerde app wordt zelden echt herstart, dus een nieuwe versie zou anders lang blijven
// liggen. Daarom ook controleren wanneer de app weer naar voren komt, en eens per uur.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (document.visibilityState === 'visible') void registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    setInterval(check, 60 * 60 * 1000);
  },
});
