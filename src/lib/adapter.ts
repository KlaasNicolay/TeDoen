/**
 * De opslaglaag van de interface. De pagina kent alleen het vaste takenformaat en de
 * functies hieronder; alles wat met de eigen database praat staat in dit bestand.
 *
 * Taak:    {id, title, notes, due "jjjj-mm-dd"|null, time "uu:mm"|null, rep zin, prio 1-4,
 *           inbox bool, project id|null, section naam, parent id|null, labels [namen], deadline datum|null}
 * Project: {id, name, parent id|null, order getal|null, sections [namen], done bool}
 *
 * De gegevens staan op dit apparaat (zie store.ts) en worden op de achtergrond gesynchroniseerd.
 * Daardoor slagen alle functies direct; ze geven toch een Promise terug, omdat de pagina dat verwacht.
 */
import { all, deleteProject, deleteTask, ensureLabel, get, loadState, newId, onRemoteChange, put, type Undo } from './store';
import { startSync } from './sync';
import { INBOX, type Due, type Label, type Project, type Recurrence, type Section, type Task } from './types';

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

/** Het deel van de herhalingsrekenaar van de pagina dat de opslaglaag nodig heeft. */
interface RepeatLike {
  next(due: string | null, rep: string): { due: string; time: string | null } | null;
  examples: string;
}

const WEEKDAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const PROJECT_COLORS = ['delft', 'oranje', 'tulp', 'polder', 'zee', 'kaas', 'heide', 'klei', 'lei', 'mos'];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Herhaling uit de vorige versie van de app (gestructureerd) als zin die de pagina begrijpt. */
export function legacyRep(r: Recurrence): string {
  const n = r.every > 1 ? `${r.every} ` : '';
  if (r.unit === 'day') return r.every > 1 ? `elke ${n}dagen` : 'elke dag';
  if (r.unit === 'week') {
    const days = r.weekdays ?? [];
    if ([...days].sort().join() === '1,2,3,4,5') return 'elke werkdag';
    // Meerdere losse weekdagen kent de pagina niet; de zin blijft leesbaar zodat je hem kunt aanpassen.
    if (days.length) return `elke ${days.map((d) => WEEKDAYS[d]).join(' en ')}`;
    return r.every > 1 ? `elke ${n}weken` : 'elke week';
  }
  if (r.unit === 'month') {
    if (r.nth) return `elke ${r.nth.n}e ${WEEKDAYS[r.nth.weekday]}`;
    return r.every > 1 ? `elke ${n}maanden` : 'elke maand';
  }
  return r.every > 1 ? `elke ${n}jaar` : 'elk jaar';
}

const repOf = (t: Task) => t.rep ?? (t.due?.recurrence ? legacyRep(t.due.recurrence) : '');

function labelNames(ids: string[]): string[] {
  return ids.map((id) => get<Label>(id)?.name).filter((n): n is string => !!n);
}

function sectionsOf(projectId: string): Section[] {
  return all('section')
    .filter((s) => s.projectId === projectId)
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

/** Zoekt een sectie op naam binnen een project en maakt hem aan als hij nog niet bestaat. */
function sectionId(projectId: string | null, name: string): string | null {
  if (!projectId || !name.trim()) return null;
  const sections = sectionsOf(projectId);
  const found = sections.find((s) => same(s.name, name));
  if (found) return found.id;
  const section: Section = {
    id: newId(),
    kind: 'section',
    updatedAt: 0,
    projectId,
    name: name.trim(),
    order: sections.reduce((m, s) => Math.max(m, s.order), 0) + 1,
  };
  put([section]);
  return section.id;
}

function toView(t: Task): ViewTask {
  const project = t.projectId !== INBOX && get<Project>(t.projectId) ? t.projectId : null;
  return {
    id: t.id,
    title: t.content || '(zonder titel)',
    notes: t.description ?? '',
    due: t.due?.date ?? null,
    time: t.due?.time ?? null,
    rep: repOf(t),
    prio: t.priority,
    inbox: !project,
    project,
    section: (project && get<Section>(t.sectionId)?.name) || '',
    parent: t.parentId,
    labels: labelNames(t.labels),
    deadline: t.deadline ?? null,
    ext: '',
  };
}

function makeDue(due: string | null, time: string | null): Due | null {
  if (!due) return null;
  return time ? { date: due, time } : { date: due };
}

/**
 * Past wijzigingen toe op een taak. Een taak uit de vorige versie wordt daarbij omgezet:
 * de herhaling verhuist van `due.recurrence` naar de zin in `rep`, zodat hij niet verloren gaat.
 */
function save(id: string, patch: Partial<Task>) {
  const t = get<Task>(id);
  if (!t) return;
  const base: Task = { ...t, rep: repOf(t), due: makeDue(t.due?.date ?? null, t.due?.time ?? null) };
  put([{ ...base, ...patch }]);
}

export function makeStore(Repeat: RepeatLike) {
  let writes = 0;
  const done = <T>(value?: T) => Promise.resolve(value as T);

  return {
    dbName: 'TeDoen',
    /** Er is geen losse database om een taak in te openen; de pagina laat die link dan weg. */
    taskUrl: null as null | ((t: ViewTask) => string),
    projectUrl: null as null | ((id: string) => string),

    init(): Promise<boolean> {
      return loadState().then(() => {
        startSync();
        return true;
      });
    },
    writes: () => writes,
    /** Laat de pagina weten dat een ander apparaat iets heeft gewijzigd. */
    onRemote: (fn: () => void) => onRemoteChange(fn),

    load(): Promise<{ tasks: ViewTask[]; projects: ViewProject[] }> {
      const projects: ViewProject[] = all('project').map((p) => ({
        id: p.id,
        name: p.name || 'Naamloos',
        parent: p.parentId ?? null,
        order: Number.isFinite(p.order) ? p.order : null,
        sections: sectionsOf(p.id).map((s) => s.name),
        done: !!p.archived,
      }));
      const tasks = all('task')
        .filter((t) => !t.completedAt)
        .map(toView);
      const ids = new Set(tasks.map((t) => t.id));
      for (const t of tasks) if (t.parent && !ids.has(t.parent)) t.parent = null;
      return done({ tasks, projects });
    },

    /** t in het vaste takenformaat; geeft de nieuwe id terug. */
    add(t: Partial<ViewTask> & { title: string }): Promise<string> {
      writes++;
      const parent = get<Task>(t.parent);
      const projectId = parent ? parent.projectId : (t.project ?? INBOX);
      const id = newId();
      const task: Task = {
        id,
        kind: 'task',
        updatedAt: 0,
        createdAt: Date.now(),
        content: t.title,
        description: t.notes ?? '',
        projectId,
        sectionId: parent ? parent.sectionId : sectionId(t.project ?? null, t.section ?? ''),
        parentId: parent ? parent.id : null,
        order: all('task').reduce((m, x) => Math.max(m, x.order), 0) + 1,
        priority: ([1, 2, 3, 4].includes(t.prio ?? 4) ? (t.prio ?? 4) : 4) as Task['priority'],
        due: makeDue(t.due ?? null, t.time ?? null),
        labels: (t.labels ?? []).map((name) => ensureLabel(name).id),
        completedAt: null,
        deadline: t.deadline ?? null,
        rep: t.rep ?? '',
      };
      put([task]);
      return done(id);
    },

    /** ch: alleen gewijzigde velden; full: de taak na wijziging. Geeft de id terug. */
    update(t: ViewTask, ch: Partial<ViewTask>, full: ViewTask): Promise<string> {
      writes++;
      const patch: Partial<Task> = {};
      if ('title' in ch) patch.content = ch.title ?? '';
      if ('notes' in ch) patch.description = ch.notes ?? '';
      if ('prio' in ch) patch.priority = ch.prio as Task['priority'];
      if ('labels' in ch) patch.labels = (ch.labels ?? []).map((name) => ensureLabel(name).id);
      if ('due' in ch || 'time' in ch) patch.due = makeDue(full.due, full.time);
      if ('rep' in ch) patch.rep = ch.rep ?? '';
      if ('deadline' in ch) patch.deadline = ch.deadline ?? null;
      if ('project' in ch) {
        patch.projectId = ch.project ?? INBOX;
        patch.sectionId = null;
      }
      if ('section' in ch || 'project' in ch) patch.sectionId = sectionId(full.project, full.section ?? '');
      if ('parent' in ch) patch.parentId = ch.parent ?? null;
      save(t.id, patch);
      return done(t.id);
    },

    /** Geeft {recurred, due, time} terug. Een terugkerende taak schuift door in plaats van af te gaan. */
    complete(t: ViewTask): Promise<{ recurred: boolean; due?: string; time?: string | null }> {
      writes++;
      if (t.rep) {
        const n = Repeat.next(t.due, t.rep);
        if (!n) return Promise.reject(Object.assign(new Error('Herhaling niet begrepen'), { code: 'rep_unknown' }));
        const time = n.time || t.time || null;
        save(t.id, { due: makeDue(n.due, time) });
        return done({ recurred: true, due: n.due, time });
      }
      save(t.id, { completedAt: Date.now() });
      return done({ recurred: false });
    },
    reopen(t: ViewTask, prev?: { recurred?: boolean; due: string | null; time: string | null }): Promise<void> {
      writes++;
      if (prev?.recurred) save(t.id, { due: makeDue(prev.due, prev.time) });
      else save(t.id, { completedAt: null });
      return done();
    },
    reschedule(t: ViewTask, due: string, time?: string | null): Promise<void> {
      writes++;
      save(t.id, { due: makeDue(due, time ?? null) });
      return done();
    },
    clearDue(t: ViewTask): Promise<void> {
      writes++;
      save(t.id, { due: null });
      return done();
    },
    setRepeat(t: ViewTask, rep: string): Promise<void> {
      writes++;
      save(t.id, { rep: rep || '' });
      return done();
    },

    renameProject(id: string, name: string): Promise<void> {
      writes++;
      const p = get<Project>(id);
      if (p) put([{ ...p, name }]);
      return done();
    },
    moveProject(id: string, parent: string | null, order: number, parentChanged: boolean): Promise<void> {
      writes++;
      const p = get<Project>(id);
      if (p) put([{ ...p, order, parentId: parentChanged ? parent : (p.parentId ?? null) }]);
      return done();
    },
    /** sections: de volledige lijst namen in de gewenste volgorde. Nieuwe namen worden aangemaakt. */
    addSection(id: string, sections: string[]): Promise<void> {
      writes++;
      sections.forEach((name, i) => {
        const sid = sectionId(id, name);
        const s = get<Section>(sid);
        if (s && s.order !== i + 1) put([{ ...s, order: i + 1 }]);
      });
      return done();
    },

    comments(t: ViewTask): Promise<{ text: string; who: string; when: string }[]> {
      const list = get<Task>(t.id)?.comments ?? [];
      const local = (at: number) => {
        const d = new Date(at - new Date(at).getTimezoneOffset() * 60000);
        return d.toISOString().slice(0, 16);
      };
      return done(list.map((c) => ({ text: c.text, who: '', when: local(c.at) })));
    },
    addComment(t: ViewTask, text: string): Promise<void> {
      writes++;
      const task = get<Task>(t.id);
      if (task) save(t.id, { comments: [...(task.comments ?? []), { text: String(text).slice(0, 2000), at: Date.now() }] });
      return done();
    },

    nextDate: (due: string | null, rep: string) => Repeat.next(due, rep),
    isTriage: (_t: ViewTask) => false,
    errText(e: { code?: string; message?: string } | null | undefined): string {
      if (e?.code === 'plain') return e.message ?? '';
      if (e?.code === 'rep_unknown') return `Ik begrijp deze herhaling niet. Voorbeelden: ${Repeat.examples}.`;
      return `Er ging iets mis${e?.message ? `: ${String(e.message).slice(0, 160)}` : '.'}`;
    },
    ambiguous: (_e: unknown) => false,

    // ── Niet in het artifact: daar deed je dit in de database zelf ──────────────

    addProject(name: string, parent: string | null): Promise<string> {
      writes++;
      const projects = all('project');
      const siblings = projects.filter((p) => (p.parentId ?? null) === parent);
      const project: Project = {
        id: newId(),
        kind: 'project',
        updatedAt: 0,
        createdAt: Date.now(),
        name,
        color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
        order: siblings.reduce((m, p) => Math.max(m, Number.isFinite(p.order) ? p.order : 0), 0) + 10,
        favorite: false,
        archived: false,
        parentId: parent,
      };
      put([project]);
      return done(project.id);
    },
    /** Verwijdert een project met zijn taken; de teruggegeven functie maakt dat ongedaan. */
    deleteProject(id: string): Undo {
      writes++;
      return deleteProject(id);
    },
    /** Verwijdert een taak met zijn subtaken; de teruggegeven functie maakt dat ongedaan. */
    deleteTask(id: string): Undo {
      writes++;
      return deleteTask(id);
    },
  };
}

export type Store = ReturnType<typeof makeStore>;
