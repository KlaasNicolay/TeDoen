import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './components/Icons';
import { ProjectDialog } from './components/ProjectDialog';
import { QuickAdd } from './components/QuickAdd';
import { Sidebar, TabBar } from './components/Sidebar';
import { TaskDetail } from './components/TaskDetail';
import { today } from './lib/dates';
import { go, useRoute } from './lib/router';
import { useData } from './lib/store';
import { INBOX, type Project, type Task } from './lib/types';
import { UIContext, type AddDefaults, type ToastAction, type UI } from './lib/ui';
import { HuisstijlView } from './views/Huisstijl';
import { LabelView } from './views/Label';
import { ProjectView } from './views/Project';
import { ProjectsView } from './views/Projects';
import { SearchView } from './views/Search';
import { SettingsView } from './views/Settings';
import { TodayView } from './views/Today';
import { UpcomingView } from './views/Upcoming';

interface Toast {
  id: number;
  message: string;
  action?: ToastAction;
}

export function App() {
  const data = useData();
  const route = useRoute();
  const [taskId, setTaskId] = useState<string | null>(null);
  const [quickAdd, setQuickAdd] = useState<AddDefaults | null>(null);
  const [projectDialog, setProjectDialog] = useState<{ project?: Project } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const main = useRef<HTMLElement>(null);

  const showToast = useCallback((message: string, action?: ToastAction) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 7000 : 3500);
  }, []);

  const ui = useMemo<UI>(
    () => ({
      openTask: setTaskId,
      openQuickAdd: (defaults) => setQuickAdd(defaults ?? {}),
      editProject: (project) => setProjectDialog({ project }),
      toast: showToast,
    }),
    [showToast],
  );

  // Standaardplek voor een nieuwe taak hangt af van het scherm waar je bent.
  const contextDefaults = (): AddDefaults => {
    if (route.name === 'project') return { projectId: route.id };
    if (route.name === 'label') return { labels: [route.id] };
    if (route.name === 'today') return { due: { date: today() } };
    return { projectId: INBOX };
  };

  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [route]);

  const overlayOpen = !!taskId || !!quickAdd || !!projectDialog;

  useEffect(() => {
    let pendingG = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('.pop-layer')) return;
        if (quickAdd) setQuickAdd(null);
        else if (projectDialog) setProjectDialog(null);
        else if (taskId) setTaskId(null);
        return;
      }
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || overlayOpen) return;
      if (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      const key = e.key.toLowerCase();
      if (Date.now() - pendingG < 1200) {
        pendingG = 0;
        const target = { v: 'today', t: 'today', i: 'inbox', b: 'upcoming', u: 'upcoming', p: 'projects' }[key];
        if (target) {
          e.preventDefault();
          go({ name: target as 'today' });
        }
        return;
      }
      if (key === 'g') pendingG = Date.now();
      else if (key === 'q') {
        e.preventDefault();
        setQuickAdd(contextDefaults());
      } else if (key === '/') {
        e.preventDefault();
        go({ name: 'search' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const task = taskId ? (data.byId[taskId] as Task | undefined) : undefined;
  useEffect(() => {
    if (taskId && (!task || task.deleted)) setTaskId(null);
  }, [taskId, task]);

  return (
    <UIContext.Provider value={ui}>
      <div className="app">
        <Sidebar data={data} route={route} />
        <main ref={main} className="main">
          {route.name === 'today' && <TodayView data={data} />}
          {route.name === 'inbox' && <ProjectView key={INBOX} data={data} projectId={INBOX} />}
          {route.name === 'upcoming' && <UpcomingView data={data} />}
          {route.name === 'search' && <SearchView data={data} />}
          {route.name === 'projects' && <ProjectsView data={data} />}
          {route.name === 'settings' && <SettingsView />}
          {route.name === 'huisstijl' && <HuisstijlView />}
          {route.name === 'project' && <ProjectView key={route.id} data={data} projectId={route.id} />}
          {route.name === 'label' && <LabelView key={route.id} data={data} labelId={route.id} />}
        </main>
        <TabBar data={data} route={route} />
        <button type="button" className="fab" aria-label="Taak toevoegen" onClick={() => setQuickAdd(contextDefaults())}>
          <Icon name="plus" size={26} />
        </button>
      </div>

      {task && !task.deleted && <TaskDetail key={task.id} task={task} data={data} onClose={() => setTaskId(null)} />}

      {quickAdd && (
        <div className="modal-layer top" onMouseDown={(e) => e.target === e.currentTarget && setQuickAdd(null)}>
          <div className="modal quick" role="dialog" aria-modal="true" aria-label="Taak toevoegen">
            <QuickAdd data={data} defaults={quickAdd} mode="modal" onClose={() => setQuickAdd(null)} />
          </div>
        </div>
      )}

      {projectDialog && <ProjectDialog project={projectDialog.project} onClose={() => setProjectDialog(null)} />}

      {toast && (
        <div key={toast.id} className="toast" role="status">
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action!.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" className="toast-x" aria-label="Sluit melding" onClick={() => setToast(null)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
    </UIContext.Provider>
  );
}
