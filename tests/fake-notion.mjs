/**
 * Een nagebootste Notion-API voor de tests: twee databases (taken en projecten) met dezelfde kolommen
 * als de echte, en dezelfde regels voor wat een verzoek mag bevatten. Alleen de onderdelen die de app
 * gebruikt bestaan. Bevat uitsluitend demogegevens.
 */
const SCHEMA = {
  tasks: {
    Taak: 'title',
    Beschrijving: 'rich_text',
    Datum: 'date',
    Herhaling: 'rich_text',
    Prioriteit: 'select',
    Project: 'relation',
    Sectie: 'rich_text',
    Hoofdtaak: 'relation',
    Labels: 'multi_select',
    Deadline: 'date',
    Klaar: 'checkbox',
    'Afgerond op': 'date',
    'Bron-id': 'rich_text',
    Volgorde: 'number',
  },
  projects: { Naam: 'title', Map: 'select', Volgorde: 'number', Secties: 'rich_text', Gearchiveerd: 'checkbox' },
};
const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
const hex = (n) => n.toString(16).padStart(32, '0');
const dash = (s) => s.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const norm = (s) => String(s ?? '').replace(/-/g, '').toLowerCase();
const bad = (message) => ({ status: 400, body: { object: 'error', status: 400, code: 'validation_error', message } });
const richOut = (items) => items.map((x) => ({ type: 'text', text: { content: x.text.content, link: null }, plain_text: x.text.content, href: null }));

function checkRich(name, items) {
  if (!Array.isArray(items) || items.length > 100) throw new Error(`${name} should be an array of rich text`);
  for (const x of items) {
    if (typeof x?.text?.content !== 'string') throw new Error(`${name}: text.content should be a string`);
    if (x.text.content.length > 2000) throw new Error(`${name}: text.content.length should be ≤ 2000`);
  }
  return richOut(items);
}

/** Zet een waarde zoals de app hem stuurt om naar wat Notion bewaart; gooit bij een ongeldige vorm. */
function convert(kind, name, value) {
  const type = SCHEMA[kind][name];
  if (!type) throw new Error(`${name} is not a property that exists.`);
  if (!value || typeof value !== 'object' || !(type in value)) throw new Error(`${name} is expected to be ${type}.`);
  const v = value[type];
  switch (type) {
    case 'title':
    case 'rich_text':
      return { type, [type]: checkRich(name, v) };
    case 'number':
      if (v !== null && typeof v !== 'number') throw new Error(`${name} should be a number`);
      return { type, number: v };
    case 'checkbox':
      if (typeof v !== 'boolean') throw new Error(`${name} should be a boolean`);
      return { type, checkbox: v };
    case 'select':
      if (v !== null && (typeof v.name !== 'string' || !v.name || v.name.includes(','))) throw new Error(`${name}: invalid select option`);
      return { type, select: v ? { name: v.name } : null };
    case 'multi_select':
      if (!Array.isArray(v) || v.some((o) => typeof o?.name !== 'string' || !o.name || o.name.includes(','))) throw new Error(`${name}: invalid multi_select`);
      return { type, multi_select: v.map((o) => ({ name: o.name })) };
    case 'date':
      if (v !== null && (typeof v.start !== 'string' || !DATE.test(v.start))) throw new Error(`${name}: start should be a valid ISO 8601 date string`);
      return { type, date: v ? { start: v.start, end: null, time_zone: null } : null };
    case 'relation':
      if (!Array.isArray(v) || v.some((o) => !/^[0-9a-f]{32}$/.test(norm(o?.id)))) throw new Error(`${name}: invalid relation`);
      return { type, relation: v.map((o) => ({ id: dash(norm(o.id)) })) };
    default:
      throw new Error(`unsupported ${type}`);
  }
}
const empty = (type) =>
  ({ title: [], rich_text: [], number: null, checkbox: false, select: null, multi_select: [], date: null, relation: [] })[type];

export function createFakeNotion({ token = 'ntn_test_0123456789abcdefghij', shared = true } = {}) {
  const db = { tasks: hex(0xa1), projects: hex(0xa2) };
  const pages = new Map(); // id zonder streepjes -> pagina
  const comments = [];
  const log = [];
  let next = 0x1000;
  const state = { token, shared, down: false, failNext: [], delay: 0 };

  function create(kind, properties, extra = {}) {
    const id = hex(next++);
    const props = {};
    for (const [name, type] of Object.entries(SCHEMA[kind])) props[name] = { type, [type]: empty(type) };
    for (const [name, value] of Object.entries(properties)) props[name] = convert(kind, name, value);
    const page = { object: 'page', id: dash(id), kind, archived: false, created_time: new Date().toISOString(), properties: props, ...extra };
    pages.set(id, page);
    return page;
  }
  const out = (p) => ({ object: 'page', id: p.id, archived: p.archived, in_trash: p.archived, created_time: p.created_time, parent: { type: 'database_id', database_id: dash(db[p.kind]) }, properties: p.properties, url: `https://www.notion.so/${norm(p.id)}` });

  /** Handig voor het vullen: gewone waarden in plaats van Notion-vormen. */
  const T = (s) => [{ text: { content: s } }];
  function addProject(name, { map, order, sections, archived } = {}) {
    const p = { Naam: { title: T(name) } };
    if (map) p.Map = { select: { name: map } };
    if (order !== undefined) p.Volgorde = { number: order };
    if (sections) p.Secties = { rich_text: T(sections) };
    if (archived) p.Gearchiveerd = { checkbox: true };
    return norm(create('projects', p).id);
  }
  function addTask(title, o = {}) {
    const p = { Taak: { title: T(title) } };
    if (o.notes) p.Beschrijving = { rich_text: T(o.notes) };
    if (o.date) p.Datum = { date: { start: o.date } };
    if (o.rep) p.Herhaling = { rich_text: T(o.rep) };
    if (o.prio) p.Prioriteit = { select: { name: `P${o.prio}` } };
    if (o.project) p.Project = { relation: [{ id: o.project }] };
    if (o.section) p.Sectie = { rich_text: T(o.section) };
    if (o.parent) p.Hoofdtaak = { relation: [{ id: o.parent }] };
    if (o.labels) p.Labels = { multi_select: o.labels.map((name) => ({ name })) };
    if (o.deadline) p.Deadline = { date: { start: o.deadline } };
    if (o.done) p.Klaar = { checkbox: true };
    return norm(create('tasks', p).id);
  }

  function matches(page, filter) {
    if (!filter) return true;
    const type = SCHEMA[page.kind][filter.property];
    if (type !== 'checkbox' || !filter.checkbox) throw new Error('filter not supported by the fake');
    const v = page.properties[filter.property].checkbox;
    if ('equals' in filter.checkbox) return v === filter.checkbox.equals;
    if ('does_not_equal' in filter.checkbox) return v !== filter.checkbox.does_not_equal;
    throw new Error('filter not supported by the fake');
  }

  /** Eén verzoek, zoals het bij api.notion.com/v1/<path> zou aankomen. */
  function handle(method, path, query, body, auth, version) {
    log.push({ method, path, query, body });
    if (state.down) return { status: 503, body: { object: 'error', status: 503, code: 'service_unavailable', message: 'down' } };
    if (state.failNext.length) {
      const status = state.failNext.shift();
      if (status) return { status, body: { object: 'error', status, code: status === 429 ? 'rate_limited' : 'internal_server_error', message: 'fake' }, headers: status === 429 ? { 'retry-after': '0' } : {} };
    }
    if (version !== '2022-06-28') return bad('missing or unsupported Notion-Version');
    if (auth !== `Bearer ${state.token}`) return { status: 401, body: { object: 'error', status: 401, code: 'unauthorized', message: 'API token is invalid.' } };
    try {
      if (method === 'POST' && path === 'search') {
        if (body?.filter?.property !== 'object' || body.filter.value !== 'database') return bad('filter');
        const results = !state.shared
          ? []
          : ['tasks', 'projects'].map((kind) => ({
              object: 'database',
              id: dash(db[kind]),
              title: richOut(T(kind === 'tasks' ? 'TeDoen' : 'Projecten')),
              properties: Object.fromEntries(Object.entries(SCHEMA[kind]).map(([name, type]) => [name, { id: name, name, type, [type]: {} }])),
            }));
        return { status: 200, body: { object: 'list', results, has_more: false, next_cursor: null } };
      }
      let m = path.match(/^databases\/([0-9a-f-]+)\/query$/);
      if (method === 'POST' && m) {
        const kind = Object.keys(db).find((k) => db[k] === norm(m[1]));
        if (!kind || !state.shared) return { status: 404, body: { object: 'error', status: 404, code: 'object_not_found', message: 'Could not find database' } };
        for (const k of Object.keys(body ?? {})) if (!['filter', 'sorts', 'page_size', 'start_cursor'].includes(k)) return bad(`body.${k} should be not present`);
        const size = body?.page_size ?? 100;
        if (size > 100) return bad('page_size should be ≤ 100');
        const all = [...pages.values()].filter((p) => p.kind === kind && !p.archived && matches(p, body?.filter));
        const start = body?.start_cursor ? Number(body.start_cursor) : 0;
        const slice = all.slice(start, start + size);
        const more = start + size < all.length;
        return { status: 200, body: { object: 'list', results: slice.map(out), has_more: more, next_cursor: more ? String(start + size) : null } };
      }
      if (method === 'POST' && path === 'pages') {
        const kind = Object.keys(db).find((k) => db[k] === norm(body?.parent?.database_id));
        if (!kind) return bad('parent.database_id');
        if (!body.properties?.[kind === 'tasks' ? 'Taak' : 'Naam']) return bad('title is required');
        return { status: 200, body: out(create(kind, body.properties)) };
      }
      m = path.match(/^pages\/([0-9a-f-]+)$/);
      if (method === 'PATCH' && m) {
        const page = pages.get(norm(m[1]));
        if (!page) return { status: 404, body: { object: 'error', status: 404, code: 'object_not_found', message: 'Could not find page' } };
        for (const k of Object.keys(body ?? {})) if (!['properties', 'archived', 'in_trash'].includes(k)) return bad(`body.${k} should be not present`);
        if (page.archived && body.archived !== false && body.in_trash !== false) return bad("Can't edit block that is archived. You must unarchive the block before editing.");
        const converted = {};
        for (const [name, value] of Object.entries(body.properties ?? {})) converted[name] = convert(page.kind, name, value);
        Object.assign(page.properties, converted);
        if (typeof body.archived === 'boolean') page.archived = body.archived;
        if (typeof body.in_trash === 'boolean') page.archived = body.in_trash;
        return { status: 200, body: out(page) };
      }
      if (method === 'GET' && path === 'comments') {
        const id = norm(query?.block_id);
        if (!pages.has(id)) return { status: 404, body: { object: 'error', status: 404, code: 'object_not_found', message: 'Could not find block' } };
        return { status: 200, body: { object: 'list', results: comments.filter((c) => c.page === id).map((c) => c.out), has_more: false, next_cursor: null } };
      }
      if (method === 'POST' && path === 'comments') {
        const id = norm(body?.parent?.page_id);
        if (!pages.has(id)) return { status: 404, body: { object: 'error', status: 404, code: 'object_not_found', message: 'Could not find page' } };
        const c = { object: 'comment', id: dash(hex(next++)), created_time: new Date().toISOString(), rich_text: checkRich('rich_text', body.rich_text) };
        comments.push({ page: id, out: c });
        return { status: 200, body: c };
      }
      return { status: 400, body: { object: 'error', status: 400, code: 'invalid_request_url', message: 'Invalid request URL.' } };
    } catch (e) {
      return bad(e.message);
    }
  }

  /** Als fetch voor het doorgeefluik op de server (worker/notion.ts). */
  async function upstream(url, init) {
    const u = new URL(url);
    if (state.delay) await new Promise((r) => setTimeout(r, state.delay));
    const r = handle(init.method, u.pathname.replace(/^\/v1\//, ''), Object.fromEntries(u.searchParams), init.body ? JSON.parse(init.body) : undefined, init.headers.authorization, init.headers['notion-version']);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json', ...(r.headers ?? {}) } });
  }

  const plain = (page) => {
    const p = page.properties;
    const t = (x) => (x?.[x.type] ?? []).map((y) => y.plain_text).join('');
    const rel = (x) => norm(x?.relation?.[0]?.id) || null;
    return page.kind === 'tasks'
      ? { id: norm(page.id), archived: page.archived, title: t(p.Taak), notes: t(p.Beschrijving), date: p.Datum.date?.start ?? null, rep: t(p.Herhaling), prio: p.Prioriteit.select?.name ?? null, project: rel(p.Project), section: t(p.Sectie), parent: rel(p.Hoofdtaak), labels: p.Labels.multi_select.map((x) => x.name), deadline: p.Deadline.date?.start ?? null, done: p.Klaar.checkbox, doneOn: p['Afgerond op'].date?.start ?? null }
      : { id: norm(page.id), archived: page.archived, name: t(p.Naam), map: p.Map.select?.name ?? null, order: p.Volgorde.number, sections: t(p.Secties), archivedFlag: p.Gearchiveerd.checkbox };
  };

  return {
    db,
    state,
    log,
    handle,
    upstream,
    addProject,
    addTask,
    /** Leesbare inhoud van een pagina, of van alle pagina's van een soort. */
    get: (id) => (pages.has(norm(id)) ? plain(pages.get(norm(id))) : null),
    all: (kind) => [...pages.values()].filter((p) => p.kind === kind).map(plain),
    find: (kind, title) => [...pages.values()].filter((p) => p.kind === kind).map(plain).find((p) => (p.title ?? p.name) === title) ?? null,
    comments: () => comments.map((c) => ({ page: c.page, text: c.out.rich_text.map((x) => x.plain_text).join('') })),
  };
}
