import { InlineAdd } from '../components/QuickAdd';
import { TaskTree } from '../components/TaskList';
import { EmptyTile, Tegeltje } from '../components/Tile';
import { KLAAR, groet, spreukVanDeDag } from '../lib/spreuken';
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
        <p className="overline">{groet()}</p>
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
            <div className="empty">
              <Tegeltje size={150}>{spreukVanDeDag(KLAAR)}</Tegeltje>
              <div className="empty-text">
                <p className="empty-title">Alles gedaan voor vandaag.</p>
                <p>Mooi werk. De rest van de dag is van jou.</p>
              </div>
            </div>
          ) : (
            <EmptyTile motif="schip" title="Een lege dag.">
              De wind in de zeilen: plan iets in, of geniet van de rust.
            </EmptyTile>
          ))}
        <InlineAdd data={data} defaults={{ due: { date: now } }} />
      </section>
    </div>
  );
}
