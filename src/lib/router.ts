import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'inbox' | 'today' | 'upcoming' | 'search' | 'projects' | 'settings' | 'huisstijl' }
  | { name: 'project' | 'label'; id: string };

function parse(hash: string): Route {
  const [name, id] = hash.replace(/^#\/?/, '').split('/');
  if ((name === 'project' || name === 'label') && id) return { name, id };
  if (name === 'inbox' || name === 'upcoming' || name === 'search' || name === 'projects' || name === 'settings' || name === 'huisstijl') {
    return { name };
  }
  return { name: 'today' };
}

export function href(route: Route): string {
  return 'id' in route ? `#/${route.name}/${route.id}` : `#/${route.name}`;
}

export function go(route: Route) {
  location.hash = href(route);
}

const subscribe = (fn: () => void) => {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
};

let cached: { hash: string; route: Route } | null = null;

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => {
    if (cached?.hash !== location.hash) cached = { hash: location.hash, route: parse(location.hash) };
    return cached.route;
  });
}
