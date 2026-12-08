import { useMemo, useSyncExternalStore } from 'react';
import { dbGet, dbSet } from './db';
import { nextOccurrence, today } from './dates';
import { INBOX, type Entity, type Label, type Project, type Section, type Task } from './types';

export interface State {
  entities: Record<string, Entity>;
  /** Id's met wijzigingen die nog niet naar de server zijn gestuurd. */
  dirty: Record<string, true>;
  /** Tot welk servervolgnummer we al bij zijn. */
  cursor: number;
}

let state: State = { entities: {}, dirty: {}, cursor: 0 };
const listeners = new Set<() => void>();
const changeListeners = new Set<() => void>();

export const getState = () => state;

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Wordt aangeroepen na elke lokale wijziging (niet na het binnenhalen van serverdata). */
export function onLocalChange(fn: () => void): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastStamp = 0;

function setState(next: State, local: boolean) {
  state = next;
  listeners.forEach((l) => l());
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 150);
  if (local) changeListeners.forEach((l) => l());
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
    listeners.forEach((l) => l());
  }
}

// ── Klok: altijd oplopend, ook als de systeemklok terugspringt ───────────────

export function stamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

export function newId(): string {
  return crypto.randomUUID();
}

// ── Schrijven ────────────────────────────────────────────────────────────────

function write(changes: Entity[]) {
  if (!changes.length) return;
  const entities = { ...state.entities };
  const dirty = { ...state.dirty };
  for (const e of changes) {
    entities[e.id] = { ...e, updatedAt: stamp() } as Entity;
    dirty[e.id] = true;
  }
  setState({ ...state, entities, dirty }, true);
}

/** Verwerkt wat de server terugstuurt. De nieuwste versie wint. */
export function applyRemote(records: Entity[], cursor: number, pushed: Entity[]) {
  const entities = { ...state.entities };
  const dirty = { ...state.dirty };
  for (const p of pushed) {
    // Alleen schoon als het record sinds het versturen niet opnieuw is gewijzigd.
    if (entities[p.id]?.updatedAt === p.updatedAt) delete dirty[p.id];
  }
  for (const r of records) {
    const local = entities[r.id];
    if (!local || r.updatedAt >= local.updatedAt) {
      entities[r.id] = r;
      delete dirty[r.id];
      lastStamp = Math.max(lastStamp, r.updatedAt);
    }
  }
  setState({ entities, dirty, cursor }, false);
}

/** Markeert alles als te versturen; nodig wanneer synchronisatie voor het eerst wordt aangezet. */
export function markAllDirty() {
  const dirty: Record<string, true> = {};
  for (const id of Object.keys(state.entities)) dirty[id] = true;
  setState({ ...state, dirty, cursor: 0 }, false);
}

/** Voegt items uit een bestand toe aan wat er al is. Items met een bekend id worden bijgewerkt. */
export function importEntities(entities: Entity[]) {
  write(entities.map((e) => ({ ...e, deleted: false })));
}

export function replaceAll(entities: Entity[]) {
  const map: Record<string, Entity> = {};
  const dirty: Record<string, true> = {};
  // Bestaande records worden als verwijderd gemarkeerd zodat andere apparaten volgen.
  for (const e of Object.values(state.entities)) {
    map[e.id] = { ...e, deleted: true, updatedAt: stamp() };
    dirty[e.id] = true;
  }
  for (const e of entities) {
    map[e.id] = { ...e, updatedAt: stamp() };
    dirty[e.id] = true;
  }
  setState({ ...state, entities: map, dirty }, true);
}

// ── Lezen ────────────────────────────────────────────────────────────────────

export interface Data {
  projects: Project[];
  sections: Section[];
  tasks: Task[];
  labels: Label[];
  byId: Record<string, Entity>;
  /** Subtaken per oudertaak, op volgorde. */
  children: Record<string, Task[]>;
  /** Aantal openstaande taken per project (inclusief Postvak In). */
  openCount: Record<string, number>;
}

const byOrder = (a: { order: number; id: string }, b: { order: number; id: string }) =>
  a.order - b.order || (a.id < b.id ? -1 : 1);

function derive(entities: Record<string, Entity>): Data {
  const data: Data = {
    projects: [], sections: [], tasks: [], labels: [], byId: entities, children: {}, openCount: {},
  };
  for (const e of Object.values(entities)) {
    if (e.deleted) continue;
    if (e.kind === 'project') data.projects.push(e);
    else if (e.kind === 'section') data.sections.push(e);
    else if (e.kind === 'task') data.tasks.push(e);
    else data.labels.push(e);
  }
  data.projects.sort(byOrder);
  // Subprojecten direct na hun hoofdproject, zodat elke lijst vanzelf gegroepeerd is.
  const top = data.projects.filter((p) => !parentOf(data, p));
  data.projects = top.flatMap((p) => [p, ...data.projects.filter((c) => parentOf(data, c)?.id === p.id)]);
  data.sections.sort(byOrder);
  data.tasks.sort(byOrder);
  data.labels.sort(byOrder);
  for (const t of data.tasks) {
    if (t.parentId) (data.children[t.parentId] ??= []).push(t);
    if (!t.completedAt) data.openCount[t.projectId] = (data.openCount[t.projectId] ?? 0) + 1;
  }
  return data;
}

/** Het hoofdproject van een project, als dat (nog) bestaat. */
export function parentOf(data: Pick<Data, 'byId'>, project: Project): Project | null {
  const parent = project.parentId ? (data.byId[project.parentId] as Project | undefined) : undefined;
  return parent && parent.kind === 'project' && !parent.deleted && !parent.parentId ? parent : null;
}

export function useData(): Data {
  const entities = useSyncExternalStore(subscribe, () => state.entities);
  return useMemo(() => derive(entities), [entities]);
}

export function getData(): Data {
  return derive(state.entities);
}

const get = <T extends Entity>(id: string) => state.entities[id] as T | undefined;

function nextOrder(list: { order: number }[]): number {
  return list.reduce((m, x) => Math.max(m, x.order), 0) + 1;
}

function allTasks(): Task[] {
  return Object.values(state.entities).filter((e): e is Task => e.kind === 'task' && !e.deleted);
}

function descendants(id: string, tasks = allTasks()): Task[] {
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

// ── Ongedaan maken ───────────────────────────────────────────────────────────

export type Undo = () => void;

function snapshot(ids: string[]): Undo {
  const before = ids.map((id) => state.entities[id]).filter(Boolean);
  return () => write(before);
}

// ── Taken ────────────────────────────────────────────────────────────────────

export type NewTask = Partial<Omit<Task, 'id' | 'kind' | 'updatedAt' | 'createdAt'>> & { content: string };

export function addTask(input: NewTask): Task {
  const projectId = input.projectId ?? INBOX;
  const sectionId = input.sectionId ?? null;
  const parentId = input.parentId ?? null;
  const siblings = allTasks().filter(
    (t) => t.projectId === projectId && t.sectionId === sectionId && t.parentId === parentId,
  );
  const task: Task = {
    id: newId(),
    kind: 'task',
    updatedAt: 0,
    createdAt: Date.now(),
    content: input.content,
    description: input.description ?? '',
    projectId,
    sectionId,
    parentId,
    order: input.order ?? nextOrder(siblings),
    priority: input.priority ?? 4,
    due: input.due ?? null,
    labels: input.labels ?? [],
    completedAt: null,
  };
  write([task]);
  return task;
}

export function updateTask(id: string, patch: Partial<Task>) {
  const t = get<Task>(id);
  if (t) write([{ ...t, ...patch }]);
}

/** Rondt een taak af. Herhalende taken schuiven door naar de volgende datum. */
export function completeTask(id: string): { undo: Undo; next: string | null } | null {
  const t = get<Task>(id);
  if (!t) return null;
  if (t.due?.recurrence) {
    const undo = snapshot([id]);
    const next = nextOccurrence(t.due, today());
    write([{ ...t, due: { ...t.due, date: next } }]);
    return { undo, next };
  }
  const open = [t, ...descendants(id)].filter((x) => !x.completedAt);
  const undo = snapshot(open.map((x) => x.id));
  const at = Date.now();
  write(open.map((x) => ({ ...x, completedAt: at })));
  return { undo, next: null };
}

export function uncompleteTask(id: string) {
  const t = get<Task>(id);
  if (!t) return;
  const changes: Task[] = [{ ...t, completedAt: null }];
  // Een open subtaak onder een afgeronde taak zou onzichtbaar zijn: heropen ook de ouders.
  let parent = t.parentId ? get<Task>(t.parentId) : undefined;
  while (parent) {
    if (parent.completedAt) changes.push({ ...parent, completedAt: null });
    parent = parent.parentId ? get<Task>(parent.parentId) : undefined;
  }
  write(changes);
}

export function deleteTask(id: string): Undo {
  const t = get<Task>(id);
  if (!t) return () => {};
  const all = [t, ...descendants(id)];
  const undo = snapshot(all.map((x) => x.id));
  write(all.map((x) => ({ ...x, deleted: true })));
  return undo;
}

export function moveTask(id: string, projectId: string, sectionId: string | null) {
  const t = get<Task>(id);
  if (!t || (t.projectId === projectId && t.sectionId === sectionId && !t.parentId)) return;
  const siblings = allTasks().filter(
    (x) => x.projectId === projectId && x.sectionId === sectionId && !x.parentId,
  );
  write([
    { ...t, projectId, sectionId, parentId: null, order: nextOrder(siblings) },
    ...descendants(id).map((x) => ({ ...x, projectId, sectionId })),
  ]);
}

/** Legt de volgorde vast zoals in de meegegeven lijst. */
export function reorder(ids: string[]) {
  const changes: Entity[] = [];
  ids.forEach((id, i) => {
    const e = state.entities[id];
    if (e && 'order' in e && e.order !== i + 1) changes.push({ ...e, order: i + 1 });
  });
  write(changes);
}

// ── Projecten en secties ─────────────────────────────────────────────────────

export function addProject(name: string, color: string, favorite = false, parentId: string | null = null): Project {
  const projects = Object.values(state.entities).filter((e): e is Project => e.kind === 'project' && !e.deleted);
  const p: Project = {
    id: newId(),
    kind: 'project',
    updatedAt: 0,
    createdAt: Date.now(),
    name,
    color,
    order: nextOrder(projects),
    favorite,
    archived: false,
    parentId,
  };
  write([p]);
  return p;
}

export function updateProject(id: string, patch: Partial<Project>) {
  const p = get<Project>(id);
  if (p) write([{ ...p, ...patch }]);
}

export function deleteProject(id: string): Undo {
  const p = get<Project>(id);
  if (!p) return () => {};
  const related = Object.values(state.entities).filter(
    (e) => !e.deleted && (e.kind === 'task' || e.kind === 'section') && e.projectId === id,
  );
  const all = [p, ...related];
  const undo = snapshot(all.map((x) => x.id));
  write(all.map((x) => ({ ...x, deleted: true })));
  return undo;
}

export function addSection(projectId: string, name: string): Section {
  const sections = Object.values(state.entities).filter(
    (e): e is Section => e.kind === 'section' && !e.deleted && e.projectId === projectId,
  );
  const s: Section = { id: newId(), kind: 'section', updatedAt: 0, projectId, name, order: nextOrder(sections) };
  write([s]);
  return s;
}

export function updateSection(id: string, patch: Partial<Section>) {
  const s = get<Section>(id);
  if (s) write([{ ...s, ...patch }]);
}

/** Verwijdert een sectie; de taken blijven in het project staan. */
export function deleteSection(id: string): Undo {
  const s = get<Section>(id);
  if (!s) return () => {};
  const tasks = allTasks().filter((t) => t.sectionId === id);
  const undo = snapshot([id, ...tasks.map((t) => t.id)]);
  write([{ ...s, deleted: true }, ...tasks.map((t) => ({ ...t, sectionId: null }))]);
  return undo;
}

// ── Labels ───────────────────────────────────────────────────────────────────

const LABEL_COLORS = ['zee', 'heide', 'kaas', 'polder', 'tulp', 'klei', 'lei', 'mos', 'oranje', 'delft'];

export function ensureLabel(name: string): Label {
  const labels = Object.values(state.entities).filter((e): e is Label => e.kind === 'label' && !e.deleted);
  const found = labels.find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (found) return found;
  const l: Label = {
    id: newId(),
    kind: 'label',
    updatedAt: 0,
    name,
    color: LABEL_COLORS[labels.length % LABEL_COLORS.length],
    order: nextOrder(labels),
  };
  write([l]);
  return l;
}

export function updateLabel(id: string, patch: Partial<Label>) {
  const l = get<Label>(id);
  if (l) write([{ ...l, ...patch }]);
}

export function deleteLabel(id: string): Undo {
  const l = get<Label>(id);
  if (!l) return () => {};
  const tasks = allTasks().filter((t) => t.labels.includes(id));
  const undo = snapshot([id, ...tasks.map((t) => t.id)]);
  write([{ ...l, deleted: true }, ...tasks.map((t) => ({ ...t, labels: t.labels.filter((x) => x !== id) }))]);
  return undo;
}
