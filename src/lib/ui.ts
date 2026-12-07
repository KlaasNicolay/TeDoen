import { createContext, useContext } from 'react';
import { formatDate } from './dates';
import { afgevinkt } from './spreuken';
import { completeTask, uncompleteTask } from './store';
import type { Due, Project, Task } from './types';

export interface AddDefaults {
  projectId?: string;
  sectionId?: string | null;
  parentId?: string | null;
  due?: Due | null;
  labels?: string[];
}

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface UI {
  openTask(id: string): void;
  openQuickAdd(defaults?: AddDefaults): void;
  /** Zonder argument: nieuw project. */
  editProject(project?: Project): void;
  toast(message: string, action?: ToastAction): void;
}

export const UIContext = createContext<UI>(null as unknown as UI);
export const useUI = () => useContext(UIContext);

export function toggleTask(ui: UI, task: Task) {
  if (task.completedAt) {
    uncompleteTask(task.id);
    return;
  }
  const result = completeTask(task.id);
  if (!result) return;
  ui.toast(result.next ? `Gedaan. Tot ${formatDate(result.next).toLowerCase()}.` : afgevinkt(), {
    label: 'Ongedaan maken',
    run: result.undo,
  });
}

/** True zolang (en vlak nadat) er gesleept wordt, zodat loslaten niet als klik telt. */
export const dragState = { active: false };
