import { useState } from 'react';
import {
  MONTHS, WEEKDAYS, addDays, addMonths, describeRecurrence, formatDate, fromISO, nextWeekday, toISO, today,
} from '../lib/dates';
import { parseQuickAdd } from '../lib/parse';
import type { Due, Recurrence } from '../lib/types';
import { Icon } from './Icons';

interface Props {
  value: Due | null;
  onChange: (due: Due | null) => void;
  close: () => void;
  /** Alleen een datum kiezen, zonder tijd of herhaling (voor de deadline). */
  dateOnly?: boolean;
}

const REPEATS: { label: string; value: Recurrence | null }[] = [
  { label: 'Niet herhalen', value: null },
  { label: 'Elke dag', value: { every: 1, unit: 'day' } },
  { label: 'Elke werkdag', value: { every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] } },
  { label: 'Elke week', value: { every: 1, unit: 'week' } },
  { label: 'Elke 2 weken', value: { every: 2, unit: 'week' } },
  { label: 'Elke maand', value: { every: 1, unit: 'month' } },
  { label: 'Elk jaar', value: { every: 1, unit: 'year' } },
];

export function DatePicker({ value, onChange, close, dateOnly }: Props) {
  const now = today();
  const [text, setText] = useState('');
  const [month, setMonth] = useState((value?.date ?? now).slice(0, 7) + '-01');
  const parsed = text.trim() ? parseQuickAdd(text, { projects: [], today: now }).due : null;

  const pick = (date: string) => {
    onChange({ ...value, date });
    close();
  };

  const weekend = fromISO(now).getDay() === 6 ? addDays(now, 7) : nextWeekday(now, 6);
  const quick: { label: string; date: string; hint: string }[] = [
    { label: 'Vandaag', date: now, hint: WEEKDAYS[fromISO(now).getDay()].slice(0, 2) },
    { label: 'Morgen', date: addDays(now, 1), hint: WEEKDAYS[fromISO(addDays(now, 1)).getDay()].slice(0, 2) },
    { label: 'Dit weekend', date: weekend, hint: formatDate(weekend, now).toLowerCase() },
    { label: 'Volgende week', date: nextWeekday(now, 1), hint: formatDate(nextWeekday(now, 1), now).toLowerCase() },
  ];

  // Kalender: weken beginnen op maandag.
  const first = fromISO(month);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => toISO(new Date(first.getFullYear(), first.getMonth(), i + 1))),
  ];

  const repeatIndex = value?.recurrence
    ? REPEATS.findIndex((r) => r.value && JSON.stringify(r.value) === JSON.stringify(value.recurrence))
    : 0;

  return (
    <div className="datepicker">
      <form
        className="dp-text"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed) {
            onChange(dateOnly ? { date: parsed.date } : parsed);
            close();
          }
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={dateOnly ? 'Typ een datum: vrijdag, 24 dec…' : 'Typ een datum: vrijdag, 24 dec, elke maand…'}
          aria-label="Datum typen"
          enterKeyHint="done"
        />
        {text.trim() && (
          <button type="submit" className="dp-parsed" disabled={!parsed}>
            {parsed
              ? `${formatDate(parsed.date, now)}${parsed.time ? ` ${parsed.time}` : ''}${parsed.recurrence ? ` · ${describeRecurrence(parsed.recurrence).toLowerCase()}` : ''}`
              : 'Niet herkend'}
          </button>
        )}
      </form>

      <div className="dp-quick">
        {quick.map((q) => (
          <button key={q.label} type="button" onClick={() => pick(q.date)}>
            <span>{q.label}</span>
            <span className="hint">{q.hint}</span>
          </button>
        ))}
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              close();
            }}
          >
            <span>{dateOnly ? 'Geen deadline' : 'Geen datum'}</span>
          </button>
        )}
      </div>

      <div className="dp-cal">
        <div className="dp-head">
          <span>
            {MONTHS[first.getMonth()]} {first.getFullYear()}
          </span>
          <button type="button" aria-label="Vorige maand" onClick={() => setMonth(addMonths(month, -1))}>
            <Icon name="chevron" size={16} className="flip" />
          </button>
          <button type="button" aria-label="Volgende maand" onClick={() => setMonth(addMonths(month, 1))}>
            <Icon name="chevron" size={16} />
          </button>
        </div>
        <div className="dp-grid">
          {['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => (
            <span key={d} className="dp-dow">{d}</span>
          ))}
          {cells.map((d, i) =>
            d ? (
              <button
                key={d}
                type="button"
                className={`dp-day${d === now ? ' today' : ''}${d === value?.date ? ' selected' : ''}${d < now ? ' past' : ''}`}
                onClick={() => pick(d)}
              >
                {fromISO(d).getDate()}
              </button>
            ) : (
              <span key={`e${i}`} />
            ),
          )}
        </div>
      </div>

      {!dateOnly && <div className="dp-extra">
        <label>
          <Icon name="clock" size={16} />
          <input
            type="time"
            aria-label="Tijd"
            value={value?.time ?? ''}
            onChange={(e) => {
              const { time: _time, ...rest } = value ?? { date: now };
              onChange(e.target.value ? { ...rest, time: e.target.value } : rest);
            }}
          />
        </label>
        <label>
          <Icon name="repeat" size={16} />
          <select
            aria-label="Herhalen"
            value={repeatIndex}
            onChange={(e) => {
              const { recurrence: _rec, ...rest } = value ?? { date: now };
              const r = REPEATS[Number(e.target.value)]?.value;
              onChange(r ? { ...rest, recurrence: r } : rest);
            }}
          >
            {REPEATS.map((r, i) => (
              <option key={r.label} value={i}>{r.label}</option>
            ))}
            {repeatIndex === -1 && value?.recurrence && (
              <option value={-1}>{describeRecurrence(value.recurrence)}</option>
            )}
          </select>
        </label>
      </div>}
    </div>
  );
}
