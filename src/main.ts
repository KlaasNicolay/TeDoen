import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import './ui/app.js';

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
