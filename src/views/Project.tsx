import { useState } from 'react';
import { Icon } from '../components/Icons';
import { Dot } from '../components/Pickers';
import { MenuItem, Popover } from '../components/Popover';
import { InlineAdd } from '../components/QuickAdd';
import { TaskTree } from '../components/TaskList';
import { EmptyTile } from '../components/Tile';
import { go } from '../lib/router';
import {
  addSection, deleteProject, deleteSection, updateProject, updateSection, type Data,
} from '../lib/store';
import { INBOX, colorHex, type Project, type Section, type Task } from '../lib/types';
import { useUI } from '../lib/ui';

export function progressOf(tasks: Task[]) {
  const total = tasks.length;
  const done = tasks.filter((t) => t.completedAt).length;
  return { total, done, open: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
}

function SectionBlock({
  section, tasks, data, projectId, showCompleted,
}: { section: Section; tasks: Task[]; data: Data; projectId: string; showCompleted: boolean }) {
  const ui = useUI();
  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(section.name);
  const open = tasks.filter((t) => !t.completedAt);

  const save = () => {
    const n = name.trim();
    if (n && n !== section.name) updateSection(section.id, { name: n });
    else setName(section.name);
    setEditing(false);
  };

  return (
    <section className="group">
      <div className="group-head section-head">
        <button
          type="button"
          className={`icon-btn small collapse${collapsed ? '' : ' open'}`}
          aria-label={collapsed ? 'Uitklappen' : 'Inklappen'}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Icon name="chevron" size={16} />
        </button>
        {editing ? (
          <input
            className="section-input"
            value={name}
            autoFocus
            aria-label="Naam van de sectie"
            onChange={(e) => setName(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
              if (e.key === 'Escape') {
                setName(section.name);
                setEditing(false);
              }
            }}
          />
        ) : (
          <h2 onDoubleClick={() => setEditing(true)}>{section.name}</h2>
        )}
        <span className="count">{open.length}</span>
        <span className="grow" />
        <Popover
          align="end"
          title={section.name}
          trigger={(p) => (
            <button type="button" className="icon-btn small" aria-label="Sectie-acties" {...p}>
              <Icon name="more" size={18} />
            </button>
          )}
        >
          {(close) => (
            <div className="menu">
              <MenuItem
                icon={<Icon name="edit" size={18} />}
                onClick={() => {
                  close();
                  setEditing(true);
                }}
              >
                Hernoem
              </MenuItem>
              <MenuItem
                danger
                icon={<Icon name="trash" size={18} />}
                onClick={() => {
                  close();
                  const undo = deleteSection(section.id);
                  ui.toast('Sectie verwijderd; de taken blijven staan', { label: 'Ongedaan maken', run: undo });
                }}
              >
                Verwijder sectie
              </MenuItem>
            </div>
          )}
        </Popover>
      </div>
      {!collapsed && (
        <>
          <TaskTree tasks={showCompleted ? tasks : open} data={data} showCompleted={showCompleted} nested sortable />
          <InlineAdd data={data} defaults={{ projectId, sectionId: section.id }} />
        </>
      )}
    </section>
  );
}

function AddSection({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (!open) {
    return (
      <button type="button" className="add-section" onClick={() => setOpen(true)}>
        <span>Sectie toevoegen</span>
      </button>
    );
  }
  return (
    <form
      className="section-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) addSection(projectId, name.trim());
        setName('');
        setOpen(false);
      }}
    >
      <input
        value={name}
        autoFocus
        placeholder="Naam van de sectie"
        aria-label="Naam van de sectie"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      <button type="submit" className="btn primary" disabled={!name.trim()}>
        Voeg toe
      </button>
      <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
        Annuleer
      </button>
    </form>
  );
}

export function ProjectView({ data, projectId }: { data: Data; projectId: string }) {
  const ui = useUI();
  const [showCompleted, setShowCompleted] = useState(false);
  const isInbox = projectId === INBOX;
  const project = isInbox ? null : (data.byId[projectId] as Project | undefined);

  if (!isInbox && (!project || project.deleted)) {
    return (
      <div className="view">
        <EmptyTile
          motif="fiets"
          title="Dit project is gevlogen."
          action={<a className="link" href="#/projects">Naar alle projecten</a>}
        >
          Het bestaat niet meer, of nog niet op dit apparaat.
        </EmptyTile>
      </div>
    );
  }

  const all = data.tasks.filter((t) => t.projectId === projectId);
  const top = all.filter((t) => !t.parentId);
  const sections = data.sections.filter((s) => s.projectId === projectId);
  const sectionIds = new Set(sections.map((s) => s.id));
  const loose = top.filter((t) => !t.sectionId || !sectionIds.has(t.sectionId));
  const looseShown = showCompleted ? loose : loose.filter((t) => !t.completedAt);
  const prog = progressOf(all);

  return (
    <div className="view">
      <header className="view-head">
        <div className="view-title">
          {project ? <Dot color={project.color} /> : null}
          <h1>{project?.name ?? 'Postvak In'}</h1>
          <span className="grow" />
          <Popover
            align="end"
            title={project?.name ?? 'Postvak In'}
            trigger={(p) => (
              <button type="button" className="icon-btn" aria-label="Project-acties" {...p}>
                <Icon name="more" />
              </button>
            )}
          >
            {(close) => (
              <div className="menu">
                <MenuItem
                  icon={<Icon name="eye" size={18} />}
                  onClick={() => {
                    close();
                    setShowCompleted(!showCompleted);
                  }}
                >
                  {showCompleted ? 'Verberg afgeronde taken' : 'Toon afgeronde taken'}
                </MenuItem>
                {project && (
                  <>
                    <MenuItem
                      icon={<Icon name="edit" size={18} />}
                      onClick={() => {
                        close();
                        ui.editProject(project);
                      }}
                    >
                      Bewerk project
                    </MenuItem>
                    <MenuItem
                      icon={<Icon name="star" size={18} />}
                      onClick={() => {
                        close();
                        updateProject(project.id, { favorite: !project.favorite });
                      }}
                    >
                      {project.favorite ? 'Haal uit favorieten' : 'Zet bij favorieten'}
                    </MenuItem>
                    <MenuItem
                      icon={<Icon name="archive" size={18} />}
                      onClick={() => {
                        close();
                        updateProject(project.id, { archived: !project.archived });
                        ui.toast(project.archived ? 'Project teruggezet' : 'Project gearchiveerd');
                      }}
                    >
                      {project.archived ? 'Haal uit archief' : 'Archiveer'}
                    </MenuItem>
                    <MenuItem
                      danger
                      icon={<Icon name="trash" size={18} />}
                      onClick={() => {
                        close();
                        const undo = deleteProject(project.id);
                        go({ name: 'projects' });
                        ui.toast(`Project “${project.name}” verwijderd`, {
                          label: 'Ongedaan maken',
                          run: () => {
                            undo();
                            go({ name: 'project', id: project.id });
                          },
                        });
                      }}
                    >
                      Verwijder project
                    </MenuItem>
                  </>
                )}
              </div>
            )}
          </Popover>
        </div>
        {project && prog.total > 0 ? (
          <div className="progress-line">
            <div className="bar" role="progressbar" aria-valuenow={prog.pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${prog.pct}%`, background: colorHex(project.color) }} />
            </div>
            <span>
              {prog.done} van {prog.total} afgerond
            </span>
          </div>
        ) : (
          <p className="view-sub">
            {isInbox
              ? prog.open ? `${prog.open} om te verwerken` : 'Alles is verwerkt'
              : project?.archived ? 'Gearchiveerd' : 'Nog geen taken'}
          </p>
        )}
      </header>

      <section className="group">
        <TaskTree tasks={looseShown} data={data} showCompleted={showCompleted} nested sortable />
        {isInbox && !looseShown.length && (
          <EmptyTile motif="tulp" title="Je postvak is leeg.">
            Alles wat je snel noteert, komt hier terecht tot je het een plek geeft.
          </EmptyTile>
        )}
        <InlineAdd data={data} defaults={{ projectId, sectionId: null }} />
      </section>

      {sections.map((s) => (
        <SectionBlock
          key={s.id}
          section={s}
          data={data}
          projectId={projectId}
          showCompleted={showCompleted}
          tasks={top.filter((t) => t.sectionId === s.id)}
        />
      ))}

      <AddSection projectId={projectId} />
    </div>
  );
}
