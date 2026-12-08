import { useEffect, useRef, useState } from 'react';
import { describeRecurrence, formatDate, formatDue, isOverdue, today } from '../lib/dates';
import { addTask, deleteTask, moveTask, updateTask, type Data } from '../lib/store';
import { INBOX, colorHex, type Label, type Project, type Section, type Task } from '../lib/types';
import { toggleTask, useUI } from '../lib/ui';
import { DatePicker } from './DatePicker';
import { Icon } from './Icons';
import { Dot, LabelMenu, PRIORITY_LABEL, PriorityMenu, ProjectMenu } from './Pickers';
import { MenuItem, Popover } from './Popover';
import { InlineAdd } from './QuickAdd';
import { Check, TaskTree } from './TaskList';

/** Tekstveld dat meegroeit met de inhoud en opslaat bij verlaten. */
function AutoText({
  value, onSave, placeholder, className, label, singleLine,
}: { value: string; onSave: (v: string) => void; placeholder: string; className: string; label: string; singleLine?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  // Bij sluiten met Escape komt er geen blur; bewaar dan alsnog wat er getypt is.
  const latest = useRef({ draft, value, onSave });
  latest.current = { draft, value, onSave };
  useEffect(
    () => () => {
      const { draft, value, onSave } = latest.current;
      const v = draft.trim();
      if (v !== value && (v || !singleLine)) onSave(v);
    },
    [singleLine],
  );
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);
  return (
    <textarea
      ref={ref}
      className={className}
      value={draft}
      rows={1}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => setDraft(singleLine ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onBlur={() => {
        const v = draft.trim();
        if (singleLine && !v) setDraft(value);
        else if (v !== value) onSave(v);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (singleLine || e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export function TaskDetail({ task, data, onClose }: { task: Task; data: Data; onClose: () => void }) {
  const ui = useUI();
  const project = task.projectId === INBOX ? null : (data.byId[task.projectId] as Project | undefined);
  const section = task.sectionId ? (data.byId[task.sectionId] as Section | undefined) : null;
  const parent = task.parentId ? (data.byId[task.parentId] as Task | undefined) : null;
  const labels = task.labels.map((id) => data.byId[id]).filter((l): l is Label => !!l && !l.deleted);
  const children = data.children[task.id] ?? [];
  const done = children.filter((c) => c.completedAt).length;

  return (
    <div className="modal-layer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal detail" role="dialog" aria-modal="true" aria-label={task.content}>
        <header className="detail-head">
          {parent ? (
            <button type="button" className="place" onClick={() => ui.openTask(parent.id)}>
              <Icon name="chevron" size={14} className="flip" />
              <span>{parent.content}</span>
            </button>
          ) : (
            <Popover
              title="Verplaats naar"
              trigger={(p) => (
                <button type="button" className="place" {...p}>
                  {project ? <Dot color={project.color} /> : <Icon name="inbox" size={16} />}
                  <span>
                    {project?.name ?? 'Postvak In'}
                    {section ? ` / ${section.name}` : ''}
                  </span>
                  <Icon name="chevron" size={13} className="down" />
                </button>
              )}
            >
              {(close) => (
                <ProjectMenu
                  data={data}
                  projectId={task.projectId}
                  sectionId={task.sectionId}
                  onChange={(p, s) => moveTask(task.id, p, s)}
                  close={close}
                />
              )}
            </Popover>
          )}
          <span className="grow" />
          <Popover
            align="end"
            title="Meer"
            trigger={(p) => (
              <button type="button" className="icon-btn" aria-label="Meer acties" {...p}>
                <Icon name="more" />
              </button>
            )}
          >
            {(close) => (
              <div className="menu">
                <MenuItem
                  icon={<Icon name="plus" size={18} />}
                  onClick={() => {
                    close();
                    const copy = addTask({
                      content: task.content,
                      description: task.description,
                      projectId: task.projectId,
                      sectionId: task.sectionId,
                      parentId: task.parentId,
                      due: task.due,
                      priority: task.priority,
                      labels: task.labels,
                    });
                    ui.openTask(copy.id);
                    ui.toast('Taak gedupliceerd');
                  }}
                >
                  Dupliceer
                </MenuItem>
                <MenuItem
                  danger
                  icon={<Icon name="trash" size={18} />}
                  onClick={() => {
                    close();
                    const undo = deleteTask(task.id);
                    onClose();
                    ui.toast('Taak verwijderd', { label: 'Ongedaan maken', run: undo });
                  }}
                >
                  Verwijder taak
                </MenuItem>
              </div>
            )}
          </Popover>
          <button type="button" className="icon-btn" aria-label="Sluiten" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <div className="detail-scroll">
          <div className={`detail-title${task.completedAt ? ' done' : ''}`}>
            <Check task={task} onToggle={() => toggleTask(ui, task)} />
            <div className="grow">
              <AutoText
                className="title-input"
                label="Taak"
                placeholder="Taak"
                value={task.content}
                singleLine
                onSave={(content) => updateTask(task.id, { content })}
              />
              <AutoText
                className="desc-input"
                label="Beschrijving"
                placeholder="Beschrijving toevoegen"
                value={task.description}
                onSave={(description) => updateTask(task.id, { description })}
              />
            </div>
          </div>

          <div className="detail-props">
            <Popover
              title="Datum"
              trigger={(p) => (
                <button
                  type="button"
                  className={`prop-row${task.due && !task.completedAt && isOverdue(task.due) ? ' overdue' : ''}`}
                  {...p}
                >
                  <Icon name={task.due?.recurrence ? 'repeat' : 'calendar'} size={18} />
                  <span className="prop-name">Datum</span>
                  <span className="prop-value">
                    {task.due
                      ? `${formatDue(task.due)}${task.due.recurrence ? ` · ${describeRecurrence(task.due.recurrence).toLowerCase()}` : ''}`
                      : 'Geen'}
                  </span>
                </button>
              )}
            >
              {(close) => <DatePicker value={task.due} onChange={(due) => updateTask(task.id, { due })} close={close} />}
            </Popover>

            <Popover
              title="Deadline"
              trigger={(p) => (
                <button
                  type="button"
                  className={`prop-row${task.deadline && !task.completedAt && task.deadline < today() ? ' overdue' : ''}`}
                  {...p}
                >
                  <Icon name="clock" size={18} />
                  <span className="prop-name">Deadline</span>
                  <span className="prop-value">{task.deadline ? formatDate(task.deadline) : 'Geen'}</span>
                </button>
              )}
            >
              {(close) => (
                <DatePicker
                  dateOnly
                  value={task.deadline ? { date: task.deadline } : null}
                  onChange={(due) => updateTask(task.id, { deadline: due?.date ?? null })}
                  close={close}
                />
              )}
            </Popover>

            <Popover
              title="Prioriteit"
              trigger={(p) => (
                <button type="button" className="prop-row" {...p}>
                  <Icon name="flag" size={18} className={`prio-${task.priority}`} />
                  <span className="prop-name">Prioriteit</span>
                  <span className="prop-value">{task.priority < 4 ? PRIORITY_LABEL[task.priority] : 'Geen'}</span>
                </button>
              )}
            >
              {(close) => (
                <PriorityMenu value={task.priority} onChange={(priority) => updateTask(task.id, { priority })} close={close} />
              )}
            </Popover>

            <Popover
              title="Labels"
              trigger={(p) => (
                <button type="button" className="prop-row" {...p}>
                  <Icon name="tag" size={18} />
                  <span className="prop-name">Labels</span>
                  <span className="prop-value">
                    {labels.length
                      ? labels.map((l) => (
                          <span key={l.id} className="chip label" style={{ color: colorHex(l.color) }}>
                            @{l.name}
                          </span>
                        ))
                      : 'Geen'}
                  </span>
                </button>
              )}
            >
              {() => <LabelMenu data={data} value={task.labels} onChange={(ids) => updateTask(task.id, { labels: ids })} />}
            </Popover>
          </div>

          <section className="detail-subtasks">
            <h3>
              Subtaken
              {children.length > 0 && (
                <span className="count">
                  {done}/{children.length}
                </span>
              )}
            </h3>
            <TaskTree tasks={children} data={data} showCompleted nested sortable />
            <InlineAdd
              data={data}
              label="Subtaak toevoegen"
              defaults={{ projectId: task.projectId, sectionId: task.sectionId, parentId: task.id }}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
