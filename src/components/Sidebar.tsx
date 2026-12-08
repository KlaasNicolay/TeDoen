import { today } from '../lib/dates';
import { href, type Route } from '../lib/router';
import { parentOf, type Data } from '../lib/store';
import { useSyncStatus } from '../lib/sync';
import { INBOX, colorHex } from '../lib/types';
import { useUI } from '../lib/ui';
import { Icon, type IconName } from './Icons';
import { Mark } from './Empty';
import { Dot } from './Pickers';

function same(a: Route, b: Route) {
  return a.name === b.name && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');
}

function Item({
  to, route, icon, children, count, alert, child,
}: { to: Route; route: Route; icon: React.ReactNode; children: React.ReactNode; count?: number; alert?: boolean; child?: boolean }) {
  return (
    <a className={`nav-item${same(to, route) ? ' active' : ''}${child ? ' child' : ''}`} href={href(to)} aria-current={same(to, route) ? 'page' : undefined}>
      <span className="nav-icon">{icon}</span>
      <span className="nav-label">{children}</span>
      {!!count && <span className={`nav-count${alert ? ' alert' : ''}`}>{count}</span>}
    </a>
  );
}

export function useCounts(data: Data) {
  const now = today();
  let todayCount = 0;
  let overdue = 0;
  for (const t of data.tasks) {
    if (t.completedAt || !t.due) continue;
    if (t.due.date === now) todayCount++;
    else if (t.due.date < now) overdue++;
  }
  return { inbox: data.openCount[INBOX] ?? 0, today: todayCount + overdue, overdue };
}

const SYNC_TEXT = {
  off: 'Alleen op dit apparaat',
  idle: 'Gesynchroniseerd',
  syncing: 'Synchroniseren…',
  offline: 'Offline — wijzigingen bewaard',
  error: 'Synchroniseren mislukt',
} as const;

export function Sidebar({ data, route }: { data: Data; route: Route }) {
  const ui = useUI();
  const counts = useCounts(data);
  const sync = useSyncStatus();
  const projects = data.projects.filter((p) => !p.archived);
  const favorites = projects.filter((p) => p.favorite);

  return (
    <nav className="sidebar" aria-label="Navigatie">
      <div className="brand">
        <Mark />
        <span className="wordmark">TeDoen</span>
      </div>

      <button type="button" className="btn primary add-main" onClick={() => ui.openQuickAdd()}>
        <Icon name="plus" size={18} />
        Taak toevoegen
        <kbd>Q</kbd>
      </button>

      <div className="nav-group">
        <Item to={{ name: 'today' }} route={route} icon={<Icon name="today" />} count={counts.today} alert={counts.overdue > 0}>
          Vandaag
        </Item>
        <Item to={{ name: 'inbox' }} route={route} icon={<Icon name="inbox" />} count={counts.inbox}>
          Postvak In
        </Item>
        <Item to={{ name: 'upcoming' }} route={route} icon={<Icon name="upcoming" />}>
          Binnenkort
        </Item>
        <Item to={{ name: 'search' }} route={route} icon={<Icon name="search" />}>
          Zoeken
        </Item>
      </div>

      {favorites.length > 0 && (
        <div className="nav-group">
          <div className="nav-head">Favorieten</div>
          {favorites.map((p) => (
            <Item key={p.id} to={{ name: 'project', id: p.id }} route={route} icon={<Dot color={p.color} />} count={data.openCount[p.id]}>
              {p.name}
            </Item>
          ))}
        </div>
      )}

      <div className="nav-group">
        <div className="nav-head">
          <a href={href({ name: 'projects' })} className={route.name === 'projects' ? 'active' : ''}>
            Projecten
          </a>
          <button type="button" className="icon-btn small" aria-label="Nieuw project" onClick={() => ui.editProject()}>
            <Icon name="plus" size={16} />
          </button>
        </div>
        {projects.map((p) => (
          <Item
            key={p.id}
            to={{ name: 'project', id: p.id }}
            route={route}
            icon={<Dot color={p.color} />}
            count={data.openCount[p.id]}
            child={!!parentOf(data, p)}
          >
            {p.name}
          </Item>
        ))}
        {!projects.length && (
          <button type="button" className="nav-empty" onClick={() => ui.editProject()}>
            Maak je eerste project
          </button>
        )}
      </div>

      {data.labels.length > 0 && (
        <div className="nav-group">
          <div className="nav-head">Labels</div>
          {data.labels.map((l) => (
            <Item
              key={l.id}
              to={{ name: 'label', id: l.id }}
              route={route}
              icon={<span style={{ color: colorHex(l.color), display: 'flex' }}><Icon name="tag" size={18} /></span>}
            >
              {l.name}
            </Item>
          ))}
        </div>
      )}

      <div className="sidebar-foot">
        <a className={`nav-item${route.name === 'settings' ? ' active' : ''}`} href={href({ name: 'settings' })}>
          <span className="nav-icon">
            <Icon name="settings" />
          </span>
          <span className="nav-label">
            Instellingen
            <small className={`sync-state ${sync.state}`}>{SYNC_TEXT[sync.state]}</small>
          </span>
        </a>
      </div>
    </nav>
  );
}

const TABS: { to: Route; icon: IconName; label: string }[] = [
  { to: { name: 'today' }, icon: 'today', label: 'Vandaag' },
  { to: { name: 'inbox' }, icon: 'inbox', label: 'Postvak In' },
  { to: { name: 'upcoming' }, icon: 'upcoming', label: 'Binnenkort' },
  { to: { name: 'search' }, icon: 'search', label: 'Zoeken' },
  { to: { name: 'projects' }, icon: 'grid', label: 'Projecten' },
];

/** Tabbalk onderaan op de telefoon. */
export function TabBar({ data, route }: { data: Data; route: Route }) {
  const counts = useCounts(data);
  const active = (to: Route) =>
    to.name === route.name || (to.name === 'projects' && ['project', 'label', 'settings'].includes(route.name));
  return (
    <nav className="tabbar" aria-label="Navigatie">
      {TABS.map((t) => (
        <a key={t.to.name} href={href(t.to)} className={active(t.to) ? 'active' : ''} aria-current={active(t.to) ? 'page' : undefined}>
          <span className="tab-icon">
            <Icon name={t.icon} size={24} />
            {t.to.name === 'today' && counts.today > 0 && (
              <span className={`tab-badge${counts.overdue ? ' alert' : ''}`}>{counts.today}</span>
            )}
            {t.to.name === 'inbox' && counts.inbox > 0 && <span className="tab-badge">{counts.inbox}</span>}
          </span>
          <span>{t.label}</span>
        </a>
      ))}
    </nav>
  );
}
