import { beforeEach, describe, expect, it } from 'vitest';
import { legacyRep, makeStore, type ViewTask } from '../src/lib/adapter';
import { applyRemote, getState, importEntities, put, replaceAll } from '../src/lib/store';
import type { Entity, Task } from '../src/lib/types';
// @ts-expect-error de interface is gewone JavaScript zonder typen
import { Repeat } from '../src/ui/core.js';

const Store = makeStore(Repeat);
const raw = (id: string) => getState().entities[id] as Task;
const view = async (id: string) => (await Store.load()).tasks.find((t) => t.id === id)!;

beforeEach(() => replaceAll([]));

describe('taken', () => {
  it('nieuwe taak zonder project komt in de Inbox', async () => {
    const id = await Store.add({ title: 'Melk halen', prio: 2, labels: ['ERRANDS'] });
    expect(await view(id)).toMatchObject({ title: 'Melk halen', inbox: true, project: null, prio: 2, labels: ['ERRANDS'], rep: '' });
  });

  it('taak in een project en sectie; de sectie wordt aangemaakt als hij nog niet bestaat', async () => {
    const p = await Store.addProject('Werk', null);
    const id = await Store.add({ title: 'Rapport', project: p, section: 'Deze week' });
    expect(await view(id)).toMatchObject({ project: p, inbox: false, section: 'Deze week' });
    expect((await Store.load()).projects.find((x) => x.id === p)!.sections).toEqual(['Deze week']);
    // een tweede taak in dezelfde sectie maakt geen dubbele sectie
    await Store.add({ title: 'Mail', project: p, section: 'deze week' });
    expect((await Store.load()).projects.find((x) => x.id === p)!.sections).toEqual(['Deze week']);
  });

  it('subtaak neemt het project van de hoofdtaak over', async () => {
    const p = await Store.addProject('Werk', null);
    const parent = await Store.add({ title: 'Ouder', project: p });
    const child = await Store.add({ title: 'Kind', parent });
    expect(await view(child)).toMatchObject({ parent, project: p });
  });

  it('wijzigen past alleen de genoemde velden aan', async () => {
    const id = await Store.add({ title: 'Oud', due: '2026-12-10', time: '09:00', prio: 3 });
    const t = await view(id);
    const full: ViewTask = { ...t, title: 'Nieuw', due: '2026-12-11' };
    await Store.update(t, { title: 'Nieuw', due: '2026-12-11' }, full);
    expect(await view(id)).toMatchObject({ title: 'Nieuw', due: '2026-12-11', time: '09:00', prio: 3 });
  });

  it('naar een ander project verplaatsen wist de sectie', async () => {
    const a = await Store.addProject('A', null);
    const b = await Store.addProject('B', null);
    const id = await Store.add({ title: 'Taak', project: a, section: 'Sectie' });
    const t = await view(id);
    await Store.update(t, { project: b, section: '' }, { ...t, project: b, section: '' });
    expect(await view(id)).toMatchObject({ project: b, section: '' });
    const moved = await view(id);
    await Store.update(moved, { project: null }, { ...moved, project: null, section: '' });
    expect(await view(id)).toMatchObject({ project: null, inbox: true });
  });

  it('afronden haalt de taak uit de lijst; ongedaan maken zet hem terug', async () => {
    const id = await Store.add({ title: 'Klaar' });
    const t = await view(id);
    expect(await Store.complete(t)).toEqual({ recurred: false });
    expect(await view(id)).toBeUndefined();
    expect(raw(id).completedAt).not.toBeNull();
    await Store.reopen(t);
    expect(await view(id)).toBeDefined();
  });

  it('een terugkerende taak schuift door in plaats van af te gaan', async () => {
    const id = await Store.add({ title: 'Wekelijks', due: '2020-01-06', rep: 'elke maandag' });
    const r = await Store.complete(await view(id));
    expect(r.recurred).toBe(true);
    const after = await view(id);
    expect(after.due).toBe(r.due);
    expect(after.due! > new Date().toISOString().slice(0, 10)).toBe(true);
    expect(after.rep).toBe('elke maandag');
    await Store.reopen(after, { recurred: true, due: '2020-01-06', time: null });
    expect((await view(id)).due).toBe('2020-01-06');
  });

  it('een onbegrijpelijke herhaling geeft een fout in plaats van de taak af te ronden', async () => {
    const id = await Store.add({ title: 'Vaag', due: '2026-12-07', rep: 'af en toe' });
    await expect(Store.complete(await view(id))).rejects.toMatchObject({ code: 'rep_unknown' });
    expect(raw(id).completedAt).toBeNull();
  });

  it('datum verzetten, weghalen en herhaling instellen', async () => {
    const id = await Store.add({ title: 'Plan', due: '2026-12-10', time: '14:00' });
    await Store.reschedule(await view(id), '2026-12-12', '14:00');
    expect(await view(id)).toMatchObject({ due: '2026-12-12', time: '14:00' });
    await Store.setRepeat(await view(id), 'elke maand');
    expect((await view(id)).rep).toBe('elke maand');
    await Store.clearDue(await view(id));
    expect(await view(id)).toMatchObject({ due: null, time: null, rep: 'elke maand' });
  });

  it('opmerkingen blijven bij de taak', async () => {
    const id = await Store.add({ title: 'Met opmerking' });
    const t = await view(id);
    await Store.addComment(t, 'Eerste');
    await Store.addComment(t, 'Tweede');
    expect((await Store.comments(t)).map((c) => c.text)).toEqual(['Eerste', 'Tweede']);
  });

  it('verwijderen neemt subtaken mee en is ongedaan te maken', async () => {
    const parent = await Store.add({ title: 'Ouder' });
    await Store.add({ title: 'Kind', parent });
    const undo = Store.deleteTask(parent);
    expect((await Store.load()).tasks).toHaveLength(0);
    undo();
    expect((await Store.load()).tasks.map((t) => t.title).sort()).toEqual(['Kind', 'Ouder']);
  });
});

describe('projecten', () => {
  it('hernoemen, verplaatsen onder een ander project en secties ordenen', async () => {
    const map = await Store.addProject('Freelance', null);
    const p = await Store.addProject('Klant', null);
    await Store.renameProject(p, 'Klant A');
    await Store.moveProject(p, map, 15, true);
    await Store.addSection(p, ['Eerst']);
    await Store.addSection(p, ['Eerst', 'Daarna']);
    await Store.addSection(p, ['Daarna', 'Eerst']);
    expect((await Store.load()).projects.find((x) => x.id === p)).toMatchObject({
      name: 'Klant A', parent: map, order: 15, sections: ['Daarna', 'Eerst'],
    });
  });

  it('verwijderen neemt de taken mee en schuift subprojecten een niveau op', async () => {
    const map = await Store.addProject('Map', null);
    const child = await Store.addProject('Kind', map);
    await Store.add({ title: 'In de map', project: map });
    const undo = Store.deleteProject(map);
    const after = await Store.load();
    expect(after.tasks).toHaveLength(0);
    expect(after.projects.map((p) => [p.name, p.parent])).toEqual([['Kind', null]]);
    undo();
    const back = await Store.load();
    expect(back.tasks).toHaveLength(1);
    expect(back.projects.find((p) => p.id === child)!.parent).toBe(map);
  });
});

describe('gegevens uit de vorige versie', () => {
  const old: Entity[] = [
    { id: 'p', kind: 'project', updatedAt: 1, name: 'Huis', color: 'delft', order: 1, favorite: false, archived: false, createdAt: 1 },
    { id: 's', kind: 'section', updatedAt: 1, projectId: 'p', name: 'Backlog', order: 1 },
    { id: 'l', kind: 'label', updatedAt: 1, name: 'WAITING_FOR', color: 'zee', order: 1 },
    {
      id: 't', kind: 'task', updatedAt: 1, content: 'Koffiemachine', description: 'Ontkalken', projectId: 'p', sectionId: 's',
      parentId: null, order: 1, priority: 2,
      due: { date: '2026-12-05', time: '08:00', recurrence: { every: 1, unit: 'month', nth: { n: 1, weekday: 6 } } },
      labels: ['l'], completedAt: null, createdAt: 1, deadline: '2026-12-31',
    },
    {
      id: 'd', kind: 'task', updatedAt: 1, content: 'Af', description: '', projectId: 'p', sectionId: null, parentId: null,
      order: 2, priority: 4, due: null, labels: [], completedAt: 5, createdAt: 1,
    },
  ];

  it('worden gelezen in het takenformaat van de interface', async () => {
    importEntities(old);
    expect(await view('t')).toEqual({
      id: 't', title: 'Koffiemachine', notes: 'Ontkalken', due: '2026-12-05', time: '08:00', rep: 'elke 1e zaterdag', prio: 2,
      inbox: false, project: 'p', section: 'Backlog', parent: null, labels: ['WAITING_FOR'], deadline: '2026-12-31', ext: '',
    });
    expect(await view('d')).toBeUndefined();
  });

  it('behouden hun herhaling als de datum wordt verzet', async () => {
    importEntities(old);
    await Store.reschedule(await view('t'), '2026-12-12', '08:00');
    expect(await view('t')).toMatchObject({ due: '2026-12-12', rep: 'elke 1e zaterdag' });
    expect(raw('t').rep).toBe('elke 1e zaterdag');
    expect(raw('t').due).toEqual({ date: '2026-12-12', time: '08:00' });
  });

  it('vertaalt oude herhalingen naar zinnen die de interface begrijpt', () => {
    const cases: [Parameters<typeof legacyRep>[0], string][] = [
      [{ every: 1, unit: 'day' }, 'elke dag'],
      [{ every: 3, unit: 'day' }, 'elke 3 dagen'],
      [{ every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] }, 'elke werkdag'],
      [{ every: 1, unit: 'week', weekdays: [4] }, 'elke donderdag'],
      [{ every: 2, unit: 'week' }, 'elke 2 weken'],
      [{ every: 1, unit: 'month' }, 'elke maand'],
      [{ every: 3, unit: 'month' }, 'elke 3 maanden'],
      [{ every: 1, unit: 'month', nth: { n: 2, weekday: 1 } }, 'elke 2e maandag'],
      [{ every: 1, unit: 'year' }, 'elk jaar'],
    ];
    for (const [rule, text] of cases) {
      expect(legacyRep(rule)).toBe(text);
      expect(Repeat.valid(text), text).toBe(true);
    }
  });
});

describe('synchronisatie', () => {
  it('markeert wijzigingen als te versturen en ruimt op na bevestiging', async () => {
    const id = await Store.add({ title: 'Nieuw' });
    expect(getState().dirty[id]).toBe(true);
    applyRemote([], 5, [raw(id)]);
    expect(getState().dirty[id]).toBeUndefined();
    expect(getState().cursor).toBe(5);
  });

  it('houdt een wijziging vast die tijdens het versturen is gemaakt', async () => {
    const id = await Store.add({ title: 'v1' });
    const sent = raw(id);
    put([{ ...raw(id), content: 'v2' }]);
    applyRemote([], 1, [sent]);
    expect(getState().dirty[id]).toBe(true);
    expect(raw(id).content).toBe('v2');
  });

  it('neemt een nieuwere versie van een ander apparaat over en meldt dat', async () => {
    const id = await Store.add({ title: 'Lokaal' });
    let seen = 0;
    const off = Store.onRemote(() => seen++);
    applyRemote([{ ...raw(id), content: 'Van de telefoon', updatedAt: raw(id).updatedAt + 1000 }], 2, []);
    off();
    expect((await view(id)).title).toBe('Van de telefoon');
    expect(seen).toBe(1);
  });

  it('negeert een oudere versie en meldt dan niets', async () => {
    const id = await Store.add({ title: 'Lokaal nieuwer' });
    let seen = 0;
    const off = Store.onRemote(() => seen++);
    applyRemote([{ ...raw(id), content: 'Oud', updatedAt: raw(id).updatedAt - 1000 }], 2, []);
    off();
    expect((await view(id)).title).toBe('Lokaal nieuwer');
    expect(seen).toBe(0);
  });
});
