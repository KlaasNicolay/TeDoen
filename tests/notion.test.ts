import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStore, type StoreError, type ViewTask } from '../src/lib/notion';
import { notionProxy } from '../worker/notion';
// @ts-expect-error -- gewone JavaScript-module zonder typen
import { Repeat } from '../src/ui/core.js';
// @ts-expect-error -- gewone JavaScript-module zonder typen
import { createFakeNotion } from './fake-notion.mjs';

process.env.TZ = 'Europe/Amsterdam';

const TOKEN = 'ntn_test_0123456789abcdefghij';
type Fake = ReturnType<typeof createFakeNotion>;
let fake: Fake;
let store: ReturnType<typeof makeStore>;
let network = true;

/** De app praat met /api/notion; in de test loopt dat door het echte doorgeefluik naar de nagebootste Notion. */
function wire() {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (!network) return Promise.reject(new TypeError('Failed to fetch'));
    return notionProxy(new Request(`https://app.test${url}`, init), fake.upstream as typeof fetch);
  });
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const byTitle = (list: ViewTask[], title: string) => list.find((t) => t.title === title)!;
async function caught(p: Promise<unknown>): Promise<StoreError> {
  try {
    await p;
  } catch (e) {
    return e as StoreError;
  }
  throw new Error('had moeten mislukken');
}

beforeEach(async () => {
  network = true;
  fake = createFakeNotion();
  wire();
  store = makeStore(Repeat);
  store.disconnect();
  await store.connect(TOKEN);
});

describe('verbinden', () => {
  it('vindt de twee databases aan hun kolommen', () => {
    expect(store.status().connected).toBe(true);
    expect(JSON.parse(localStorage.getItem('tedoen.notion')!)).toEqual({ token: TOKEN, tasks: fake.db.tasks, projects: fake.db.projects });
  });
  it('meldt een verkeerde sleutel', async () => {
    store.disconnect();
    const e = await caught(store.connect('ntn_verkeerd_0123456789abcdefghij'));
    expect(e.code).toBe('unauthorized');
    expect(store.status().connected).toBe(false);
  });
  it('meldt het als de databases niet met de koppeling zijn gedeeld', async () => {
    store.disconnect();
    fake.state.shared = false;
    expect((await caught(store.connect(TOKEN))).code).toBe('no_database');
  });
});

describe('laden', () => {
  it('zet projecten, mappen en taken om naar het vaste formaat', async () => {
    const web = fake.addProject('Website', { map: 'Freelance', order: 1, sections: 'Ontwerp, Bouw' });
    const los = fake.addProject('Zonder map', { order: 30 });
    const oud = fake.addProject('Afgesloten', { map: 'Areas', order: 21, archived: true });
    const hoofd = fake.addTask('Offerte', { project: web, section: 'Ontwerp', prio: 1, date: '2026-12-24T09:30:00.000+01:00', rep: 'elke week', labels: ['WAITING_FOR', 'ERRANDS'], deadline: '2026-12-31', notes: 'Bellen' });
    fake.addTask('Sub', { project: web, parent: hoofd });
    fake.addTask('In de inbox');
    fake.addTask('Klaar', { project: web, done: true });
    const d = await store.load();

    expect(d.projects.map((p) => p.id).slice(0, 3)).toEqual(['map:Freelance', 'map:Persoonlijk', 'map:Areas']);
    expect(d.projects.find((p) => p.id === web)).toEqual({ id: web, name: 'Website', parent: 'map:Freelance', order: 1, sections: ['Ontwerp', 'Bouw'], done: false });
    expect(d.projects.find((p) => p.id === los)).toMatchObject({ parent: null, order: 30 });
    expect(d.projects.find((p) => p.id === oud)).toMatchObject({ parent: 'map:Areas', done: true });

    expect(d.tasks.map((t) => t.title).sort()).toEqual(['In de inbox', 'Offerte', 'Sub']);
    expect(byTitle(d.tasks, 'Offerte')).toEqual({
      id: hoofd, title: 'Offerte', notes: 'Bellen', due: '2026-12-24', time: '09:30', rep: 'elke week', prio: 1, inbox: false,
      project: web, section: 'Ontwerp', parent: null, labels: ['WAITING_FOR', 'ERRANDS'], deadline: '2026-12-31', ext: '',
    });
    expect(byTitle(d.tasks, 'Sub')).toMatchObject({ parent: hoofd, project: web, prio: 4, due: null });
    expect(byTitle(d.tasks, 'In de inbox')).toMatchObject({ inbox: true, project: null });
  });

  it('haalt meer dan honderd taken op', async () => {
    for (let i = 0; i < 230; i++) fake.addTask(`Taak ${i}`);
    expect((await store.load()).tasks).toHaveLength(230);
  });

  it('zet een taak van een verdwenen project of hoofdtaak in de Inbox', async () => {
    fake.addTask('Wees', { project: '0'.repeat(31) + '9', section: 'X', parent: '0'.repeat(31) + '8' });
    expect(byTitle((await store.load()).tasks, 'Wees')).toMatchObject({ inbox: true, project: null, section: '', parent: null });
  });
});

describe('taken', () => {
  it('maakt een taak aan met alle velden', async () => {
    const web = fake.addProject('Website', { map: 'Freelance' });
    await store.load();
    const id = await store.add({ title: 'Nieuw', notes: 'Toelichting', prio: 2, project: web, section: 'Bouw', due: '2026-12-28', time: '14:00', rep: 'elke maandag', labels: ['Wachten op', 'thuis'], deadline: '2027-01-05' });
    expect(fake.get(id)).toMatchObject({
      title: 'Nieuw', notes: 'Toelichting', prio: 'P2', project: web, section: 'Bouw', date: '2026-12-28T14:00:00+01:00',
      rep: 'elke maandag', labels: ['WAITING_FOR', 'thuis'], deadline: '2027-01-05', done: false,
    });
  });
  it('geeft een subtaak het project en de sectie van de hoofdtaak', async () => {
    const web = fake.addProject('Website');
    const hoofd = fake.addTask('Hoofd', { project: web, section: 'Bouw' });
    await store.load();
    const id = await store.add({ title: 'Sub', parent: hoofd });
    expect(fake.get(id)).toMatchObject({ parent: hoofd, project: web, section: 'Bouw', prio: 'P4' });
  });
  it('weigert een taak in een map', async () => {
    await store.load();
    const e = await caught(store.add({ title: 'X', project: 'map:Freelance' }));
    expect(e.code).toBe('plain');
    expect(fake.all('tasks')).toHaveLength(0);
  });
  it('splitst een lange omschrijving in stukken van 2000 tekens', async () => {
    await store.load();
    const long = 'a'.repeat(4500);
    const id = await store.add({ title: 'Lang', notes: long });
    expect(fake.get(id)!.notes).toBe(long);
  });

  it('schrijft alleen de gewijzigde velden', async () => {
    const web = fake.addProject('Website');
    const id = fake.addTask('Oud', { project: web, section: 'Bouw', prio: 3, notes: 'blijft' });
    const t = byTitle((await store.load()).tasks, 'Oud');
    fake.log.length = 0;
    await store.update(t, { title: 'Nieuw', prio: 1 }, { ...t, title: 'Nieuw', prio: 1 });
    expect(Object.keys(fake.log[0].body.properties).sort()).toEqual(['Prioriteit', 'Taak']);
    expect(fake.get(id)).toMatchObject({ title: 'Nieuw', prio: 'P1', notes: 'blijft', section: 'Bouw' });
  });
  it('verplaatst naar een ander project en naar de Inbox', async () => {
    const a = fake.addProject('A');
    const b = fake.addProject('B');
    const id = fake.addTask('Taak', { project: a, section: 'Bouw' });
    const t = byTitle((await store.load()).tasks, 'Taak');
    await store.update(t, { project: b, section: '' }, { ...t, project: b, section: '' });
    expect(fake.get(id)).toMatchObject({ project: b, section: '' });
    await store.update(t, { project: null }, { ...t, project: null, section: '' });
    expect(fake.get(id)).toMatchObject({ project: null, section: '' });
  });
  it('wijzigt labels, datum, deadline en herhaling', async () => {
    const id = fake.addTask('Taak', { date: '2026-12-22', deadline: '2026-12-30', labels: ['ERRANDS'], rep: 'elke dag' });
    const t = byTitle((await store.load()).tasks, 'Taak');
    await store.update(t, { labels: ['wachten op'], due: '2026-12-25', deadline: null, rep: '' }, { ...t, labels: ['wachten op'], due: '2026-12-25', deadline: null, rep: '' });
    expect(fake.get(id)).toMatchObject({ labels: ['WAITING_FOR'], date: '2026-12-25', deadline: null, rep: '' });
  });

  it('rondt af en zet terug', async () => {
    const id = fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    expect(await store.complete(t)).toEqual({ recurred: false });
    expect(fake.get(id)).toMatchObject({ done: true, doneOn: today() });
    expect((await store.load()).tasks).toHaveLength(0);
    await store.reopen(t);
    expect(fake.get(id)).toMatchObject({ done: false, doneOn: null });
  });
  it('schuift een terugkerende taak door in plaats van hem af te ronden', async () => {
    const id = fake.addTask('Vuilnis', { date: '2026-12-01T08:00:00.000+01:00', rep: 'elke dag' });
    const t = byTitle((await store.load()).tasks, 'Vuilnis');
    const r = await store.complete(t);
    expect(r.recurred).toBe(true);
    expect(r.due! > today()).toBe(true);
    expect(fake.get(id)).toMatchObject({ done: false, date: `${r.due}T08:00:00+01:00` });
    await store.reopen(t, { recurred: true, due: '2026-12-01', time: '08:00' });
    expect(fake.get(id)!.date).toBe('2026-12-01T08:00:00+01:00');
  });
  it('meldt een herhaling die niet te begrijpen is', async () => {
    fake.addTask('Vreemd', { date: '2026-12-01', rep: 'af en toe' });
    const t = byTitle((await store.load()).tasks, 'Vreemd');
    expect((await caught(store.complete(t))).code).toBe('rep_unknown');
  });
  it('plant in, met en zonder tijd, en haalt de datum weg', async () => {
    const id = fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    await store.reschedule(t, '2026-07-01', '09:15');
    expect(fake.get(id)!.date).toBe('2026-07-01T09:15:00+02:00'); // zomertijd
    await store.reschedule(t, '2026-07-02');
    expect(fake.get(id)!.date).toBe('2026-07-02');
    await store.clearDue(t);
    expect(fake.get(id)!.date).toBeNull();
    await store.setRepeat(t, 'elke week');
    expect(fake.get(id)!.rep).toBe('elke week');
  });

  it('verwijdert een taak met subtaken en zet hem terug', async () => {
    const hoofd = fake.addTask('Hoofd');
    const sub = fake.addTask('Sub', { parent: hoofd });
    const subsub = fake.addTask('Subsub', { parent: sub });
    const ander = fake.addTask('Ander');
    await store.load();
    const ids = await store.deleteTask(hoofd);
    expect(ids.sort()).toEqual([hoofd, sub, subsub].sort());
    expect([hoofd, sub, subsub].map((id) => fake.get(id)!.archived)).toEqual([true, true, true]);
    expect(fake.get(ander)!.archived).toBe(false);
    expect((await store.load()).tasks.map((t) => t.title)).toEqual(['Ander']);
    await store.restore(ids);
    expect((await store.load()).tasks).toHaveLength(4);
  });

  it('leest en plaatst opmerkingen', async () => {
    fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    expect(await store.comments(t)).toEqual([]);
    await store.addComment(t, 'Eerste opmerking');
    const list = await store.comments(t);
    expect(list).toHaveLength(1);
    expect(list[0].text).toBe('Eerste opmerking');
    expect(list[0].when).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});

describe('projecten', () => {
  it('maakt een project aan in een map, achteraan', async () => {
    fake.addProject('Eerste', { map: 'Persoonlijk', order: 10 });
    fake.addProject('Tweede', { map: 'Persoonlijk', order: 25 });
    await store.load();
    const id = await store.addProject('Derde', 'map:Persoonlijk');
    expect(fake.get(id)).toMatchObject({ name: 'Derde', map: 'Persoonlijk', order: 35 });
    const zonder = await store.addProject('Zonder map', null);
    expect(fake.get(zonder)).toMatchObject({ map: null, order: 10 });
    expect((await store.load()).projects.find((p) => p.id === id)).toMatchObject({ parent: 'map:Persoonlijk' });
  });
  it('hernoemt, verplaatst en geeft secties', async () => {
    const id = fake.addProject('Oud', { map: 'Freelance', order: 1 });
    await store.load();
    await store.renameProject(id, 'Nieuw');
    await store.moveProject(id, 'map:Areas', 15, true);
    await store.addSection(id, ['Een', 'Twee']);
    expect(fake.get(id)).toMatchObject({ name: 'Nieuw', map: 'Areas', order: 15, sections: 'Een, Twee' });
    await store.moveProject(id, null, 40, true);
    expect(fake.get(id)).toMatchObject({ map: null, order: 40 });
    await store.moveProject(id, null, 45, false);
    expect(fake.get(id)).toMatchObject({ map: null, order: 45 });
  });
  it('laat mappen met rust', async () => {
    const id = fake.addProject('P');
    await store.load();
    fake.log.length = 0;
    expect((await caught(store.renameProject('map:Areas', 'X'))).code).toBe('plain');
    expect((await caught(store.addSection('map:Areas', ['X']))).code).toBe('plain');
    expect((await caught(store.deleteProject('map:Areas'))).code).toBe('plain');
    expect((await caught(store.moveProject(id, id, 1, true))).code).toBe('plain');
    expect((await caught(store.addProject('X', id))).code).toBe('plain');
    await store.moveProject('map:Areas', null, 5, false);
    expect(fake.log).toHaveLength(0);
  });
  it('verwijdert een project met zijn open taken en zet alles terug', async () => {
    const p = fake.addProject('Weg', { map: 'Freelance' });
    const q = fake.addProject('Blijft');
    const ids = Array.from({ length: 7 }, (_, i) => fake.addTask(`Taak ${i}`, { project: p }));
    const klaar = fake.addTask('Al klaar', { project: p, done: true });
    const ander = fake.addTask('Ander', { project: q });
    await store.load();
    const gone = await store.deleteProject(p);
    expect(gone[0]).toBe(p);
    expect(gone.slice(1).sort()).toEqual([...ids].sort());
    expect(fake.get(p)!.archived).toBe(true);
    expect(ids.every((id) => fake.get(id)!.archived)).toBe(true);
    expect(fake.get(klaar)!.archived).toBe(false);
    expect(fake.get(ander)!.archived).toBe(false);
    const d = await store.load();
    expect(d.projects.some((x) => x.id === p)).toBe(false);
    expect(d.tasks.map((t) => t.title)).toEqual(['Ander']);
    await store.restore(gone);
    expect((await store.load()).tasks).toHaveLength(8);
  });
  it('meldt bij een storing halverwege wat al weg is, en laat het project staan', async () => {
    const p = fake.addProject('Weg');
    for (let i = 0; i < 6; i++) fake.addTask(`Taak ${i}`, { project: p });
    await store.load();
    fake.state.failNext = [0, 0, 0, 500];
    const e = await caught(store.deleteProject(p));
    expect(e.code).toBe('unavailable');
    expect(e.done!.length).toBeGreaterThanOrEqual(3);
    expect(fake.get(p)!.archived).toBe(false);
    await store.restore(e.done!);
    expect(fake.all('tasks').some((t: { archived: boolean }) => t.archived)).toBe(false);
  });
});

describe('storingen', () => {
  it('probeert opnieuw als Notion het te druk heeft', async () => {
    const id = fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    fake.state.failNext = [429, 429];
    await store.reschedule(t, '2026-12-30');
    expect(fake.get(id)!.date).toBe('2026-12-30');
  });
  it('toont zonder verbinding de laatst geladen stand en weigert wijzigingen', async () => {
    fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    network = false;
    const d = await store.load();
    expect(d.tasks.map((x) => x.title)).toEqual(['Taak']);
    expect(store.status().offline).toBe(true);
    const e = await caught(store.reschedule(t, '2026-12-30'));
    expect(e.code).toBe('network');
    expect(store.ambiguous(e)).toBe(true);
    network = true;
    await store.load();
    expect(store.status().offline).toBe(false);
  });
  it('markeert een serverfout bij schrijven als onzeker, bij lezen niet', async () => {
    fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    fake.state.failNext = [500];
    expect(store.ambiguous(await caught(store.reschedule(t, '2026-12-30')))).toBe(true);
    fake.state.failNext = [500];
    expect(store.ambiguous(await caught(store.comments(t)))).toBe(false);
  });
  it('geeft bij een geweigerde wijziging de uitleg van Notion door', async () => {
    fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    const e = await caught(store.reschedule(t, 'geen-datum'));
    expect(e.code).toBe('validation');
    expect(store.errText(e)).toContain('ISO 8601');
  });
  it('zegt het als opmerkingen voor de koppeling uit staan', async () => {
    fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    fake.state.failNext = [403];
    const e = await caught(store.comments(t));
    expect(e.code).toBe('plain');
    expect(store.errText(e)).toContain('Opmerkingen staan uit');
    fake.state.failNext = [403];
    expect((await caught(store.addComment(t, 'x'))).code).toBe('plain');
  });
  it('telt wijzigingen, zodat een trage verversing ze niet overschrijft', async () => {
    fake.addTask('Taak');
    const t = byTitle((await store.load()).tasks, 'Taak');
    const before = store.writes();
    await store.reschedule(t, '2026-12-30');
    expect(store.writes()).toBeGreaterThan(before);
  });
});

describe('doorgeefluik op de server', () => {
  const call = (path: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
    notionProxy(new Request(`https://app.test/api/notion/${path}`, { ...init, headers: { authorization: `Bearer ${TOKEN}`, ...(init.headers ?? {}) } }), fake.upstream as typeof fetch);

  it('laat alleen toe wat de app nodig heeft', async () => {
    expect((await call('search', { method: 'POST', body: '{"filter":{"property":"object","value":"database"}}' })).status).toBe(200);
    expect((await call('users', { method: 'GET' })).status).toBe(404);
    expect((await call('databases/' + fake.db.tasks, { method: 'GET' })).status).toBe(404);
    expect((await call('pages/' + '0'.repeat(32), { method: 'DELETE' })).status).toBe(404);
    expect((await call('blocks/' + '0'.repeat(32) + '/children', { method: 'GET' })).status).toBe(404);
    expect((await call('databases/../users/query', { method: 'POST', body: '{}' })).status).toBe(404);
  });
  it('weigert een andere website en een verzoek zonder sleutel', async () => {
    fake.log.length = 0;
    expect((await call('search', { method: 'POST', body: '{}', headers: { origin: 'https://kwaad.example' } })).status).toBe(403);
    expect((await call('search', { method: 'POST', body: '{}', headers: { origin: 'https://app.test' } })).status).not.toBe(403);
    const r = await notionProxy(new Request('https://app.test/api/notion/search', { method: 'POST', body: '{}' }), fake.upstream as typeof fetch);
    expect(r.status).toBe(401);
    expect(fake.log).toHaveLength(1);
  });
  it('geeft het antwoord en de foutcode van Notion ongewijzigd door', async () => {
    const r = await call('pages/' + '0'.repeat(32), { method: 'PATCH', body: '{"archived":true}' });
    expect(r.status).toBe(404);
    expect(((await r.json()) as { code: string }).code).toBe('object_not_found');
    expect((await call('search', { method: 'POST', body: 'geen json' })).status).toBe(400);
  });
  it('meldt het als Notion niet bereikbaar is', async () => {
    const r = await notionProxy(new Request('https://app.test/api/notion/search', { method: 'POST', body: '{}', headers: { authorization: `Bearer ${TOKEN}` } }), (() => Promise.reject(new Error('x'))) as unknown as typeof fetch);
    expect(r.status).toBe(502);
  });
});
