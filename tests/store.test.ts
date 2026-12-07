import { beforeEach, describe, expect, it } from 'vitest';
import {
  addProject, addSection, addTask, applyRemote, completeTask, deleteProject, deleteSection, deleteTask, getData,
  getState, moveTask, reorder, replaceAll, uncompleteTask, updateTask,
} from '../src/lib/store';
import { INBOX, type Task } from '../src/lib/types';

const task = (id: string) => getState().entities[id] as Task;
const titles = () => getData().tasks.map((t) => t.content);

beforeEach(() => replaceAll([]));

describe('taken', () => {
  it('komen standaard in het Postvak In, in volgorde van toevoegen', () => {
    addTask({ content: 'a' });
    addTask({ content: 'b' });
    expect(titles()).toEqual(['a', 'b']);
    expect(getData().tasks.every((t) => t.projectId === INBOX)).toBe(true);
    expect(getData().openCount[INBOX]).toBe(2);
  });

  it('afronden neemt subtaken mee en is ongedaan te maken', () => {
    const parent = addTask({ content: 'ouder' });
    const child = addTask({ content: 'kind', parentId: parent.id });
    const result = completeTask(parent.id)!;
    expect(task(parent.id).completedAt).not.toBeNull();
    expect(task(child.id).completedAt).not.toBeNull();
    result.undo();
    expect(task(parent.id).completedAt).toBeNull();
    expect(task(child.id).completedAt).toBeNull();
  });

  it('een subtaak heropenen heropent ook de oudertaak', () => {
    const parent = addTask({ content: 'ouder' });
    const child = addTask({ content: 'kind', parentId: parent.id });
    completeTask(parent.id);
    uncompleteTask(child.id);
    expect(task(parent.id).completedAt).toBeNull();
  });

  it('een herhalende taak schuift door in plaats van af te sluiten', () => {
    const t = addTask({ content: 'elke week', due: { date: '2020-01-06', recurrence: { every: 1, unit: 'week' } } });
    const result = completeTask(t.id)!;
    expect(task(t.id).completedAt).toBeNull();
    expect(task(t.id).due!.date).toBe(result.next);
    expect(result.next! > new Date().toISOString().slice(0, 10)).toBe(true);
    expect(new Date(result.next! + 'T12:00').getDay()).toBe(1);
  });

  it('verwijderen neemt subtaken mee en is ongedaan te maken', () => {
    const parent = addTask({ content: 'ouder' });
    addTask({ content: 'kind', parentId: parent.id });
    const undo = deleteTask(parent.id);
    expect(titles()).toEqual([]);
    undo();
    expect(titles().sort()).toEqual(['kind', 'ouder']);
  });

  it('verplaatsen neemt subtaken mee naar het nieuwe project', () => {
    const p = addProject('Werk', 'delft');
    const s = addSection(p.id, 'Later');
    const parent = addTask({ content: 'ouder' });
    const child = addTask({ content: 'kind', parentId: parent.id });
    moveTask(parent.id, p.id, s.id);
    expect(task(parent.id)).toMatchObject({ projectId: p.id, sectionId: s.id });
    expect(task(child.id)).toMatchObject({ projectId: p.id, sectionId: s.id, parentId: parent.id });
  });

  it('herordenen legt de nieuwe volgorde vast', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((content) => addTask({ content }));
    reorder([c.id, a.id, b.id]);
    expect(titles()).toEqual(['c', 'a', 'b']);
  });
});

describe('projecten', () => {
  it('verwijderen neemt secties en taken mee en is ongedaan te maken', () => {
    const p = addProject('Werk', 'delft');
    const s = addSection(p.id, 'Sectie');
    addTask({ content: 'in project', projectId: p.id, sectionId: s.id });
    addTask({ content: 'los' });
    const undo = deleteProject(p.id);
    expect(getData().projects).toHaveLength(0);
    expect(getData().sections).toHaveLength(0);
    expect(titles()).toEqual(['los']);
    undo();
    expect(getData().projects).toHaveLength(1);
    expect(titles().sort()).toEqual(['in project', 'los']);
  });

  it('een sectie verwijderen laat de taken in het project staan', () => {
    const p = addProject('Werk', 'delft');
    const s = addSection(p.id, 'Sectie');
    const t = addTask({ content: 'taak', projectId: p.id, sectionId: s.id });
    deleteSection(s.id);
    expect(task(t.id)).toMatchObject({ projectId: p.id, sectionId: null });
    expect(task(t.id).deleted).toBeFalsy();
  });
});

describe('synchronisatie', () => {
  it('markeert lokale wijzigingen als te versturen en ruimt op na bevestiging', () => {
    const t = addTask({ content: 'nieuw' });
    expect(getState().dirty[t.id]).toBe(true);
    applyRemote([], 5, [task(t.id)]);
    expect(getState().dirty[t.id]).toBeUndefined();
    expect(getState().cursor).toBe(5);
  });

  it('houdt een wijziging vast die tijdens het versturen is gemaakt', () => {
    const t = addTask({ content: 'v1' });
    const sent = task(t.id);
    updateTask(t.id, { content: 'v2' });
    applyRemote([], 1, [sent]);
    expect(getState().dirty[t.id]).toBe(true);
    expect(task(t.id).content).toBe('v2');
  });

  it('neemt een nieuwere versie van de server over', () => {
    const t = addTask({ content: 'lokaal' });
    applyRemote([{ ...task(t.id), content: 'van ander apparaat', updatedAt: task(t.id).updatedAt + 1000 }], 2, []);
    expect(task(t.id).content).toBe('van ander apparaat');
    expect(getState().dirty[t.id]).toBeUndefined();
  });

  it('negeert een oudere versie van de server', () => {
    const t = addTask({ content: 'lokaal nieuwer' });
    applyRemote([{ ...task(t.id), content: 'oud', updatedAt: task(t.id).updatedAt - 1000 }], 2, []);
    expect(task(t.id).content).toBe('lokaal nieuwer');
    expect(getState().dirty[t.id]).toBe(true);
  });

  it('een wijziging na een serverversie krijgt altijd een latere tijdstempel', () => {
    const t = addTask({ content: 'x' });
    const future = Date.now() + 3_600_000; // apparaat met een klok die een uur voorloopt
    applyRemote([{ ...task(t.id), content: 'toekomst', updatedAt: future }], 2, []);
    updateTask(t.id, { content: 'daarna' });
    expect(task(t.id).updatedAt).toBeGreaterThan(future);
  });

  it('verwijderingen van een ander apparaat verdwijnen uit de lijst', () => {
    const t = addTask({ content: 'weg' });
    applyRemote([{ ...task(t.id), deleted: true, updatedAt: task(t.id).updatedAt + 1 }], 2, []);
    expect(titles()).toEqual([]);
  });
});
