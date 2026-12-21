/**
 * TeDoen-server: levert de app uit en geeft verzoeken door aan de Notion-API (zie notion.ts).
 *
 * De rest van dit bestand is de vroegere eigen synchronisatie. De app gebruikt die sinds versie 4
 * niet meer (de taken staan in Notion); het staat er nog zodat de oude gegevens blijven bestaan.
 *
 * Er zijn geen accounts met wachtwoorden. Een apparaat maakt een lange, willekeurige
 * synchronisatiesleutel aan; wie de sleutel heeft, kan bij de gegevens. Elk "account"
 * is een eigen Durable Object met een SQLite-database.
 */
import { DurableObject } from 'cloudflare:workers';
import { notionProxy } from './notion';

export interface Env {
  ASSETS: Fetcher;
  ACCOUNT: DurableObjectNamespace<AccountDO>;
  REGISTRY: DurableObjectNamespace<RegistryDO>;
  MAX_ACCOUNTS?: string;
}

interface SyncRecord {
  id: string;
  kind: string;
  updatedAt: number;
  [key: string]: unknown;
}

const KINDS = new Set(['project', 'section', 'task', 'label']);
const MAX_BODY = 2_000_000;
const MAX_PUSH = 1000;
const MAX_RECORD_BYTES = 64_000;
const MAX_RECORDS = 50_000;
const PAGE = 2000;
const CODE_TTL = 10 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const fail = (status: number, error: string) => json({ error }, status);

function bearer(req: Request): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{32,64})$/.exec(req.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new Error('too large');
  return text ? JSON.parse(text) : {};
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (url.pathname.startsWith('/api/notion/')) return notionProxy(req);
    if (req.method !== 'POST') return fail(405, 'method');

    const registry = env.REGISTRY.get(env.REGISTRY.idFromName('registry'));
    let body: unknown;
    try {
      body = await readJson(req);
    } catch {
      return fail(400, 'body');
    }

    if (url.pathname === '/api/pair/claim') {
      const code = String((body as { code?: unknown }).code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const result = await registry.claim(code);
      if (result === 'limited') return fail(429, 'limited');
      if (!result) return fail(404, 'code');
      return json({ key: result });
    }

    const key = bearer(req);
    if (!key) return fail(401, 'key');
    const hash = await sha256(key);
    const account = env.ACCOUNT.get(env.ACCOUNT.idFromName(hash));

    switch (url.pathname) {
      case '/api/account': {
        const max = parseInt(env.MAX_ACCOUNTS ?? '10') || 10;
        const result = await registry.register(hash, max);
        if (result === 'full') return fail(403, 'full');
        await account.activate();
        return json({ ok: true }, 201);
      }
      case '/api/sync': {
        const { cursor, push } = body as { cursor?: unknown; push?: unknown };
        if (push !== undefined && (!Array.isArray(push) || push.length > MAX_PUSH)) return fail(400, 'push');
        const result = await account.sync(Number(cursor) || 0, (push as SyncRecord[]) ?? []);
        if (!result) return fail(401, 'key');
        return json(result);
      }
      case '/api/pair': {
        if (!(await account.isActive())) return fail(401, 'key');
        return json(await registry.createCode(key));
      }
      default:
        return fail(404, 'route');
    }
  },
} satisfies ExportedHandler<Env>;

/** De gegevens van één gebruiker. */
export class AccountDO extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS records (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        seq INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS records_seq ON records (seq);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
    `);
  }

  private meta(k: string): number {
    const row = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0];
    return row ? Number(row.v) : 0;
  }

  private setMeta(k: string, v: number) {
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v);
  }

  activate() {
    this.setMeta('active', 1);
  }

  isActive(): boolean {
    return this.meta('active') === 1;
  }

  /**
   * Slaat de meegestuurde records op (de nieuwste versie wint) en geeft terug wat
   * er sinds `cursor` is veranderd.
   */
  sync(cursor: number, push: SyncRecord[]) {
    if (!this.isActive()) return null;
    let seq = this.meta('seq');
    let count = Number(this.sql.exec('SELECT COUNT(*) AS n FROM records').one().n);
    const accepted = new Set<string>();
    const records: unknown[] = [];

    for (const rec of push) {
      if (
        !rec || typeof rec.id !== 'string' || !rec.id || rec.id.length > 64 ||
        !KINDS.has(rec.kind) || !Number.isFinite(rec.updatedAt)
      ) continue;
      const data = JSON.stringify(rec);
      if (data.length > MAX_RECORD_BYTES) continue;
      const existing = this.sql.exec('SELECT data, updated_at FROM records WHERE id = ?', rec.id).toArray()[0];
      if (existing && Number(existing.updated_at) >= rec.updatedAt) {
        // De server heeft al een nieuwere versie: stuur die terug zodat het apparaat bijtrekt.
        if (Number(existing.updated_at) > rec.updatedAt) records.push(JSON.parse(String(existing.data)));
        else accepted.add(rec.id);
        continue;
      }
      if (!existing && count >= MAX_RECORDS) continue;
      if (!existing) count++;
      seq++;
      this.sql.exec(
        `INSERT INTO records (id, data, updated_at, seq) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, seq = excluded.seq`,
        rec.id, data, rec.updatedAt, seq,
      );
      accepted.add(rec.id);
    }
    this.setMeta('seq', seq);

    const rows = this.sql
      .exec('SELECT id, data, seq FROM records WHERE seq > ? ORDER BY seq LIMIT ?', cursor, PAGE)
      .toArray();
    for (const row of rows) {
      if (!accepted.has(String(row.id))) records.push(JSON.parse(String(row.data)));
    }
    const more = rows.length === PAGE;
    return { records, cursor: more ? Number(rows[rows.length - 1].seq) : seq, more };
  }
}

/** Houdt bij welke sleutels bestaan en beheert de tijdelijke koppelcodes. */
export class RegistryDO extends DurableObject<Env> {
  private sql: SqlStorage;
  private failures: number[] = [];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS accounts (hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, key TEXT NOT NULL, expires_at INTEGER NOT NULL);
    `);
  }

  register(hash: string, max: number): 'ok' | 'full' {
    if (this.sql.exec('SELECT 1 FROM accounts WHERE hash = ?', hash).toArray().length) return 'ok';
    const count = Number(this.sql.exec('SELECT COUNT(*) AS n FROM accounts').one().n);
    if (count >= max) return 'full';
    this.sql.exec('INSERT INTO accounts (hash, created_at) VALUES (?, ?)', hash, Date.now());
    return 'ok';
  }

  createCode(key: string) {
    const now = Date.now();
    this.sql.exec('DELETE FROM codes WHERE expires_at < ? OR key = ?', now, key);
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const code = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
    const expiresAt = now + CODE_TTL;
    this.sql.exec('INSERT INTO codes (code, key, expires_at) VALUES (?, ?, ?)', code, key, expiresAt);
    return { code, expiresAt };
  }

  /** Wisselt een koppelcode eenmalig in voor de sleutel. */
  claim(code: string): string | null | 'limited' {
    const now = Date.now();
    this.failures = this.failures.filter((t) => t > now - CODE_TTL);
    if (this.failures.length >= 20) return 'limited';
    const row = this.sql.exec('SELECT key FROM codes WHERE code = ? AND expires_at >= ?', code, now).toArray()[0];
    if (!row) {
      this.failures.push(now);
      return null;
    }
    this.sql.exec('DELETE FROM codes WHERE code = ?', code);
    return String(row.key);
  }
}
