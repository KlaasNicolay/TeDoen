import { useState } from 'react';
import { go } from '../lib/router';
import { addProject, updateProject } from '../lib/store';
import { COLORS, type Project } from '../lib/types';
import { Icon } from './Icons';

export function ProjectDialog({ project, onClose }: { project?: Project; onClose: () => void }) {
  const [name, setName] = useState(project?.name ?? '');
  const [color, setColor] = useState(project?.color ?? COLORS[0].id);
  const [favorite, setFavorite] = useState(project?.favorite ?? false);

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
          if (project) updateProject(project.id, { name: n, color, favorite });
          else go({ name: 'project', id: addProject(n, color, favorite).id });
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
