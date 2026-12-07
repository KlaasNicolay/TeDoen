import { useState } from 'react';
import { Icon } from '../components/Icons';
import { MenuItem, Popover } from '../components/Popover';
import { InlineAdd } from '../components/QuickAdd';
import { TaskTree } from '../components/TaskList';
import { EmptyTile } from '../components/Tile';
import { go } from '../lib/router';
import { deleteLabel, updateLabel, type Data } from '../lib/store';
import { COLORS, colorHex, type Label } from '../lib/types';
import { useUI } from '../lib/ui';
import { byUrgency } from './Today';

export function LabelView({ data, labelId }: { data: Data; labelId: string }) {
  const ui = useUI();
  const label = data.byId[labelId] as Label | undefined;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(label?.name ?? '');

  if (!label || label.deleted) {
    return (
      <div className="view">
        <EmptyTile motif="fiets" title="Dit label is gevlogen.">
          Het bestaat niet meer, of nog niet op dit apparaat.
        </EmptyTile>
      </div>
    );
  }
  const tasks = data.tasks.filter((t) => !t.completedAt && t.labels.includes(labelId)).sort(byUrgency);
  const save = () => {
    const n = name.trim();
    if (n && /^[\p{L}\p{N}_-]+$/u.test(n)) updateLabel(label.id, { name: n });
    else setName(label.name);
    setEditing(false);
  };

  return (
    <div className="view">
      <header className="view-head">
        <div className="view-title">
          <span style={{ color: colorHex(label.color), display: 'flex' }}>
            <Icon name="tag" size={26} />
          </span>
          {editing ? (
            <input
              className="h1-input"
              value={name}
              autoFocus
              aria-label="Naam van het label"
              onChange={(e) => setName(e.target.value)}
              onBlur={save}
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
          ) : (
            <h1>{label.name}</h1>
          )}
          <span className="grow" />
          <Popover
            align="end"
            title={label.name}
            trigger={(p) => (
              <button type="button" className="icon-btn" aria-label="Label-acties" {...p}>
                <Icon name="more" />
              </button>
            )}
          >
            {(close) => (
              <div className="menu">
                <div className="swatches in-menu">
                  {COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="swatch"
                      aria-label={c.name}
                      title={c.name}
                      style={{ background: c.hex }}
                      onClick={() => updateLabel(label.id, { color: c.id })}
                    >
                      {label.color === c.id && <Icon name="check" size={14} />}
                    </button>
                  ))}
                </div>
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
                    const undo = deleteLabel(label.id);
                    go({ name: 'projects' });
                    ui.toast(`Label “${label.name}” verwijderd`, { label: 'Ongedaan maken', run: undo });
                  }}
                >
                  Verwijder label
                </MenuItem>
              </div>
            )}
          </Popover>
        </div>
        <p className="view-sub">{tasks.length ? `${tasks.length} open` : 'Geen open taken met dit label'}</p>
      </header>
      <section className="group">
        <TaskTree tasks={tasks} data={data} showProject />
        <InlineAdd data={data} defaults={{ labels: [label.id] }} />
      </section>
    </div>
  );
}
