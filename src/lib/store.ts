import { dbGet, dbSet } from './db';
import type { Entity, Label, Project, Task } from './types';

/**
 * De gegevens op dit apparaat: alle records, plus welke nog naar de server moeten.
 * Elk record heeft een tijdstempel; bij synchronisatie wint de nieuwste versie.
 */
export interface State {
  entities: Record<string, Entity>;
  /** Id's met wijzigingen die nog niet naar de server zijn gestuurd. */
  dirty: Record<string, true>;
  /** Tot welk servervolgnummer we al bij zijn. */
  cursor: number;
}

let state: State = { entities: {}, dirty: {}, cursor: 0 };
const localListeners = new Set<() => void>();
const remoteListeners = new Set<() => void>();

export const getState = () => state;

/** Wordt aangeroepen na elke wijziging die op dit apparaat is gemaakt. */
export function onLocalChange(fn: () => void): () => void {
  localListeners.add(fn);
  return () => localListeners.delete(fn);
}

/** Wordt aangeroepen wanneer er wijzigingen van een ander apparaat zijn binnengekomen. */
export function onRemoteChange(fn: () => void): () => void {
  remoteListeners.add(fn);
  return () => remoteListeners.delete(fn);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastStamp = 0;

function setState(next: State, origin: 'local' | 'remote' | 'none') {
  state = next;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 150);
  if (origin === 'local') localListeners.forEach((l) => l());
  if (origin === 'remote') remoteListeners.forEach((l) => l());
}

export function flush(): Promise<void> {
  clearTimeout(saveTimer);
  return dbSet('state', state);
}

export async function loadState(): Promise<void> {
  const saved = await dbGet<State>('state');
  if (saved?.entities) {
    // Verwijderde records die al gesynchroniseerd zijn hoeven we niet te bewaren.
    const entities: Record<string, Entity> = {};
    for (const e of Object.values(saved.entities)) {
      if (!e.deleted || saved.dirty[e.id]) entities[e.id] = e;
    }
    state = { entities, dirty: saved.dirty ?? {}, cursor: saved.cursor ?? 0 };
    for (const e of Object.values(entities)) lastStamp = Math.max(lastStamp, e.updatedAt);
  }
}

/** Tijdstempel die altijd oploopt, ook als de systeemklok terugspringt. */
export function stamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

export function newId(): string {
  return crypto.randomUUID();
}

/** Schrijft records weg: nieuwe tijdstempel, en gemarkeerd om te versturen. */
export function put(changes: Entity[]) {
  if (!changes.length) return;
  const entities = { ...state.entities };
  const dirty = { ...state.dirty };
  for (const e of changes) {
    entities[e.id] = { ...e, updatedAt: stamp() } as Entity;
    dirty[e.id] = true;
  }
  setState({ ...state, entities, dirty }, 'local');
}

/** Verwerkt wat de server terugstuurt. De nieuwste versie wint. */
export function applyRemote(records: Entity[], cursor: number, pushed: Entity[]) {
  const entities = { ...state.entities };
  const dirty = { ...state.dirty };
  for (const p of pushed) {
    // Alleen schoon als het record sinds het versturen niet opnieuw is gewijzigd.
    if (entities[p.id]?.updatedAt === p.updatedAt) delete dirty[p.id];
  }
  let changed = false;
  for (const r of records) {
    const local = entities[r.id];
    if (!local || r.updatedAt >= local.updatedAt) {
      if (!local || r.updatedAt > local.updatedAt) changed = true;
      entities[r.id] = r;
      delete dirty[r.id];
      lastStamp = Math.max(lastStamp, r.updatedAt);
    }
  }
  setState({ entities, dirty, cursor }, changed ? 'remote' : 'none');
}

/** Markeert alles als te versturen; nodig wanneer synchronisatie voor het eerst wordt aangezet. */
export function markAllDirty() {
  const dirty: Record<string, true> = {};
  for (const id of Object.keys(state.entities)) dirty[id] = true;
  setState({ ...state, dirty, cursor: 0 }, 'none');
}

/** Voegt items uit een bestand toe aan wat er al is. Items met een bekend id worden bijgewerkt. */
export function importEntities(entities: Entity[]) {
  put(entities.map((e) => ({ ...e, deleted: false })));
}

/** Vervangt alles door de inhoud van een reservekopie. */
export function replaceAll(entities: Entity[]) {
  const incoming = new Set(entities.map((e) => e.id));
  // Wat niet in de kopie zit, wordt als verwijderd gemarkeerd zodat andere apparaten volgen.
  const removed = Object.values(state.entities)
    .filter((e) => !incoming.has(e.id))
    .map((e) => ({ ...e, deleted: true }));
  put([...removed, ...entities]);
}

// ── Lezen ────────────────────────────────────────────────────────────────────

export function all<K extends Entity['kind']>(kind: K): Extract<Entity, { kind: K }>[] {
  return Object.values(state.entities).filter(
    (e): e is Extract<Entity, { kind: K }> => e.kind === kind && !e.deleted,
  );
}

export function get<T extends Entity>(id: string | null | undefined): T | undefined {
  const e = id ? state.entities[id] : undefined;
  return e && !e.deleted ? (e as T) : undefined;
}

// ── Ongedaan maken ───────────────────────────────────────────────────────────

export type Undo = () => void;

function snapshot(ids: string[]): Undo {
  const before = ids.map((id) => state.entities[id]).filter(Boolean);
  return () => put(before);
}

function descendants(id: string): Task[] {
  const tasks = all('task');
  const out: Task[] = [];
  const walk = (pid: string) => {
    for (const t of tasks) {
      if (t.parentId === pid) {
        out.push(t);
        walk(t.id);
      }
    }
  };
  walk(id);
  return out;
}

export function deleteTask(id: string): Undo {
  const t = get<Task>(id);
  if (!t) return () => {};
  const group = [t, ...descendants(id)];
  const undo = snapshot(group.map((x) => x.id));
  put(group.map((x) => ({ ...x, deleted: true })));
  return undo;
}

/** Verwijdert een project met zijn secties en taken. Subprojecten schuiven een niveau op. */
export function deleteProject(id: string): Undo {
  const p = get<Project>(id);
  if (!p) return () => {};
  const related = Object.values(state.entities).filter(
    (e) => !e.deleted && (e.kind === 'task' || e.kind === 'section') && e.projectId === id,
  );
  const children = all('project').filter((c) => c.parentId === id);
  const undo = snapshot([id, ...related.map((x) => x.id), ...children.map((x) => x.id)]);
  put([
    { ...p, deleted: true },
    ...related.map((x) => ({ ...x, deleted: true })),
    ...children.map((c) => ({ ...c, parentId: p.parentId ?? null })),
  ]);
  return undo;
}

// ── Labels ───────────────────────────────────────────────────────────────────

const LABEL_COLORS = ['zee', 'heide', 'kaas', 'polder', 'tulp', 'klei', 'lei', 'mos', 'oranje', 'delft'];

/** Zoekt een label op naam (hoofdletters maken niet uit) en maakt het aan als het nog niet bestaat. */
export function ensureLabel(name: string): Label {
  const labels = all('label');
  const found = labels.find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (found) return found;
  const label: Label = {
    id: newId(),
    kind: 'label',
    updatedAt: 0,
    name,
    color: LABEL_COLORS[labels.length % LABEL_COLORS.length],
    order: labels.reduce((m, l) => Math.max(m, l.order), 0) + 1,
  };
  put([label]);
  return label;
}
