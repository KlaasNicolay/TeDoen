import { Icon } from '../components/Icons';
import { CardCorners, EmptyTile, Tegeltje } from '../components/Tile';
import { spreukVanDeDag } from '../lib/spreuken';
import { formatDate, today } from '../lib/dates';
import { href } from '../lib/router';
import { type Data } from '../lib/store';
import { useSyncStatus } from '../lib/sync';
import { colorHex, type Project } from '../lib/types';
import { useUI } from '../lib/ui';
import { progressOf } from './Project';

function Card({ project, data }: { project: Project; data: Data }) {
  const now = today();
  const tasks = data.tasks.filter((t) => t.projectId === project.id);
  const prog = progressOf(tasks);
  const open = tasks.filter((t) => !t.completedAt && t.due);
  const overdue = open.filter((t) => t.due!.date < now).length;
  const next = open.map((t) => t.due!.date).filter((d) => d >= now).sort()[0];
  const color = colorHex(project.color);
  return (
    <a className="project-card" href={href({ name: 'project', id: project.id })} style={{ '--c': color } as React.CSSProperties}>
      <CardCorners />
      <div className="card-top">
        <h3>{project.name}</h3>
        {project.favorite && <Icon name="star" size={16} className="fav" />}
      </div>
      <div className="card-pct">
        <strong>{prog.pct}</strong>
        <span>%</span>
      </div>
      <div className="bar">
        <span style={{ width: `${prog.pct}%` }} />
      </div>
      <div className="card-meta">
        <span>{prog.total ? `${prog.open} open · ${prog.done} afgerond` : 'Nog geen taken'}</span>
        {overdue > 0 ? (
          <span className="overdue">{overdue} te laat</span>
        ) : next ? (
          <span>Eerstvolgende: {formatDate(next, now).toLowerCase()}</span>
        ) : null}
      </div>
    </a>
  );
}

export function ProjectsView({ data }: { data: Data }) {
  const ui = useUI();
  const sync = useSyncStatus();
  const active = data.projects.filter((p) => !p.archived);
  const archived = data.projects.filter((p) => p.archived);

  return (
    <div className="view wide">
      <header className="view-head">
        <div className="view-title">
          <h1>Projecten</h1>
          <span className="grow" />
          <button type="button" className="btn primary" onClick={() => ui.editProject()}>
            <Icon name="plus" size={18} />
            Nieuw project
          </button>
        </div>
        <p className="view-sub">
          {active.length
            ? `${active.length} ${active.length === 1 ? 'project' : 'projecten'} in beeld`
            : 'Bundel taken die bij elkaar horen in een project'}
        </p>
      </header>

      {active.length > 0 ? (
        <div className="project-grid">
          {active.map((p) => (
            <Card key={p.id} project={p} data={data} />
          ))}
        </div>
      ) : (
        <EmptyTile
          motif="gracht"
          title="Nog geen projecten."
          action={
            <button type="button" className="btn primary" onClick={() => ui.editProject()}>
              Maak je eerste project
            </button>
          }
        >
          Een verbouwing, een campagne, een vakantie: maak er een project van en zie steen voor steen hoe ver je bent.
        </EmptyTile>
      )}

      {archived.length > 0 && (
        <section className="group">
          <div className="group-head">
            <h2>Archief</h2>
            <span className="count">{archived.length}</span>
          </div>
          {archived.map((p) => (
            <a key={p.id} className="result-project" href={href({ name: 'project', id: p.id })}>
              <span className="dot" style={{ background: colorHex(p.color) }} />
              {p.name}
            </a>
          ))}
        </section>
      )}

      <section className="group only-mobile">
        {data.labels.length > 0 && (
          <>
            <div className="group-head">
              <h2>Labels</h2>
            </div>
            <div className="label-cloud">
              {data.labels.map((l) => (
                <a key={l.id} href={href({ name: 'label', id: l.id })} className="chip label big" style={{ color: colorHex(l.color) }}>
                  @{l.name}
                </a>
              ))}
            </div>
          </>
        )}
        <a className="result-project settings-link" href={href({ name: 'settings' })}>
          <Icon name="settings" size={20} />
          Instellingen
          <small>{sync.enabled ? 'Synchronisatie aan' : 'Alleen op dit apparaat'}</small>
        </a>
        <div className="daily-tile">
          <Tegeltje size={190}>{spreukVanDeDag()}</Tegeltje>
        </div>
      </section>
    </div>
  );
}
