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
  /** Project waar dit project onder valt (één niveau diep). */
  parentId?: string | null;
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
  /** Alleen bij unit 'month': de n-de weekdag van de maand, bijvoorbeeld de 1e donderdag. */
  nth?: { n: number; weekday: number };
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
  /** Uiterste datum (YYYY-MM-DD), los van de datum waarop je eraan wilt werken. */
  deadline?: string | null;
  /**
   * Herhaling als Nederlandse zin, bijvoorbeeld "elke maandag". Dit is de vorm waarmee de interface werkt.
   * Oudere taken hebben in plaats hiervan `due.recurrence`; de opslaglaag vertaalt die bij het lezen.
   */
  rep?: string;
  comments?: Comment[];
}

export interface Comment {
  text: string;
  /** Tijdstip in milliseconden. */
  at: number;
}

export interface Label extends Base {
  kind: 'label';
  name: string;
  color: string;
  order: number;
}

export type Entity = Project | Section | Task | Label;

/** Vaste id van de Inbox; bestaat niet als Project-record. */
export const INBOX = 'inbox';

/** De id's blijven zoals ze in bestaande gegevens staan; alleen naam en tint zijn veranderd. */
export const COLORS: { id: string; name: string; hex: string }[] = [
  { id: 'delft', name: 'Blauw', hex: '#3867e0' },
  { id: 'oranje', name: 'Oranje', hex: '#e8702a' },
  { id: 'tulp', name: 'Rood', hex: '#dc3b4b' },
  { id: 'polder', name: 'Groen', hex: '#2f9e5b' },
  { id: 'zee', name: 'Turquoise', hex: '#1b9aa0' },
  { id: 'kaas', name: 'Geel', hex: '#d9a514' },
  { id: 'heide', name: 'Paars', hex: '#8257d6' },
  { id: 'klei', name: 'Bruin', hex: '#a2663f' },
  { id: 'lei', name: 'Grijs', hex: '#6b7280' },
  { id: 'mos', name: 'Olijf', hex: '#7a8a2e' },
];

export function colorHex(id: string): string {
  return COLORS.find((c) => c.id === id)?.hex ?? COLORS[0].hex;
}
