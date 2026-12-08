import { addDays, addMonths, fromISO, nextWeekday, nthWeekdayOfMonth, toISO, today as todayISO } from './dates';
import type { Due, Priority, Recurrence } from './types';

export type TokenType = 'date' | 'priority' | 'project' | 'label';

export interface Span {
  start: number;
  end: number;
  type: TokenType;
}

export interface Parsed {
  content: string;
  due: Due | null;
  priority: Priority | null;
  projectId: string | null;
  /** Labelnamen zoals getypt (zonder @). */
  labels: string[];
  spans: Span[];
}

export interface ParseContext {
  projects: { id: string; name: string }[];
  today?: string;
  /** Soorten die de gebruiker heeft weggeklikt en dus als gewone tekst gelden. */
  ignore?: Set<TokenType>;
}

const B = '(?<=^|\\s)'; // begin van een woord
const E = '(?=$|\\s|[,.!?])'; // einde van een woord

const WEEKDAY_MAP: Record<string, number> = {
  zondag: 0, maandag: 1, dinsdag: 2, woensdag: 3, donderdag: 4, vrijdag: 5, zaterdag: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
const WD = Object.keys(WEEKDAY_MAP).join('|');
/** Afkortingen gelden alleen binnen een herhaling ("elke ma"); los zijn het te gewone woorden. */
const WD_SHORT: Record<string, number> = { zo: 0, ma: 1, di: 2, wo: 3, do: 4, vr: 5, za: 6 };
const WD_ANY = `${WD}|${Object.keys(WD_SHORT).join('|')}`;
const weekdayOf = (w: string) => WEEKDAY_MAP[w.toLowerCase()] ?? WD_SHORT[w.toLowerCase()];

const MONTH_MAP: Record<string, number> = {
  januari: 0, jan: 0, january: 0,
  februari: 1, feb: 1, february: 1,
  maart: 2, mrt: 2, march: 2, mar: 2,
  april: 3, apr: 3,
  mei: 4, may: 4,
  juni: 5, jun: 5, june: 5,
  juli: 6, jul: 6, july: 6,
  augustus: 7, aug: 7, august: 7,
  september: 8, sep: 8, sept: 8,
  oktober: 9, okt: 9, october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};
const MON = Object.keys(MONTH_MAP).sort((a, b) => b.length - a.length).join('|');

const UNIT_MAP: Record<string, Recurrence['unit']> = {
  dag: 'day', dagen: 'day', day: 'day', days: 'day',
  week: 'week', weken: 'week', weeks: 'week',
  maand: 'month', maanden: 'month', month: 'month', months: 'month',
  jaar: 'year', jaren: 'year', year: 'year', years: 'year',
};
const UNITS = Object.keys(UNIT_MAP).sort((a, b) => b.length - a.length).join('|');
const EVERY = '(?:elke|iedere|ieder|elk|every)';

interface Found<T> {
  start: number;
  end: number;
  value: T;
}

function find<T>(text: string, pattern: string, map: (m: RegExpExecArray) => T | null): Found<T> | null {
  const re = new RegExp(B + pattern + E, 'giu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const value = map(m);
    if (value !== null) return { start: m.index, end: m.index + m[0].length, value };
  }
  return null;
}

/** Dag van de maand uit "elke 15e"; bepaalt de eerste datum, de herhaling zelf is gewoon maandelijks. */
let dayOfMonth: number | null = null;

function findRecurrence(text: string): Found<Recurrence> | null {
  dayOfMonth = null;
  return (
    find<Recurrence>(text, `${EVERY} (?:werkdag|weekday)`, () => ({ every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] })) ??
    find<Recurrence>(text, `${EVERY} ([1-5])e (${WD_ANY})`, (m) => ({
      every: 1,
      unit: 'month',
      nth: { n: parseInt(m[1]), weekday: weekdayOf(m[2]) },
    })) ??
    find<Recurrence>(text, `${EVERY} (\\d{1,2})e`, (m) => {
      const day = parseInt(m[1]);
      if (day < 1 || day > 31) return null;
      dayOfMonth = day;
      return { every: 1, unit: 'month' };
    }) ??
    find<Recurrence>(text, `${EVERY} (\\d+ )?(?:volgende? )?((?:${WD_ANY})(?:(?:, | en | and |, en )(?:${WD_ANY}))*)`, (m) => {
      const weekdays = [...new Set(m[2].toLowerCase().split(/, en |, | en | and /).map(weekdayOf))];
      return { every: m[1] ? Math.max(1, parseInt(m[1])) : 1, unit: 'week', weekdays };
    }) ??
    find<Recurrence>(text, `${EVERY} (\\d+ )?(${UNITS})`, (m) => ({
      every: m[1] ? Math.max(1, parseInt(m[1])) : 1,
      unit: UNIT_MAP[m[2].toLowerCase()],
    })) ??
    find<Recurrence>(text, '(dagelijks|daily|wekelijks|weekly|maandelijks|monthly|jaarlijks|yearly)', (m) => {
      const w = m[1].toLowerCase();
      const unit: Recurrence['unit'] =
        w === 'dagelijks' || w === 'daily' ? 'day'
        : w === 'wekelijks' || w === 'weekly' ? 'week'
        : w === 'maandelijks' || w === 'monthly' ? 'month'
        : 'year';
      return { every: 1, unit };
    })
  );
}

function validDate(y: number, m: number, d: number): string | null {
  const dt = new Date(y, m, d);
  return dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d ? toISO(dt) : null;
}

function findDate(text: string, now: string): Found<string> | null {
  const year = fromISO(now).getFullYear();
  const patterns: [string, (m: RegExpExecArray) => string | null][] = [
    ['(?:vandaag|vanavond|vanmiddag|today)', () => now],
    ['overmorgen', () => addDays(now, 2)],
    ['(?:morgen|morgenochtend|morgenavond|tomorrow)', () => addDays(now, 1)],
    ['(?:volgende week|next week)', () => nextWeekday(now, 1)],
    ['(?:volgende maand|next month)', () => addMonths(now.slice(0, 8) + '01', 1)],
    ['(?:(?:dit|het|this) )?weekend', () => (fromISO(now).getDay() === 6 ? now : nextWeekday(now, 6))],
    [
      `(?:over|in) (\\d+) (dag|dagen|days?|week|weken|weeks|maand|maanden|months?)`,
      (m) => {
        const n = parseInt(m[1]);
        const unit = UNIT_MAP[m[2].toLowerCase()];
        return unit === 'day' ? addDays(now, n) : unit === 'week' ? addDays(now, 7 * n) : addMonths(now, n);
      },
    ],
    [
      `(\\d{1,2}) (${MON})(?: (\\d{4}))?`,
      (m) => {
        const month = MONTH_MAP[m[2].toLowerCase()];
        const day = parseInt(m[1]);
        if (m[3]) return validDate(parseInt(m[3]), month, day);
        const d = validDate(year, month, day);
        return d && d < now ? validDate(year + 1, month, day) : d;
      },
    ],
    [
      `(\\d{1,2})[-/](\\d{1,2})(?:[-/](\\d{2}|\\d{4}))?`,
      (m) => {
        const day = parseInt(m[1]);
        const month = parseInt(m[2]) - 1;
        if (m[3]) return validDate(m[3].length === 2 ? 2000 + parseInt(m[3]) : parseInt(m[3]), month, day);
        const d = validDate(year, month, day);
        return d && d < now ? validDate(year + 1, month, day) : d;
      },
    ],
    [`(?:(?:aanstaande|komende|volgende|next|op) )?(${WD})`, (m) => nextWeekday(now, WEEKDAY_MAP[m[1].toLowerCase()])],
  ];
  for (const [p, fn] of patterns) {
    const f = find(text, p, fn);
    if (f) return f;
  }
  return null;
}

function findTime(text: string): Found<string> | null {
  const toTime = (h: string, min?: string) => {
    const hh = parseInt(h);
    const mm = min ? parseInt(min) : 0;
    return hh < 24 && mm < 60 ? `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` : null;
  };
  return (
    find(text, '(?:om|at) (\\d{1,2})(?:[:.](\\d{2}))?(?: ?uur| ?u)?', (m) => toTime(m[1], m[2])) ??
    find(text, '(\\d{1,2}):(\\d{2})(?: ?uur)?', (m) => toTime(m[1], m[2]))
  );
}

/** Eerste datum van een herhaling als er geen losse datum bij staat. */
function firstOccurrence(r: Recurrence, now: string): string {
  const month = now.slice(0, 8) + '01';
  if (r.unit === 'month' && r.nth) {
    const here = nthWeekdayOfMonth(month, r.nth.n, r.nth.weekday);
    return here >= now ? here : nthWeekdayOfMonth(addMonths(month, 1), r.nth.n, r.nth.weekday);
  }
  if (r.unit === 'month' && dayOfMonth) {
    // Een maand zonder die dag (de 31e in februari) valt terug op de laatste dag.
    const inMonth = (m: string) => {
      const d = fromISO(m);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return addDays(m, Math.min(dayOfMonth!, last) - 1);
    };
    return inMonth(month) >= now ? inMonth(month) : inMonth(addMonths(month, 1));
  }
  if (r.unit === 'week' && r.weekdays?.length) {
    const cur = fromISO(now).getDay();
    if (r.weekdays.includes(cur)) return now;
    return r.weekdays.map((wd) => nextWeekday(now, wd)).sort()[0];
  }
  return now;
}

export function parseQuickAdd(input: string, ctx: ParseContext): Parsed {
  const now = ctx.today ?? todayISO();
  const ignore = ctx.ignore ?? new Set<TokenType>();
  const spans: Span[] = [];
  // Gevonden stukken vervangen we door spaties, zodat posities gelijk blijven.
  let rest = input;
  const take = (f: { start: number; end: number }, type: TokenType) => {
    spans.push({ start: f.start, end: f.end, type });
    rest = rest.slice(0, f.start) + ' '.repeat(f.end - f.start) + rest.slice(f.end);
  };

  let projectId: string | null = null;
  if (!ignore.has('project')) {
    const names = [...ctx.projects].sort((a, b) => b.name.length - a.name.length);
    const re = /(?<=^|\s)#/gu;
    let m: RegExpExecArray | null;
    while (!projectId && (m = re.exec(rest))) {
      const after = rest.slice(m.index + 1).toLowerCase();
      for (const p of names) {
        const n = p.name.toLowerCase();
        if (n && after.startsWith(n) && /^($|\s)/.test(after.slice(n.length))) {
          projectId = p.id;
          take({ start: m.index, end: m.index + 1 + n.length }, 'project');
          break;
        }
      }
    }
  }

  const labels: string[] = [];
  if (!ignore.has('label')) {
    for (;;) {
      const f = find(rest, '@([\\p{L}\\p{N}_-]+)', (m) => m[1]);
      if (!f) break;
      if (!labels.some((l) => l.toLowerCase() === f.value.toLowerCase())) labels.push(f.value);
      take(f, 'label');
    }
  }

  let priority: Priority | null = null;
  if (!ignore.has('priority')) {
    const f = find(rest, 'p([1-4])', (m) => parseInt(m[1]) as Priority);
    if (f) {
      priority = f.value;
      take(f, 'priority');
    }
  }

  let due: Due | null = null;
  if (!ignore.has('date')) {
    const rec = findRecurrence(rest);
    if (rec) take(rec, 'date');
    const date = findDate(rest, now);
    if (date) take(date, 'date');
    const time = date || rec ? findTime(rest) : find(rest, '(?:om|at) (\\d{1,2})[:.](\\d{2})(?: ?uur)?', (m) => `${m[1].padStart(2, '0')}:${m[2]}`);
    if (time && parseInt(time.value) < 24) take(time, 'date');
    if (rec || date || time) {
      due = { date: date?.value ?? (rec ? firstOccurrence(rec.value, now) : now) };
      if (time) due.time = time.value;
      if (rec) due.recurrence = rec.value;
    }
  }

  spans.sort((a, b) => a.start - b.start);
  return { content: rest.replace(/\s+/g, ' ').trim(), due, priority, projectId, labels, spans };
}
