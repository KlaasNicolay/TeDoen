import { useSyncExternalStore } from 'react';
import { applyRemote, getState, markAllDirty, onLocalChange } from './store';
import type { Entity } from './types';

const KEY_STORAGE = 'tedoen.syncKey';
const BATCH = 400;

export interface SyncStatus {
  enabled: boolean;
  state: 'off' | 'idle' | 'syncing' | 'offline' | 'error';
  lastSync: number | null;
  /** Aantal wijzigingen dat nog niet is verstuurd. */
  pending: number;
}

let status: SyncStatus = { enabled: false, state: 'off', lastSync: null, pending: 0 };
const listeners = new Set<() => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => status,
  );
}

function readKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORAGE);
  } catch {
    return null;
  }
}

export const getSyncKey = readKey;

async function api(path: string, body: unknown, key?: string | null): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
  });
}

let running = false;
let again = false;

export async function syncNow(): Promise<void> {
  const key = readKey();
  if (!key) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  setStatus({ enabled: true, state: 'syncing' });
  try {
    for (;;) {
      const { entities, dirty, cursor } = getState();
      const push: Entity[] = Object.keys(dirty).slice(0, BATCH).map((id) => entities[id]).filter(Boolean);
      const res = await api('/api/sync', { cursor, push }, key);
      if (res.status === 401) {
        setStatus({ state: 'error' });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { records: Entity[]; cursor: number; more: boolean };
      applyRemote(data.records, data.cursor, push);
      if (!data.more && Object.keys(getState().dirty).length === 0) break;
      if (!data.more && push.length === 0) break;
    }
    setStatus({ state: 'idle', lastSync: Date.now(), pending: 0 });
  } catch {
    setStatus({
      state: navigator.onLine === false ? 'offline' : 'error',
      pending: Object.keys(getState().dirty).length,
    });
  } finally {
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function adopt(key: string) {
  localStorage.setItem(KEY_STORAGE, key);
  // Wat al op dit apparaat staat, gaat mee naar de server en wordt daar samengevoegd.
  markAllDirty();
  setStatus({ enabled: true, state: 'idle' });
  void syncNow();
}

export type SyncError = 'full' | 'code' | 'limited' | 'key' | 'network';

/** Zet synchronisatie aan met een nieuwe sleutel. */
export async function enableSync(): Promise<SyncError | null> {
  const key = randomKey();
  try {
    const res = await api('/api/account', {}, key);
    if (res.status === 403) return 'full';
    if (!res.ok) return 'network';
  } catch {
    return 'network';
  }
  adopt(key);
  return null;
}

/** Koppelt dit apparaat met de code die een ander apparaat toont. */
export async function joinWithCode(code: string): Promise<SyncError | null> {
  try {
    const res = await api('/api/pair/claim', { code });
    if (res.status === 404) return 'code';
    if (res.status === 429) return 'limited';
    if (!res.ok) return 'network';
    adopt(((await res.json()) as { key: string }).key);
    return null;
  } catch {
    return 'network';
  }
}

/** Koppelt dit apparaat met de volledige sleutel. */
export async function joinWithKey(key: string): Promise<SyncError | null> {
  key = key.trim();
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(key)) return 'key';
  try {
    const res = await api('/api/sync', { cursor: 0, push: [] }, key);
    if (res.status === 401) return 'key';
    if (!res.ok) return 'network';
  } catch {
    return 'network';
  }
  adopt(key);
  return null;
}

export async function createPairCode(): Promise<{ code: string; expiresAt: number } | null> {
  try {
    const res = await api('/api/pair', {}, readKey());
    return res.ok ? ((await res.json()) as { code: string; expiresAt: number }) : null;
  } catch {
    return null;
  }
}

/** Stopt met synchroniseren op dit apparaat. De gegevens blijven lokaal staan. */
export function disableSync() {
  localStorage.removeItem(KEY_STORAGE);
  setStatus({ enabled: false, state: 'off', lastSync: null, pending: 0 });
}

export function startSync() {
  if (readKey()) setStatus({ enabled: true, state: 'idle' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  onLocalChange(() => {
    if (!readKey()) return;
    setStatus({ pending: Object.keys(getState().dirty).length });
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 800);
  });
  const wake = () => {
    if (document.visibilityState === 'visible') void syncNow();
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('online', wake);
  setInterval(wake, 30_000);
  void syncNow();
}
