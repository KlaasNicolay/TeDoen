/**
 * De opslaglaag van de interface: Notion.
 *
 * De pagina kent alleen het vaste takenformaat en de functies hieronder; alles wat met Notion praat
 * staat in dit bestand. De app gebruikt dezelfde twee Notion-databases als het TeDoen-artifact in
 * Claude (taken en projecten), dus beide tonen altijd hetzelfde.
 *
 * Taak:    {id, title, notes, due "jjjj-mm-dd"|null, time "uu:mm"|null, rep zin, prio 1-4,
 *           inbox bool, project id|null, section naam, parent id|null, labels [namen], deadline datum|null}
 * Project: {id, name, parent id|null, order getal|null, sections [namen], done bool}
 *
 * Notion-kolommen. Taken: Taak, Beschrijving, Datum, Herhaling, Prioriteit (P1-P4), Project, Sectie,
 * Hoofdtaak, Labels, Deadline, Klaar, "Afgerond op". Projecten: Naam, Map, Volgorde, Secties, Gearchiveerd.
 * De mappen (Freelance, Persoonlijk, Areas) zijn de keuzelijst "Map" op een project; ze verschijnen hier
 * als bovenliggend project met een id dat met "map:" begint.
 *
 * Verzoeken lopen via /api/notion op de eigen server (zie worker/notion.ts). De Notion-sleutel staat
 * alleen op dit apparaat. De laatst geladen stand wordt bewaard, zodat de lijst ook zonder internet
 * te bekijken is; wijzigen kan dan niet.
 */
import { dbGet, dbSet } from './db';

export interface ViewTask {
  id: string;
  title: string;
  notes: string;
  due: string | null;
  time: string | null;
  rep: string;
  prio: number;
  inbox: boolean;
  project: string | null;
  section: string;
  parent: string | null;
  labels: string[];
  deadline: string | null;
  ext: string;
}

export interface ViewProject {
  id: string;
  name: string;
  parent: string | null;
  order: number | null;
  sections: string[];
  done: boolean;
}

interface Snapshot {
  tasks: ViewTask[];
  projects: ViewProject[];
  at: number;
}

/** Het deel van de herhalingsrekenaar van de pagina dat de opslaglaag nodig heeft. */
interface RepeatLike {
  next(due: string | null, rep: string): { due: string; time: string | null } | null;
  examples: string;
}

interface Config {
  token: string;
  tasks: string;
  projects: string;
}

export interface StoreError extends Error {
  code: string;
  ambiguous?: boolean;
  done?: string[];
}

// Notion-antwoorden zijn vrij gevormd; alleen de velden die hier gelezen worden zijn van belang.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

const FOLDERS = ['Freelance', 'Persoonlijk', 'Areas'];
const WAIT_LABEL = 'WAITING_FOR';
const CONFIG_KEY = 'tedoen.notion';
const CACHE_KEY = 'notion-cache';
const FRESH = 120_000;

const fail = (code: string, message = '', ambiguous = false): StoreError =>
  Object.assign(new Error(message || code), { code, ambiguous });
const plainError = (message: string) => fail('plain', message);

const norm = (id: unknown) => String(id ?? '').replace(/-/g, '').toLowerCase();
const isFolderId = (id: unknown): id is string => typeof id === 'string' && id.startsWith('map:');
const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const lkey = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '');
const isWait = (label: string) => ['waitingfor', 'wachtenop', 'wachten'].includes(lkey(label));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── Notion-velden lezen en schrijven ────────────────────────────────────────

const text = (rt: Json): string => (Array.isArray(rt) ? rt.map((x) => x?.plain_text ?? x?.text?.content ?? '').join('') : '');
/** Als `text`, maar een link blijft leesbaar als "tekst (adres)". */
const textWithLinks = (rt: Json): string =>
  Array.isArray(rt)
    ? rt
        .map((x) => {
          const s = x?.plain_text ?? x?.text?.content ?? '';
          return x?.href && x.href !== s && /^https?:/.test(x.href) ? `${s} (${x.href})` : s;
        })
        .join('')
    : '';
function rich(s: string | null | undefined) {
  const out: Json[] = [];
  const str = String(s ?? '');
  for (let i = 0; i < str.length && out.length < 100; i += 2000) out.push({ type: 'text', text: { content: str.slice(i, i + 2000) } });
  return out;
}
function readDate(d: Json): { due: string | null; time: string | null } {
  const s: string | undefined = d?.start;
  if (!s) return { due: null, time: null };
  if (s.length > 10) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) return { due: ymd(dt), time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}` };
  }
  return { due: s.slice(0, 10), time: null };
}
function dateProp(due: string | null | undefined, time?: string | null) {
  if (!due) return { date: null };
  if (!time) return { date: { start: due } };
  const d = new Date(`${due}T${time}:00`);
  const off = -d.getTimezoneOffset();
  const abs = Math.abs(off);
  return { date: { start: `${due}T${time}:00${off < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}` } };
}
const relation = (id: string | null | undefined) => ({ relation: id ? [{ id }] : [] });
function labelsProp(labels: string[]) {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of labels) {
    const name = isWait(raw) ? WAIT_LABEL : raw.replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (name && !seen.has(lkey(name))) {
      seen.add(lkey(name));
      names.push(name);
    }
  }
  return { multi_select: names.map((name) => ({ name })) };
}
const sectionList = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function toTask(page: Json): ViewTask {
  const p = page.properties ?? {};
  const d = readDate(p.Datum?.date);
  const prio = Number(String(p.Prioriteit?.select?.name ?? 'P4').replace(/\D/g, ''));
  const project = norm(p.Project?.relation?.[0]?.id) || null;
  return {
    id: norm(page.id),
    title: text(p.Taak?.title) || '(zonder titel)',
    notes: textWithLinks(p.Beschrijving?.rich_text),
    due: d.due,
    time: d.time,
    rep: text(p.Herhaling?.rich_text).trim(),
    prio: prio >= 1 && prio <= 4 ? prio : 4,
    inbox: !project,
    project,
    section: project ? text(p.Sectie?.rich_text).trim() : '',
    parent: norm(p.Hoofdtaak?.relation?.[0]?.id) || null,
    labels: (p.Labels?.multi_select ?? []).map((x: Json) => String(x.name)),
    deadline: readDate(p.Deadline?.date).due,
    ext: '',
  };
}
function toProject(page: Json): ViewProject {
  const p = page.properties ?? {};
  const map = p.Map?.select?.name ?? '';
  return {
    id: norm(page.id),
    name: text(p.Naam?.title) || 'Naamloos',
    parent: FOLDERS.includes(map) ? `map:${map}` : null,
    order: typeof p.Volgorde?.number === 'number' ? p.Volgorde.number : null,
    sections: sectionList(text(p.Secties?.rich_text)),
    done: p.Gearchiveerd?.checkbox === true,
  };
}

// ── Verbinding ──────────────────────────────────────────────────────────────

function readConfig(): Config | null {
  try {
    const c = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? 'null');
    return c && c.token && c.tasks && c.projects ? c : null;
  } catch {
    return null;
  }
}

let config: Config | null = readConfig();

function codeFor(status: number): string {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'restricted';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'unavailable';
  return 'validation';
}

/** Eén verzoek aan Notion via de eigen server. `write`: bij twijfel of het is aangekomen, dat melden. */
async function request(token: string, method: string, path: string, body?: unknown, write = false): Promise<Json> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`/api/notion/${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      throw fail(offline ? 'offline' : 'network', '', write && !offline);
    }
    if (res.ok) return res.json();
    const info: Json = await res.json().catch(() => ({}));
    // Te druk of een botsing: Notion heeft dan niets gedaan, dus opnieuw proberen is veilig.
    if ((res.status === 429 || res.status === 409) && attempt < 3) {
      await sleep(Math.min(5000, (Number(res.headers.get('retry-after')) || 0.6 * (attempt + 1)) * 1000));
      continue;
    }
    throw fail(codeFor(res.status), String(info?.message ?? ''), write && res.status >= 500);
  }
}
function api(method: string, path: string, body?: unknown, write = false): Promise<Json> {
  if (!config) return Promise.reject(fail('no_token'));
  return request(config.token, method, path, body, write);
}

/** Opmerkingen zijn een aparte toestemming van de Notion-integratie; zeg dat erbij als die uit staat. */
function noComments(e: StoreError): never {
  if (e.code === 'restricted') throw plainError('Opmerkingen staan uit voor de koppeling. Zet in Notion bij de integratie TeDoen "opmerkingen lezen" en "opmerkingen invoegen" aan.');
  throw e;
}

/** Zoekt de twee databases op aan de hand van hun kolommen, zodat er geen adressen in de app hoeven te staan. */
async function discover(token: string): Promise<Config> {
  let tasks = '';
  let projects = '';
  let cursor: string | undefined;
  for (let n = 0; n < 10; n++) {
    const r = await request(token, 'POST', 'search', { filter: { property: 'object', value: 'database' }, page_size: 100, start_cursor: cursor });
    for (const db of r.results ?? []) {
      const p = db.properties ?? {};
      if (!tasks && p.Taak?.type === 'title' && p.Klaar?.type === 'checkbox') tasks = norm(db.id);
      if (!projects && p.Naam?.type === 'title' && p.Secties && p.Map) projects = norm(db.id);
    }
    if ((tasks && projects) || !r.has_more || !r.next_cursor) break;
    cursor = r.next_cursor;
  }
  if (!tasks || !projects) throw fail('no_database');
  return { token, tasks, projects };
}

async function queryAll(db: string, filter?: unknown): Promise<Json[]> {
  const out: Json[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < 50; n++) {
    const r = await api('POST', `databases/${db}/query`, { page_size: 100, start_cursor: cursor, filter });
    out.push(...(r.results ?? []));
    if (!r.has_more || !r.next_cursor) break;
    cursor = r.next_cursor;
  }
  return out;
}

/** Voert `fn` uit voor elk id, hooguit drie tegelijk (Notion staat ongeveer drie verzoeken per seconde toe). */
async function each(ids: string[], fn: (id: string) => Promise<unknown>): Promise<void> {
  const done: string[] = [];
  let i = 0;
  let bad: StoreError | null = null;
  const worker = async () => {
    while (!bad && i < ids.length) {
      const id = ids[i++];
      try {
        await fn(id);
        done.push(id);
      } catch (e) {
        bad = e as StoreError;
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (bad) throw Object.assign(bad as StoreError, { done });
}

// ── De opslaglaag ───────────────────────────────────────────────────────────

export function makeStore(Repeat: RepeatLike) {
  let writes = 0;
  let tasks = new Map<string, ViewTask>();
  let projects: ViewProject[] = [];
  let cache: Snapshot | null = null;
  let prefetched: Promise<Snapshot> | null = null;
  let first = true;
  let offline = false;
  let loadedAt: number | null = null;
  const listeners: (() => void)[] = [];
  // Net verwijderd of net aangemaakt, tot Notion het zelf laat zien.
  const gone = new Map<string, number>();
  const made = new Map<string, { project: ViewProject; ts: number }>();
  const fresh = (ts: number | undefined) => ts !== undefined && Date.now() - ts < FRESH;

  const copy = (s: Snapshot): Snapshot => ({
    at: s.at,
    tasks: s.tasks.map((t) => ({ ...t, labels: [...t.labels] })),
    projects: s.projects.map((p) => ({ ...p, sections: [...p.sections] })),
  });
  function remember(s: Snapshot) {
    tasks = new Map(s.tasks.map((t) => [t.id, { ...t, labels: [...t.labels] }]));
    projects = s.projects.map((p) => ({ ...p, sections: [...p.sections] }));
    loadedAt = s.at;
  }

  async function fetchAll(): Promise<Snapshot> {
    if (!config) throw fail('no_token');
    const cfg = config;
    let rows: [Json[], Json[]];
    try {
      rows = await Promise.all([queryAll(cfg.projects), queryAll(cfg.tasks, { property: 'Klaar', checkbox: { equals: false } })]);
    } catch (e) {
      // Geen verbinding: laat de laatst geladen stand zien in plaats van een foutmelding.
      const code = (e as StoreError).code;
      if ((code === 'offline' || code === 'network') && cache) {
        offline = true;
        remember(cache);
        return copy(cache);
      }
      throw e;
    }
    const list: ViewProject[] = FOLDERS.map((name, i) => ({ id: `map:${name}`, name, parent: null, order: i, sections: [], done: false }));
    for (const page of rows[0]) {
      const p = toProject(page);
      made.delete(p.id);
      if (!fresh(gone.get(p.id))) list.push(p);
    }
    for (const [id, m] of made) {
      if (!fresh(m.ts) || gone.has(id)) made.delete(id);
      else list.push({ ...m.project });
    }
    const known = new Set(list.map((p) => p.id));
    const items = rows[1].map(toTask).filter((t) => !fresh(gone.get(t.id)));
    const ids = new Set(items.map((t) => t.id));
    for (const t of items) {
      // Een taak in een verwijderd project hoort in de Inbox, anders is hij nergens te vinden.
      if (t.project && !known.has(t.project)) {
        t.project = null;
        t.inbox = true;
        t.section = '';
      }
      if (t.parent && !ids.has(t.parent)) t.parent = null;
    }
    const snap: Snapshot = { tasks: items, projects: list, at: Date.now() };
    offline = false;
    cache = snap;
    remember(snap);
    void dbSet(CACHE_KEY, { ...snap, db: cfg.tasks });
    return copy(snap);
  }

  const patch = (id: string, properties: Record<string, unknown>) => {
    writes++;
    return api('PATCH', `pages/${id}`, { properties }, true);
  };
  const setTrash = (id: string, archived: boolean) => {
    writes++;
    return api('PATCH', `pages/${id}`, { archived }, true);
  };
  async function trash(ids: string[]) {
    await each(ids, (id) => setTrash(id, true).then(() => void gone.set(id, Date.now())));
    for (const id of ids) tasks.delete(id);
    projects = projects.filter((p) => !ids.includes(p.id));
  }
  const local = (id: string, change: Partial<ViewTask>) => {
    const t = tasks.get(id);
    if (t) tasks.set(id, { ...t, ...change });
  };
  const descendants = (id: string): string[] => {
    const out: string[] = [];
    const queue = [id];
    while (queue.length) {
      const x = queue.shift();
      for (const t of tasks.values()) {
        if (t.parent === x && !out.includes(t.id)) {
          out.push(t.id);
          queue.push(t.id);
        }
      }
    }
    return out;
  };

  return {
    dbName: 'Notion',
    taskUrl: (t: ViewTask) => `https://www.notion.so/${t.id}`,
    projectUrl: (id: string) => `https://www.notion.so/${isFolderId(id) ? (config?.projects ?? '') : id}`,

    /** Geeft terug of er een Notion-sleutel op dit apparaat staat. */
    async init(): Promise<boolean> {
      if (!config) return false;
      const saved = await dbGet<Snapshot & { db?: string }>(CACHE_KEY);
      if (saved?.tasks && saved.projects && saved.db === config.tasks) cache = { tasks: saved.tasks, projects: saved.projects, at: saved.at };
      return true;
    },
    writes: () => writes,
    /** Wordt aangeroepen zodra er na de bewaarde stand een verse stand uit Notion klaarstaat. */
    onRemote(fn: () => void) {
      listeners.push(fn);
    },
    status: () => ({ connected: !!config, offline, at: loadedAt }),

    async connect(token: string): Promise<void> {
      const cfg = await discover(token.trim());
      config = cfg;
      localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
      cache = null;
      prefetched = null;
      first = false;
      offline = false;
    },
    disconnect() {
      config = null;
      cache = null;
      prefetched = null;
      loadedAt = null;
      tasks = new Map();
      projects = [];
      try {
        localStorage.removeItem(CONFIG_KEY);
      } catch {
        /* niets te wissen */
      }
      void dbSet(CACHE_KEY, null);
    },
    token: () => config?.token ?? '',

    load(): Promise<Snapshot> {
      if (first) {
        first = false;
        if (cache) {
          // Meteen de bewaarde stand tonen en op de achtergrond verversen.
          const saved = cache;
          remember(saved);
          const job = fetchAll();
          job.then(
            () => {
              prefetched = job;
              listeners.forEach((fn) => fn());
            },
            () => {},
          );
          return Promise.resolve(copy(saved));
        }
      }
      if (prefetched) {
        const job = prefetched;
        prefetched = null;
        return job.then(copy);
      }
      return fetchAll();
    },

    /** t in het vaste takenformaat; geeft de nieuwe id terug. */
    async add(t: Partial<ViewTask> & { title: string }): Promise<string> {
      if (!config) throw fail('no_token');
      const parent = t.parent ? tasks.get(t.parent) : undefined;
      const project = parent ? parent.project : (t.project ?? null);
      if (isFolderId(project)) throw plainError('Een map bevat alleen projecten. Kies een project in de map.');
      const section = parent ? parent.section : project ? (t.section ?? '').trim() : '';
      const prio = [1, 2, 3, 4].includes(t.prio ?? 4) ? (t.prio ?? 4) : 4;
      const labels = labelsProp(t.labels ?? []);
      const properties: Record<string, unknown> = { Taak: { title: rich(t.title) }, Prioriteit: { select: { name: `P${prio}` } } };
      if (t.notes) properties.Beschrijving = { rich_text: rich(t.notes) };
      if (project) properties.Project = relation(project);
      if (section) properties.Sectie = { rich_text: rich(section) };
      if (parent) properties.Hoofdtaak = relation(parent.id);
      if (t.due) properties.Datum = dateProp(t.due, t.time);
      if (t.rep) properties.Herhaling = { rich_text: rich(t.rep) };
      if (labels.multi_select.length) properties.Labels = labels;
      if (t.deadline) properties.Deadline = dateProp(t.deadline);
      writes++;
      const page = await api('POST', 'pages', { parent: { database_id: config.tasks }, properties }, true);
      const id = norm(page.id);
      tasks.set(id, {
        id,
        title: t.title,
        notes: t.notes ?? '',
        due: t.due ?? null,
        time: t.due ? (t.time ?? null) : null,
        rep: t.rep ?? '',
        prio,
        inbox: !project,
        project,
        section,
        parent: parent ? parent.id : null,
        labels: labels.multi_select.map((x) => x.name),
        deadline: t.deadline ?? null,
        ext: '',
      });
      return id;
    },

    /** ch: alleen gewijzigde velden; full: de taak na wijziging. Geeft de id terug. */
    async update(t: ViewTask, ch: Partial<ViewTask>, full: ViewTask): Promise<string> {
      const p: Record<string, unknown> = {};
      const change: Partial<ViewTask> = {};
      if ('title' in ch) {
        p.Taak = { title: rich(ch.title) };
        change.title = ch.title ?? '';
      }
      if ('notes' in ch) {
        p.Beschrijving = { rich_text: rich(ch.notes) };
        change.notes = ch.notes ?? '';
      }
      if ('prio' in ch) {
        p.Prioriteit = { select: { name: `P${ch.prio}` } };
        change.prio = ch.prio;
      }
      if ('labels' in ch) {
        const labels = labelsProp(ch.labels ?? []);
        p.Labels = labels;
        change.labels = labels.multi_select.map((x) => x.name);
      }
      if ('due' in ch || 'time' in ch) {
        p.Datum = dateProp(full.due, full.time);
        change.due = full.due;
        change.time = full.due ? full.time : null;
      }
      if ('rep' in ch) {
        p.Herhaling = { rich_text: rich(ch.rep) };
        change.rep = ch.rep ?? '';
      }
      if ('deadline' in ch) {
        p.Deadline = dateProp(ch.deadline);
        change.deadline = ch.deadline ?? null;
      }
      if ('project' in ch) {
        if (isFolderId(ch.project)) throw plainError('Een map bevat alleen projecten. Kies een project in de map.');
        p.Project = relation(ch.project);
        change.project = ch.project ?? null;
        change.inbox = !ch.project;
      }
      if ('section' in ch || 'project' in ch) {
        const section = full.project ? (full.section ?? '').trim() : '';
        p.Sectie = { rich_text: rich(section) };
        change.section = section;
      }
      if ('parent' in ch) {
        p.Hoofdtaak = relation(ch.parent);
        change.parent = ch.parent ?? null;
      }
      if (Object.keys(p).length) {
        await patch(t.id, p);
        local(t.id, change);
      }
      return t.id;
    },

    /** Geeft {recurred, due, time} terug. Een terugkerende taak schuift door in plaats van af te gaan. */
    async complete(t: ViewTask): Promise<{ recurred: boolean; due?: string; time?: string | null }> {
      if (t.rep) {
        const n = Repeat.next(t.due, t.rep);
        if (!n) throw fail('rep_unknown');
        const time = n.time || t.time || null;
        await patch(t.id, { Datum: dateProp(n.due, time) });
        local(t.id, { due: n.due, time });
        return { recurred: true, due: n.due, time };
      }
      await patch(t.id, { Klaar: { checkbox: true }, 'Afgerond op': dateProp(ymd(new Date())) });
      return { recurred: false };
    },
    async reopen(t: ViewTask, prev?: { recurred?: boolean; due: string | null; time: string | null }): Promise<void> {
      if (prev?.recurred) {
        await patch(t.id, { Datum: dateProp(prev.due, prev.time) });
        local(t.id, { due: prev.due, time: prev.time });
      } else {
        await patch(t.id, { Klaar: { checkbox: false }, 'Afgerond op': { date: null } });
      }
    },
    async reschedule(t: ViewTask, due: string, time?: string | null): Promise<void> {
      await patch(t.id, { Datum: dateProp(due, time ?? null) });
      local(t.id, { due, time: time ?? null });
    },
    async clearDue(t: ViewTask): Promise<void> {
      await patch(t.id, { Datum: { date: null } });
      local(t.id, { due: null, time: null });
    },
    async setRepeat(t: ViewTask, rep: string): Promise<void> {
      await patch(t.id, { Herhaling: { rich_text: rich(rep) } });
      local(t.id, { rep: rep || '' });
    },

    async renameProject(id: string, name: string): Promise<void> {
      if (isFolderId(id)) throw plainError('Een map hernoem je in Notion, bij de keuzelijst Map.');
      await patch(id, { Naam: { title: rich(name) } });
    },
    async moveProject(id: string, parent: string | null, order: number, parentChanged: boolean): Promise<void> {
      if (isFolderId(id)) {
        if (parentChanged) throw plainError('Een map kan niet in een project of andere map.');
        return; // de volgorde van de mappen ligt vast
      }
      const p: Record<string, unknown> = { Volgorde: { number: order } };
      if (parentChanged) {
        if (parent && !isFolderId(parent)) throw plainError('Projecten kunnen alleen direct in een map staan.');
        p.Map = { select: parent ? { name: parent.slice(4) } : null };
      }
      await patch(id, p);
    },
    /** sections: de volledige lijst namen in de gewenste volgorde. */
    async addSection(id: string, sections: string[]): Promise<void> {
      if (isFolderId(id)) throw plainError('Een map heeft geen secties. Kies een project.');
      await patch(id, { Secties: { rich_text: rich(sections.join(', ')) } });
    },

    async comments(t: ViewTask): Promise<{ text: string; who: string; when: string }[]> {
      const out: { text: string; who: string; when: string }[] = [];
      let cursor = '';
      for (let n = 0; n < 5; n++) {
        const r = await api('GET', `comments?block_id=${t.id}&page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ''}`).catch(noComments);
        for (const c of r.results ?? []) {
          const body = text(c.rich_text).trim();
          const d = new Date(c.created_time);
          const when = Number.isNaN(d.getTime()) ? '' : `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
          if (body) out.push({ text: body, who: '', when });
        }
        if (!r.has_more || !r.next_cursor) break;
        cursor = r.next_cursor;
      }
      return out;
    },
    async addComment(t: ViewTask, body: string): Promise<void> {
      writes++;
      await api('POST', 'comments', { parent: { page_id: t.id }, rich_text: rich(String(body).slice(0, 2000)) }, true).catch(noComments);
    },

    nextDate: (due: string | null, rep: string) => Repeat.next(due, rep),
    isTriage: (_t: ViewTask) => false,
    errText(e: Partial<StoreError> | null | undefined): string {
      const detail = e?.message && e.message !== e.code ? ` (${String(e.message).slice(0, 160)})` : '';
      switch (e?.code) {
        case 'plain':
          return e.message ?? '';
        case 'rep_unknown':
          return `Ik begrijp deze herhaling niet. Voorbeelden: ${Repeat.examples}.`;
        case 'no_token':
          return 'Deze app is nog niet met Notion verbonden.';
        case 'no_database':
          return 'De sleutel werkt, maar ik zie de databases met taken en projecten niet. Deel ze in Notion met de koppeling en probeer het opnieuw.';
        case 'offline':
          return 'Geen verbinding. Wijzigen kan weer zodra je online bent.';
        case 'network':
          return 'De server is niet bereikbaar. Probeer het zo opnieuw.';
        case 'unauthorized':
          return 'Notion accepteert de sleutel niet (meer). Verbind opnieuw via de knop Notion.';
        case 'restricted':
          return `De Notion-koppeling mag dit niet. Controleer in Notion wat de koppeling mag${detail}.`;
        case 'not_found':
          return 'Notion kan dit niet vinden. Is de database gedeeld met de koppeling, of is dit al verwijderd?';
        case 'rate_limited':
          return 'Notion heeft het even druk. Probeer het over een paar tellen opnieuw.';
        case 'unavailable':
          return 'Notion reageert even niet. Probeer het over een paar tellen opnieuw.';
        case 'validation':
          return `Notion weigerde dit${detail}.`;
        default:
          return `Er ging iets mis${e?.message ? `: ${String(e.message).slice(0, 160)}` : '.'}`;
      }
    },
    ambiguous: (e: Partial<StoreError> | null | undefined) => !!e?.ambiguous,

    // ── Niet in het oorspronkelijke artifact ────────────────────────────────

    /** parent: een map ("map:Naam") of null. Geeft de id van het nieuwe project terug. */
    async addProject(name: string, parent: string | null): Promise<string> {
      if (!config) throw fail('no_token');
      if (parent && !isFolderId(parent)) throw plainError('Projecten kunnen alleen direct in een map staan.');
      const order = projects.reduce((m, p) => (!isFolderId(p.id) && p.parent === parent && p.order !== null ? Math.max(m, p.order) : m), 0) + 10;
      const properties: Record<string, unknown> = { Naam: { title: rich(name) }, Volgorde: { number: order } };
      if (parent) properties.Map = { select: { name: parent.slice(4) } };
      writes++;
      const page = await api('POST', 'pages', { parent: { database_id: config.projects }, properties }, true);
      const project: ViewProject = { id: norm(page.id), name, parent, order, sections: [], done: false };
      made.set(project.id, { project, ts: Date.now() });
      projects.push(project);
      return project.id;
    },
    /** Zet een taak met zijn subtaken in de prullenbak van Notion; geeft de ids terug voor `restore`. */
    async deleteTask(id: string): Promise<string[]> {
      const ids = [id, ...descendants(id)];
      await trash(ids);
      return ids;
    },
    /** Zet een project met zijn open taken in de prullenbak van Notion; de taken eerst. */
    async deleteProject(id: string): Promise<string[]> {
      if (isFolderId(id)) throw plainError('Een map verwijder je in Notion, bij de keuzelijst Map.');
      const own = [...tasks.values()].filter((t) => t.project === id).map((t) => t.id);
      await trash(own);
      try {
        await trash([id]);
      } catch (e) {
        throw Object.assign(e as StoreError, { done: own });
      }
      return [id, ...own];
    },
    /** Haalt pagina's terug uit de prullenbak van Notion. */
    async restore(ids: string[]): Promise<void> {
      await each(ids, (id) => setTrash(id, false).then(() => void gone.delete(id)));
    },
  };
}

export type Store = ReturnType<typeof makeStore>;

/** De taken uit de vroegere eigen opslag van de app, voor een reservekopie. Leeg als die er niet is. */
export async function oldBackup(): Promise<unknown[]> {
  const saved = await dbGet<{ entities?: Record<string, { deleted?: boolean }> }>('state');
  return saved?.entities ? Object.values(saved.entities).filter((e) => e && !e.deleted) : [];
}
