export type Kind = 'project' | 'section' | 'task' | 'label';

interface Base {
  id: string;
  kind: Kind;
  /** Tijdstempel van de laatste wijziging; de nieuwste versie wint bij synchronisatie. */
  updatedAt: number;
  deleted?: boolean;
}

export interface Project extends Base {
  kind: 'project';
  name: string;
  color: string;
  order: number;
  favorite: boolean;
  archived: boolean;
  createdAt: number;
}

export interface Section extends Base {
  kind: 'section';
  projectId: string;
  name: string;
  order: number;
}

export interface Recurrence {
  every: number;
  unit: 'day' | 'week' | 'month' | 'year';
  /** 0 = zondag … 6 = zaterdag. Alleen bij unit 'week'. */
  weekdays?: number[];
}

export interface Due {
  /** YYYY-MM-DD in lokale tijd. */
  date: string;
  /** HH:MM */
  time?: string;
  recurrence?: Recurrence;
}

export type Priority = 1 | 2 | 3 | 4;

export interface Task extends Base {
  kind: 'task';
  content: string;
  description: string;
  projectId: string;
  sectionId: string | null;
  parentId: string | null;
  order: number;
  /** 1 = hoogste, 4 = geen. */
  priority: Priority;
  due: Due | null;
  /** Label-id's. */
  labels: string[];
  completedAt: number | null;
  createdAt: number;
}

export interface Label extends Base {
  kind: 'label';
  name: string;
  color: string;
  order: number;
}

export type Entity = Project | Section | Task | Label;

/** Vaste id van het Postvak In; bestaat niet als Project-record. */
export const INBOX = 'inbox';

export const COLORS: { id: string; name: string; hex: string }[] = [
  { id: 'delft', name: 'Delfts blauw', hex: '#2647c8' },
  { id: 'oranje', name: 'Oranje', hex: '#e8641b' },
  { id: 'tulp', name: 'Tulp', hex: '#d2385f' },
  { id: 'polder', name: 'Polder', hex: '#3d8b4f' },
  { id: 'zee', name: 'Zee', hex: '#1a8a94' },
  { id: 'kaas', name: 'Kaas', hex: '#d49a12' },
  { id: 'heide', name: 'Heide', hex: '#8552b8' },
  { id: 'klei', name: 'Klei', hex: '#a2603a' },
  { id: 'lei', name: 'Lei', hex: '#5d6878' },
  { id: 'mos', name: 'Mos', hex: '#6f7f2a' },
];

export function colorHex(id: string): string {
  return COLORS.find((c) => c.id === id)?.hex ?? COLORS[0].hex;
}
