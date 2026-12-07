import { useState } from 'react';
import { Icon } from '../components/Icons';
import { Dot } from '../components/Pickers';
import { TaskTree } from '../components/TaskList';
import { EmptyTile } from '../components/Tile';
import { href } from '../lib/router';
import type { Data } from '../lib/store';
import type { Label } from '../lib/types';

export function SearchView({ data }: { data: Data }) {
  const [query, setQuery] = useState('');
  const [withDone, setWithDone] = useState(false);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  const hit = (text: string) => words.every((w) => text.includes(w));
  const tasks = words.length
    ? data.tasks.filter((t) => {
        if (t.completedAt && !withDone) return false;
        const labels = t.labels.map((id) => `@${(data.byId[id] as Label | undefined)?.name ?? ''}`).join(' ');
        return hit(`${t.content} ${t.description} ${labels}`.toLowerCase());
      })
    : [];
  const projects = words.length ? data.projects.filter((p) => hit(p.name.toLowerCase())) : [];

  return (
    <div className="view">
      <header className="view-head">
        <h1>Zoeken</h1>
        <label className="search-box">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={query}
            autoFocus
            placeholder="Zoek in taken, beschrijvingen en labels"
            aria-label="Zoeken"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="toggle small">
          <input type="checkbox" checked={withDone} onChange={(e) => setWithDone(e.target.checked)} />
          <span>Ook afgeronde taken</span>
        </label>
      </header>

      {projects.length > 0 && (
        <section className="group">
          <div className="group-head">
            <h2>Projecten</h2>
          </div>
          {projects.map((p) => (
            <a key={p.id} className="result-project" href={href({ name: 'project', id: p.id })}>
              <Dot color={p.color} />
              {p.name}
            </a>
          ))}
        </section>
      )}

      {words.length > 0 && (
        <section className="group">
          <div className="group-head">
            <h2>Taken</h2>
            <span className="count">{tasks.length}</span>
          </div>
          <TaskTree tasks={tasks.slice(0, 200)} data={data} showProject showCompleted />
          {!tasks.length && !projects.length && (
            <EmptyTile motif="fiets" title={`Niets gevonden voor “${query.trim()}”.`}>
              Een rondje om de kerk gemaakt, maar het staat er niet. Probeer een ander woord.
            </EmptyTile>
          )}
        </section>
      )}
    </div>
  );
}
