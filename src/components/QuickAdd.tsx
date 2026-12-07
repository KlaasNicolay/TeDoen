import { useMemo, useRef, useState } from 'react';
import { describeRecurrence, formatDue } from '../lib/dates';
import { parseQuickAdd, type TokenType } from '../lib/parse';
import { go } from '../lib/router';
import { addTask, ensureLabel, type Data } from '../lib/store';
import { INBOX, type Due, type Label, type Priority, type Project, type Section } from '../lib/types';
import { useUI, type AddDefaults } from '../lib/ui';
import { DatePicker } from './DatePicker';
import { Icon } from './Icons';
import { Dot, LabelMenu, PriorityMenu, ProjectMenu } from './Pickers';
import { Popover } from './Popover';

interface Props {
  data: Data;
  defaults?: AddDefaults;
  /** 'modal' sluit na toevoegen; 'inline' blijft open voor de volgende taak. */
  mode: 'modal' | 'inline';
  onClose: () => void;
}

export function QuickAdd({ data, defaults, mode, onClose }: Props) {
  const ui = useUI();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [description, setDescription] = useState('');
  const [ignore, setIgnore] = useState<Set<TokenType>>(new Set());
  // undefined = niets gekozen (dan geldt wat in de tekst staat of de standaard); null = bewust leeg.
  const [due, setDue] = useState<Due | null | undefined>(undefined);
  const [priority, setPriority] = useState<Priority | undefined>(undefined);
  const [place, setPlace] = useState<{ projectId: string; sectionId: string | null } | undefined>(undefined);
  const [labelIds, setLabelIds] = useState<string[]>(defaults?.labels ?? []);

  const projects = useMemo(() => data.projects.filter((p) => !p.archived), [data.projects]);
  const parsed = useMemo(() => parseQuickAdd(text, { projects, ignore }), [text, projects, ignore]);

  const effDue = due !== undefined ? due : (parsed.due ?? defaults?.due ?? null);
  const effPriority = priority ?? parsed.priority ?? 4;
  const effPlace =
    place ??
    (parsed.projectId
      ? { projectId: parsed.projectId, sectionId: null }
      : { projectId: defaults?.projectId ?? INBOX, sectionId: defaults?.sectionId ?? null });
  const parent = defaults?.parentId ?? null;
  const project = effPlace.projectId === INBOX ? null : (data.byId[effPlace.projectId] as Project | undefined);
  const section = effPlace.sectionId ? (data.byId[effPlace.sectionId] as Section | undefined) : null;
  const pickedLabels = labelIds.map((id) => data.byId[id]).filter((l): l is Label => !!l && !l.deleted);

  const skip = (type: TokenType) => setIgnore(new Set([...ignore, type]));

  const submit = () => {
    const content = parsed.content;
    if (!content) return;
    const ids = [...labelIds];
    for (const name of parsed.labels) {
      const id = ensureLabel(name).id;
      if (!ids.includes(id)) ids.push(id);
    }
    addTask({
      content,
      description: description.trim(),
      projectId: effPlace.projectId,
      sectionId: effPlace.sectionId,
      parentId: parent,
      due: effDue,
      priority: effPriority,
      labels: ids,
    });
    setText('');
    setDescription('');
    setIgnore(new Set());
    setDue(undefined);
    setPriority(undefined);
    setLabelIds(defaults?.labels ?? []);
    if (mode === 'modal') {
      onClose();
      ui.toast(`Toegevoegd aan ${project?.name ?? 'Postvak In'}`, {
        label: 'Bekijk',
        run: () => go(project ? { name: 'project', id: project.id } : { name: 'inbox' }),
      });
    } else {
      input.current?.focus();
    }
  };

  return (
    <form
      className={`composer ${mode}`}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <input
        ref={input}
        className="composer-title"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={parent ? 'Subtaak' : 'Wat moet er gebeuren?'}
        aria-label="Taak"
        autoFocus
        autoComplete="off"
        enterKeyHint="done"
      />
      <textarea
        className="composer-desc"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Beschrijving"
        aria-label="Beschrijving"
        rows={1}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
        }}
      />

      <div className="composer-props">
        <Popover
          title="Datum"
          trigger={(p) => (
            <span className={`prop${effDue ? ' set' : ''}`}>
              <button type="button" {...p}>
                <Icon name={effDue?.recurrence ? 'repeat' : 'calendar'} size={15} />
                {effDue
                  ? `${formatDue(effDue)}${effDue.recurrence ? ` · ${describeRecurrence(effDue.recurrence).toLowerCase()}` : ''}`
                  : 'Datum'}
              </button>
              {effDue && (
                <button
                  type="button"
                  className="prop-x"
                  aria-label="Datum weghalen"
                  onClick={() => {
                    if (due === undefined && parsed.due) skip('date');
                    setDue(null);
                  }}
                >
                  <Icon name="x" size={13} />
                </button>
              )}
            </span>
          )}
        >
          {(close) => <DatePicker value={effDue} onChange={setDue} close={close} />}
        </Popover>

        <Popover
          title="Prioriteit"
          trigger={(p) => (
            <span className={`prop${effPriority < 4 ? ' set' : ''}`}>
              <button type="button" {...p}>
                <Icon name="flag" size={15} className={`prio-${effPriority}`} />
                {effPriority < 4 ? `P${effPriority}` : 'Prioriteit'}
              </button>
              {effPriority < 4 && (
                <button
                  type="button"
                  className="prop-x"
                  aria-label="Prioriteit weghalen"
                  onClick={() => {
                    setPriority(undefined);
                    if (parsed.priority) skip('priority');
                  }}
                >
                  <Icon name="x" size={13} />
                </button>
              )}
            </span>
          )}
        >
          {(close) => <PriorityMenu value={effPriority} onChange={setPriority} close={close} />}
        </Popover>

        <Popover
          title="Labels"
          trigger={(p) => (
            <span className={`prop${pickedLabels.length || parsed.labels.length ? ' set' : ''}`}>
              <button type="button" {...p}>
                <Icon name="tag" size={15} />
                {pickedLabels.length || parsed.labels.length
                  ? [...pickedLabels.map((l) => l.name), ...parsed.labels].join(', ')
                  : 'Labels'}
              </button>
            </span>
          )}
        >
          {() => <LabelMenu data={data} value={labelIds} onChange={setLabelIds} />}
        </Popover>
      </div>

      <div className="composer-foot">
        {parent ? (
          <span />
        ) : (
          <Popover
            title="Project"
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
                projectId={effPlace.projectId}
                sectionId={effPlace.sectionId}
                onChange={(projectId, sectionId) => {
                  setPlace({ projectId, sectionId });
                  if (parsed.projectId) skip('project');
                }}
                close={close}
              />
            )}
          </Popover>
        )}
        <div className="composer-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuleer
          </button>
          <button type="submit" className="btn primary" disabled={!parsed.content}>
            {parent ? 'Voeg subtaak toe' : 'Voeg toe'}
          </button>
        </div>
      </div>
      {mode === 'modal' && (
        <p className="composer-hint">
          Typ gewoon mee: <kbd>morgen 9:00</kbd> <kbd>elke vrijdag</kbd> <kbd>p1</kbd> <kbd>#project</kbd>{' '}
          <kbd>@label</kbd>
        </p>
      )}
    </form>
  );
}

/** Regel "+ Taak toevoegen" die openklapt tot een invoerveld. */
export function InlineAdd({ data, defaults, label = 'Taak toevoegen' }: { data: Data; defaults?: AddDefaults; label?: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <QuickAdd data={data} defaults={defaults} mode="inline" onClose={() => setOpen(false)} />;
  return (
    <button type="button" className="add-row" onClick={() => setOpen(true)}>
      <span className="add-plus">
        <Icon name="plus" size={16} />
      </span>
      {label}
    </button>
  );
}
