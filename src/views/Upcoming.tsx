import { Icon } from '../components/Icons';
import { TaskTree } from '../components/TaskList';
import { WEEKDAYS, addDays, formatDate, fromISO, today } from '../lib/dates';
import type { Data } from '../lib/store';
import type { Task } from '../lib/types';
import { useUI } from '../lib/ui';
import { byUrgency } from './Today';

export function UpcomingView({ data }: { data: Data }) {
  const ui = useUI();
  const now = today();
  const byDate = new Map<string, Task[]>();
  const overdue: Task[] = [];
  for (const t of data.tasks) {
    if (t.completedAt || !t.due) continue;
    if (t.due.date < now) overdue.push(t);
    else byDate.set(t.due.date, [...(byDate.get(t.due.date) ?? []), t]);
  }
  // De komende week altijd tonen, daarna alleen dagen waarop iets staat.
  const days = new Set<string>(byDate.keys());
  for (let i = 0; i < 7; i++) days.add(addDays(now, i));
  const sorted = [...days].sort();

  return (
    <div className="view">
      <header className="view-head">
        <h1>Binnenkort</h1>
        <p className="view-sub">Wat eraan komt, dag voor dag</p>
      </header>

      {overdue.length > 0 && (
        <section className="group">
          <div className="group-head overdue">
            <h2>Te laat</h2>
            <span className="count">{overdue.length}</span>
          </div>
          <TaskTree tasks={overdue.sort(byUrgency)} data={data} showProject />
        </section>
      )}

      {sorted.map((date) => {
        const tasks = (byDate.get(date) ?? []).sort(byUrgency);
        const d = fromISO(date);
        const rel = formatDate(date, now);
        const weekday = WEEKDAYS[d.getDay()];
        return (
          <section key={date} className={`group day${tasks.length ? '' : ' quiet'}`}>
            <div className="group-head">
              <span className="day-num">{d.getDate()}</span>
              <h2>
                {rel === 'Vandaag' || rel === 'Morgen' ? `${rel} · ${weekday}` : weekday}
                <small>{d.toLocaleDateString('nl-NL', { month: 'long', year: d.getFullYear() === fromISO(now).getFullYear() ? undefined : 'numeric' })}</small>
              </h2>
              <span className="grow" />
              <button
                type="button"
                className="icon-btn small"
                aria-label={`Taak toevoegen op ${d.getDate()} ${weekday}`}
                onClick={() => ui.openQuickAdd({ due: { date } })}
              >
                <Icon name="plus" size={16} />
              </button>
            </div>
            <TaskTree tasks={tasks} data={data} showProject />
          </section>
        );
      })}
    </div>
  );
}
