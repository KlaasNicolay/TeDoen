import type { Due, Recurrence } from './types';

export const WEEKDAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
export const MONTHS = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];
const MONTHS_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Lokale middernacht van een YYYY-MM-DD datum. */
export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today(): string {
  return toISO(new Date());
}

export function addDays(iso: string, n: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function addMonths(iso: string, n: number): string {
  const d = fromISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((fromISO(a).getTime() - fromISO(b).getTime()) / 86400000);
}

/** Eerstvolgende dag met deze weekdag, strikt na `from`. */
export function nextWeekday(from: string, weekday: number): string {
  const cur = fromISO(from).getDay();
  const delta = ((weekday - cur + 7) % 7) || 7;
  return addDays(from, delta);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Korte, relatieve datum: Vandaag, Morgen, Vrijdag, 12 dec, 3 jan 2028. */
export function formatDate(iso: string, now = today()): string {
  const diff = diffDays(iso, now);
  if (diff === 0) return 'Vandaag';
  if (diff === 1) return 'Morgen';
  if (diff === -1) return 'Gisteren';
  const d = fromISO(iso);
  if (diff > 1 && diff < 7) return cap(WEEKDAYS[d.getDay()]);
  const base = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return d.getFullYear() === fromISO(now).getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** Volledige datum: maandag 7 december. */
export function formatLong(iso: string): string {
  const d = fromISO(iso);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatDue(due: Due, now = today()): string {
  return due.time ? `${formatDate(due.date, now)} ${due.time}` : formatDate(due.date, now);
}

export function isOverdue(due: Due, now = today()): boolean {
  return due.date < now;
}

const UNIT_NL: Record<Recurrence['unit'], [string, string]> = {
  day: ['dag', 'dagen'],
  week: ['week', 'weken'],
  month: ['maand', 'maanden'],
  year: ['jaar', 'jaar'],
};

/** De n-de weekdag van een maand (maand als YYYY-MM-01); bestaat die niet, dan de laatste. */
export function nthWeekdayOfMonth(monthStart: string, n: number, weekday: number): string {
  const first = fromISO(monthStart);
  const offset = (weekday - first.getDay() + 7) % 7;
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  let day = 1 + offset + (n - 1) * 7;
  while (day > last) day -= 7;
  return toISO(new Date(first.getFullYear(), first.getMonth(), day));
}

export function describeRecurrence(r: Recurrence): string {
  if (r.unit === 'month' && r.nth) {
    const day = `${r.nth.n}e ${WEEKDAYS[r.nth.weekday]}`;
    return r.every > 1 ? `Elke ${r.every} maanden op de ${day}` : `Elke ${day}`;
  }
  if (r.unit === 'week' && r.weekdays?.length) {
    const days = [...r.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    if (days.join() === '1,2,3,4,5') return 'Elke werkdag';
    const names = days.map((d) => WEEKDAYS[d]);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}` : names[0];
    return r.every > 1 ? `Elke ${r.every} weken op ${list}` : `Elke ${list}`;
  }
  const [one, many] = UNIT_NL[r.unit];
  if (r.every === 1) return r.unit === 'year' ? 'Elk jaar' : `Elke ${one}`;
  return `Elke ${r.every} ${many}`;
}

function step(date: string, r: Recurrence): string {
  switch (r.unit) {
    case 'day':
      return addDays(date, r.every);
    case 'week': {
      if (!r.weekdays?.length) return addDays(date, 7 * r.every);
      let best = '';
      for (const wd of r.weekdays) {
        const cand = nextWeekday(date, wd);
        if (!best || cand < best) best = cand;
      }
      // Bij "elke 2 weken op maandag": sla de tussenliggende weken over zodra de week omslaat.
      if (r.every > 1 && weekStart(best) !== weekStart(date)) best = addDays(best, 7 * (r.every - 1));
      return best;
    }
    case 'month':
      if (r.nth) {
        // Eerst nog deze maand proberen (de datum kan vóór de n-de weekdag liggen), anders verder.
        const here = nthWeekdayOfMonth(date.slice(0, 8) + '01', r.nth.n, r.nth.weekday);
        if (here > date) return here;
        return nthWeekdayOfMonth(addMonths(date.slice(0, 8) + '01', r.every), r.nth.n, r.nth.weekday);
      }
      return addMonths(date, r.every);
    case 'year':
      return addMonths(date, 12 * r.every);
  }
}

function weekStart(iso: string): string {
  const d = fromISO(iso);
  return addDays(iso, -((d.getDay() + 6) % 7));
}

/** Volgende datum van een herhalende taak: altijd na vandaag, ook als de taak te laat was. */
export function nextOccurrence(due: Due, now = today()): string {
  if (!due.recurrence) return due.date;
  let d = step(due.date, due.recurrence);
  for (let i = 0; d <= now && i < 5000; i++) d = step(d, due.recurrence);
  return d;
}
