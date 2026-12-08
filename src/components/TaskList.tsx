import {
  DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState, type ReactNode } from 'react';
import { describeRecurrence, formatDate, formatDue, isOverdue, today } from '../lib/dates';
import { reorder, type Data } from '../lib/store';
import { INBOX, colorHex, type Label, type Project, type Task } from '../lib/types';
import { dragState, toggleTask, useUI } from '../lib/ui';
import { Icon } from './Icons';

export function Check({ task, onToggle }: { task: Task; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`check prio-${task.priority}${task.completedAt ? ' done' : ''}`}
      aria-label={task.completedAt ? 'Markeer als niet afgerond' : 'Rond taak af'}
      aria-pressed={!!task.completedAt}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6.5 12.5 3.7 3.7 7.3-8.4" />
      </svg>
    </button>
  );
}

export function DeadlineChip({ task }: { task: Task }) {
  if (!task.deadline) return null;
  const now = today();
  return (
    <span className={`chip deadline${!task.completedAt && task.deadline < now ? ' overdue' : ''}`}>
      Deadline {formatDate(task.deadline, now).toLowerCase()}
    </span>
  );
}

export function DueChip({ task }: { task: Task }) {
  if (!task.due) return null;
  const now = today();
  const tone = task.completedAt ? '' : isOverdue(task.due, now) ? ' overdue' : task.due.date === now ? ' today' : '';
  return (
    <span className={`chip due${tone}`}>
      <Icon name={task.due.recurrence ? 'repeat' : 'calendar'} size={13} />
      {formatDue(task.due, now)}
    </span>
  );
}

interface RowProps {
  task: Task;
  data: Data;
  /** Toon de projectnaam rechts (in overzichten buiten het project zelf). */
  showProject?: boolean;
}

export function TaskRow({ task, data, showProject }: RowProps) {
  const ui = useUI();
  const [leaving, setLeaving] = useState(false);
  const children = data.children[task.id] ?? [];
  const doneChildren = children.filter((c) => c.completedAt).length;
  const labels = task.labels.map((id) => data.byId[id]).filter((l): l is Label => !!l && !l.deleted);
  const project = task.projectId === INBOX ? null : (data.byId[task.projectId] as Project | undefined);

  const toggle = () => {
    if (task.completedAt || task.due?.recurrence) {
      toggleTask(ui, task);
      return;
    }
    // Laat het vinkje even zien voordat de taak uit de lijst verdwijnt.
    setLeaving(true);
    setTimeout(() => {
      toggleTask(ui, task);
      setLeaving(false);
    }, 320);
  };

  return (
    <div
      className={`task${task.completedAt ? ' done' : ''}${leaving ? ' leaving' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => !dragState.active && ui.openTask(task.id)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === 'Enter') ui.openTask(task.id);
      }}
    >
      <Check task={leaving ? { ...task, completedAt: 1 } : task} onToggle={toggle} />
      <div className="task-body">
        <div className="task-content">{task.content}</div>
        {task.description && <div className="task-desc">{task.description}</div>}
        {(task.due || task.deadline || children.length > 0 || labels.length > 0 || showProject) && (
          <div className="task-meta">
            <DueChip task={task} />
            <DeadlineChip task={task} />
            {task.due?.recurrence && <span className="chip muted">{describeRecurrence(task.due.recurrence)}</span>}
            {children.length > 0 && (
              <span className="chip muted">
                <Icon name="subtask" size={13} />
                {doneChildren}/{children.length}
              </span>
            )}
            {labels.map((l) => (
              <span key={l.id} className="chip label" style={{ color: colorHex(l.color) }}>
                @{l.name}
              </span>
            ))}
            {showProject && (
              <span className="chip project">
                {project ? (
                  <>
                    {project.name}
                    <span className="dot small" style={{ background: colorHex(project.color) }} />
                  </>
                ) : (
                  <>
                    Postvak In
                    <Icon name="inbox" size={13} />
                  </>
                )}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface TreeProps {
  tasks: Task[];
  data: Data;
  showCompleted?: boolean;
  showProject?: boolean;
  /** Toon subtaken ingesprongen onder hun oudertaak. */
  nested?: boolean;
  /** Sta slepen toe om de volgorde te wijzigen. */
  sortable?: boolean;
}

function Node({ task, data, showCompleted, showProject, nested }: Omit<TreeProps, 'tasks' | 'sortable'> & { task: Task }) {
  const children = nested ? (data.children[task.id] ?? []).filter((c) => showCompleted || !c.completedAt) : [];
  return (
    <>
      <TaskRow task={task} data={data} showProject={showProject} />
      {children.length > 0 && (
        <div className="subtasks">
          {children.map((c) => (
            <Node key={c.id} task={c} data={data} showCompleted={showCompleted} showProject={showProject} nested />
          ))}
        </div>
      )}
    </>
  );
}

function SortableItem({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`sortable${isDragging ? ' dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
    >
      {children}
    </div>
  );
}

export function TaskTree({ tasks, data, showCompleted, showProject, nested, sortable }: TreeProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 6 } }),
  );
  const node = (t: Task) => (
    <Node task={t} data={data} showCompleted={showCompleted} showProject={showProject} nested={nested} />
  );

  if (!sortable || tasks.length < 2) {
    return <div className="task-list">{tasks.map((t) => <div key={t.id}>{node(t)}</div>)}</div>;
  }

  const ids = tasks.map((t) => t.id);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setTimeout(() => (dragState.active = false), 60);
    if (!over || active.id === over.id) return;
    reorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => (dragState.active = true)}
      onDragEnd={onDragEnd}
      onDragCancel={() => (dragState.active = false)}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="task-list">
          {tasks.map((t) => (
            <SortableItem key={t.id} id={t.id}>{node(t)}</SortableItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
