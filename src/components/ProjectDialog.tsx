import { useState } from 'react';
import { go } from '../lib/router';
import { addProject, parentOf, updateProject, type Data } from '../lib/store';
import { COLORS, type Project } from '../lib/types';
import { Icon } from './Icons';

export function ProjectDialog({ project, data, onClose }: { project?: Project; data: Data; onClose: () => void }) {
  const [name, setName] = useState(project?.name ?? '');
  const [color, setColor] = useState(project?.color ?? COLORS[0].id);
  const [favorite, setFavorite] = useState(project?.favorite ?? false);
  const [parentId, setParentId] = useState(project ? (parentOf(data, project)?.id ?? '') : '');
  // Eén niveau diep: een project met subprojecten kan zelf niet onder een ander project vallen.
  const hasChildren = !!project && data.projects.some((p) => p.parentId === project.id);
  const parents = data.projects.filter((p) => !p.archived && !parentOf(data, p) && p.id !== project?.id);

  return (
    <div className="modal-layer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="modal dialog"
        role="dialog"
        aria-modal="true"
        aria-label={project ? 'Project bewerken' : 'Nieuw project'}
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          if (project) updateProject(project.id, { name: n, color, favorite, parentId: parentId || null });
          else go({ name: 'project', id: addProject(n, color, favorite, parentId || null).id });
          onClose();
        }}
      >
        <h2>{project ? 'Project bewerken' : 'Nieuw project'}</h2>
        <label className="field">
          <span>Naam</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} placeholder="Bijv. Verbouwing keuken" />
        </label>
        <div className="field">
          <span>Kleur</span>
          <div className="swatches" role="radiogroup" aria-label="Kleur">
            {COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={color === c.id}
                aria-label={c.name}
                title={c.name}
                className="swatch"
                style={{ background: c.hex }}
                onClick={() => setColor(c.id)}
              >
                {color === c.id && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
        </div>
        {parents.length > 0 && !hasChildren && (
          <label className="field">
            <span>Valt onder</span>
            <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">Geen (hoofdproject)</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
          <span>Toon bij favorieten</span>
        </label>
        <div className="dialog-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuleer
          </button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {project ? 'Bewaar' : 'Maak project'}
          </button>
        </div>
      </form>
    </div>
  );
}
