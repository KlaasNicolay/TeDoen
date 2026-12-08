import { useState } from 'react';
import { ensureLabel, parentOf, type Data } from '../lib/store';
import { INBOX, colorHex, type Priority } from '../lib/types';
import { Icon } from './Icons';
import { MenuItem } from './Popover';

export const PRIORITY_LABEL: Record<Priority, string> = {
  1: 'Prioriteit 1',
  2: 'Prioriteit 2',
  3: 'Prioriteit 3',
  4: 'Geen prioriteit',
};

export function Dot({ color }: { color: string }) {
  return <span className="dot" style={{ background: colorHex(color) }} />;
}

export function PriorityMenu({
  value, onChange, close,
}: { value: Priority; onChange: (p: Priority) => void; close: () => void }) {
  return (
    <div className="menu">
      {([1, 2, 3, 4] as Priority[]).map((p) => (
        <MenuItem
          key={p}
          selected={p === value}
          icon={<Icon name="flag" size={18} className={`prio-${p}`} />}
          onClick={() => {
            onChange(p);
            close();
          }}
        >
          {PRIORITY_LABEL[p]}
        </MenuItem>
      ))}
    </div>
  );
}

export function ProjectMenu({
  data, projectId, sectionId, onChange, close,
}: {
  data: Data;
  projectId: string;
  sectionId: string | null;
  onChange: (projectId: string, sectionId: string | null) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const match = (name: string) => !q || name.toLowerCase().includes(q);
  const pick = (p: string, s: string | null) => {
    onChange(p, s);
    close();
  };
  const projects = data.projects.filter((p) => !p.archived);
  return (
    <div className="menu">
      {projects.length > 5 && (
        <input
          className="menu-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoek een project"
          aria-label="Zoek een project"
        />
      )}
      <div className="menu-scroll">
        {match('Postvak In') && (
          <MenuItem
            icon={<Icon name="inbox" size={18} />}
            selected={projectId === INBOX && !sectionId}
            onClick={() => pick(INBOX, null)}
          >
            Postvak In
          </MenuItem>
        )}
        {projects.map((p) => {
          const sections = data.sections.filter((s) => s.projectId === p.id);
          const showProject = match(p.name);
          return (
            <div key={p.id}>
              {showProject && (
                <button
                  type="button"
                  className={`menu-item${parentOf(data, p) ? ' child' : ''}${projectId === p.id && !sectionId ? ' selected' : ''}`}
                  onClick={() => pick(p.id, null)}
                >
                  <span className="menu-icon">
                    <Dot color={p.color} />
                  </span>
                  <span className="menu-label">{p.name}</span>
                </button>
              )}
              {sections
                .filter((s) => showProject || match(s.name))
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`menu-item sub${parentOf(data, p) ? ' child' : ''}${sectionId === s.id ? ' selected' : ''}`}
                    onClick={() => pick(p.id, s.id)}
                  >
                    <span className="menu-label">{s.name}</span>
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LabelMenu({
  data, value, onChange,
}: { data: Data; value: string[]; onChange: (ids: string[]) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().replace(/^@/, '');
  const shown = data.labels.filter((l) => l.name.toLowerCase().includes(q.toLowerCase()));
  const exact = data.labels.some((l) => l.name.toLowerCase() === q.toLowerCase());
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const valid = /^[\p{L}\p{N}_-]+$/u.test(q);
  return (
    <div className="menu">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!q || !valid) return;
          const label = ensureLabel(q);
          if (!value.includes(label.id)) onChange([...value, label.id]);
          setQuery('');
        }}
      >
        <input
          className="menu-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoek of maak een label"
          aria-label="Zoek of maak een label"
          enterKeyHint="done"
        />
      </form>
      <div className="menu-scroll">
        {shown.map((l) => (
          <button
            key={l.id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={value.includes(l.id)}
            className="menu-item"
            onClick={() => toggle(l.id)}
          >
            <span className="menu-icon" style={{ color: colorHex(l.color) }}>
              <Icon name="tag" size={18} />
            </span>
            <span className="menu-label">{l.name}</span>
            {value.includes(l.id) && <Icon name="check" size={16} className="menu-check" />}
          </button>
        ))}
        {q && !exact && valid && (
          <MenuItem
            icon={<Icon name="plus" size={18} />}
            onClick={() => {
              const label = ensureLabel(q);
              onChange([...value, label.id]);
              setQuery('');
            }}
          >
            Maak label “{q}”
          </MenuItem>
        )}
        {!shown.length && !q && <p className="menu-empty">Nog geen labels. Typ een naam om er een te maken.</p>}
        {q && !valid && <p className="menu-empty">Een label is één woord, zonder spaties.</p>}
      </div>
    </div>
  );
}
