import { InlineAdd } from '../components/QuickAdd';
import { TaskTree } from '../components/TaskList';
import { Empty } from '../components/Empty';
import { formatLong, today } from '../lib/dates';
import { updateTask, type Data } from '../lib/store';
import type { Task } from '../lib/types';
import { useUI } from '../lib/ui';

/** Op tijd, dan prioriteit, dan de eigen volgorde. */
export const byUrgency = (a: Task, b: Task) =>
  (a.due?.date ?? '').localeCompare(b.due?.date ?? '') ||
  (a.due?.time ?? '99').localeCompare(b.due?.time ?? '99') ||
  a.priority - b.priority ||
  a.order - b.order;

export function TodayView({ data }: { data: Data }) {
  const ui = useUI();
  const now = today();
  const open = data.tasks.filter((t) => !t.completedAt && t.due);
  const overdue = open.filter((t) => t.due!.date < now).sort(byUrgency);
  const due = open.filter((t) => t.due!.date === now).sort(byUrgency);
  const doneToday = data.tasks.filter((t) => t.completedAt && new Date(t.completedAt).toDateString() === new Date().toDateString()).length;

  const reschedule = () => {
    const before = overdue.map((t) => ({ id: t.id, due: t.due }));
    overdue.forEach((t) => updateTask(t.id, { due: { ...t.due!, date: now } }));
    ui.toast(`${overdue.length} ${overdue.length === 1 ? 'taak' : 'taken'} verzet naar vandaag`, {
      label: 'Ongedaan maken',
      run: () => before.forEach((b) => updateTask(b.id, { due: b.due })),
    });
  };

  return (
    <div className="view">
      <header className="view-head">
        <p className="overline">Vandaag</p>
        <h1>{formatLong(now)}</h1>
        <p className="view-sub">
          {due.length + overdue.length === 0
            ? doneToday > 0 ? `${doneToday} afgerond vandaag` : 'Niets gepland'
            : `${due.length + overdue.length} te doen${doneToday ? ` · ${doneToday} afgerond` : ''}`}
        </p>
      </header>

      {overdue.length > 0 && (
        <section className="group">
          <div className="group-head overdue">
            <h2>Te laat</h2>
            <span className="count">{overdue.length}</span>
            <span className="grow" />
            <button type="button" className="link" onClick={reschedule}>
              Verzet naar vandaag
            </button>
          </div>
          <TaskTree tasks={overdue} data={data} showProject />
        </section>
      )}

      <section className="group">
        {overdue.length > 0 && (
          <div className="group-head">
            <h2>Vandaag</h2>
            <span className="count">{due.length}</span>
          </div>
        )}
        <TaskTree tasks={due} data={data} showProject />
        {due.length + overdue.length === 0 &&
          (doneToday ? (
            <Empty done title="Alles gedaan voor vandaag.">
              De rest van de dag is van jou.
            </Empty>
          ) : (
            <Empty title="Niets gepland voor vandaag.">Voeg een taak toe, of laat de dag leeg.</Empty>
          ))}
        <InlineAdd data={data} defaults={{ due: { date: now } }} />
      </section>
    </div>
  );
}
