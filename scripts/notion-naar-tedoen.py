"""Zet taken en projecten uit Notion om naar een importbestand voor TeDoen.

Gebruik:  python3 scripts/notion-naar-tedoen.py projecten.json taken-1.json [taken-2.json ...] uit.json

Elk invoerbestand is een antwoord van Notion op een query van de database "Projecten" of "Taken",
in de vorm {"results": [...]}. Het resultaat importeer je in de app via Instellingen -> Importeer bestand.

De id's in het bestand zijn afgeleid van de Notion-pagina ("n-<pagina-id>"). Daardoor werkt een tweede
import bestaande taken bij in plaats van ze te verdubbelen: de basis voor een latere synchronisatie.

Verwachte kolommen. Taken: Taak, Beschrijving, Datum, Herhaling, Prioriteit (P1-P4), Project, Sectie,
Hoofdtaak, Labels, Deadline, Volgorde, Klaar. Projecten: Naam, Map, Secties (kommalijst), Volgorde,
Gearchiveerd. Niet overgenomen: Bron-id, reacties en afgeronde taken.
"""
import collections, datetime, json, re, sys
from zoneinfo import ZoneInfo

*INPUTS, OUT = sys.argv[1:]
AMS = ZoneInfo('Europe/Amsterdam')

# Waarden van de kolom "Map" die een hoofdproject worden, met de kleur voor de projecten eronder.
FOLDERS = {'Freelance': 'polder', 'Persoonlijk': 'kaas', 'Areas': 'delft'}
OTHER_COLOR = 'oranje'
LABEL_COLORS = ['oranje', 'zee', 'polder', 'heide', 'tulp', 'kaas', 'lei', 'mos']

SHORT_DAYS = {'ma': 'maandag', 'di': 'dinsdag', 'wo': 'woensdag', 'do': 'donderdag', 'vr': 'vrijdag',
              'za': 'zaterdag', 'zo': 'zondag'}

# ── brongegevens ──
tasks, projects = {}, {}
for path in INPUTS:
    for r in json.load(open(path)).get('results', []):
        if 'Taak' in r:
            tasks.setdefault(r['url'], r)
        elif 'Naam' in r:
            projects.setdefault(r['url'], r)


# ── hulpjes ──
def pid(url):
    m = re.search(r'[0-9a-f]{32}', str(url or '').replace('-', ''), re.I)
    return m.group(0).lower() if m else None


def arr(x):
    if isinstance(x, str):
        try:
            x = json.loads(x)
        except Exception:
            return []
    return x if isinstance(x, list) else []


def txt(s):
    """Notion geeft markdown terug: tags, links en \\-escapes weghalen."""
    s = str(s or '')
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)

    def link(m):
        a = re.sub(r'\\(.)', r'\1', m.group(1))
        b = m.group(2)
        return b if (a == b or not a) else f'{a} ({b})'

    s = re.sub(r'\[([^\]]*)\]\(([^)\s]+)\)', link, s)
    s = re.sub(r'\\([\\`*_{}\[\]()#+\-.!|>~<"\'$&=])', r'\1', s)
    for a, b in (('&lt;', '<'), ('&gt;', '>'), ('&quot;', '"'), ('&#39;', "'"), ('&amp;', '&')):
        s = s.replace(a, b)
    return s.strip()


def split_date(start, is_dt):
    if not start:
        return None, None
    s = str(start)
    if str(is_dt) in ('1', 'True', 'true') and len(s) > 10:
        d = datetime.datetime.fromisoformat(s.replace('Z', '+00:00'))
        if d.tzinfo:
            d = d.astimezone(AMS)
        return d.strftime('%Y-%m-%d'), d.strftime('%H:%M')
    return s[:10], None


def number(value, fallback):
    return value if isinstance(value, (int, float)) else fallback


# ── projecten, mappen en secties ──
now_ms = int(datetime.datetime.now().timestamp() * 1000)
entities, notes = [], collections.Counter()


def base(i, kind):
    return {'id': i, 'kind': kind, 'updatedAt': 0}


rows = sorted(projects.values(), key=lambda r: number(r.get('Volgorde'), 999))
for f in FOLDERS:
    members = [r for r in rows if r.get('Map') == f]
    if members:
        first = min(number(r.get('Volgorde'), 999) for r in members)
        entities.append({**base(f'n-map-{f.lower()}', 'project'), 'name': f, 'color': FOLDERS[f], 'order': first - 0.5,
                         'favorite': False, 'archived': False, 'createdAt': now_ms, 'parentId': None})

section_id = {}  # (project, naam) -> id
proj_ids = set()
for r in rows:
    p = 'n-' + pid(r['url'])
    proj_ids.add(p)
    folder = r.get('Map') if r.get('Map') in FOLDERS else None
    entities.append({**base(p, 'project'), 'name': txt(r.get('Naam')) or 'Naamloos',
                     'color': FOLDERS[folder] if folder else OTHER_COLOR,
                     'order': number(r.get('Volgorde'), 999),
                     'favorite': False, 'archived': r.get('Gearchiveerd') == '__YES__', 'createdAt': now_ms,
                     'parentId': f'n-map-{folder.lower()}' if folder else None})
    for j, name in enumerate(x.strip() for x in txt(r.get('Secties')).split(',') if x.strip()):
        sid = f'{p}-s{j + 1}'
        section_id[(p, name)] = sid
        entities.append({**base(sid, 'section'), 'projectId': p, 'name': name, 'order': j + 1})

# ── labels ──
label_names = []
for r in tasks.values():
    for label in arr(r.get('Labels')):
        if label not in label_names:
            label_names.append(label)
label_id = {}
for i, label in enumerate(label_names):
    label_id[label] = 'n-label-' + re.sub(r'[^a-z0-9]+', '-', label.lower()).strip('-')
    entities.append({**base(label_id[label], 'label'), 'name': label, 'color': LABEL_COLORS[i % len(LABEL_COLORS)],
                     'order': i + 1})

# ── taken ──
open_ids = {'n-' + pid(r['url']) for r in tasks.values() if r.get('Klaar') != '__YES__'}
for i, r in enumerate(tasks.values()):
    if r.get('Klaar') == '__YES__':
        notes['al afgerond, overgeslagen'] += 1
        continue
    tid = 'n-' + pid(r['url'])
    proj = next(('n-' + pid(u) for u in arr(r.get('Project')) if pid(u)), None)
    if proj not in proj_ids:
        proj = 'inbox'
        notes['zonder project -> Inbox'] += 1
    sec_name = txt(r.get('Sectie'))
    sec = None
    if proj != 'inbox' and sec_name:
        if (proj, sec_name) not in section_id:
            sid = f'{proj}-s{len([k for k in section_id if k[0] == proj]) + 1}x'
            section_id[(proj, sec_name)] = sid
            entities.append({**base(sid, 'section'), 'projectId': proj, 'name': sec_name, 'order': 99})
            notes['sectie aangemaakt die niet bij het project stond'] += 1
        sec = section_id[(proj, sec_name)]
    parent = next(('n-' + pid(u) for u in arr(r.get('Hoofdtaak')) if pid(u)), None)
    if parent and parent not in open_ids:
        parent = None
        notes['hoofdtaak al afgerond -> losse taak'] += 1
    description = txt(r.get('Beschrijving'))
    date, time = split_date(r.get('date:Datum:start'), r.get('date:Datum:is_datetime'))
    rep = txt(r.get('Herhaling'))
    due = None
    if date:
        due = {'date': date}
        if time:
            due['time'] = time
    if rep:
        # De zin gaat mee zoals hij is: de app rekent er zelf mee. Alleen twee schrijfwijzen uit Todoist
        # die de app niet kent worden rechtgezet ("elke volgende ma" -> "elke maandag").
        rep = re.sub(r'\bvolgende?\s+', '', rep.lower())
        rep = re.sub(r'\b(ma|di|wo|do|vr|za|zo)$', lambda m: SHORT_DAYS[m.group(1)], rep)
        notes['met herhaling'] += 1
        m = re.search(r'\bom\s+(\d{1,2})[:.](\d{2})', rep)
        if m and due and 'time' not in due:
            due['time'] = f'{int(m.group(1)):02d}:{m.group(2)}'
    pr = re.sub(r'\D', '', str(r.get('Prioriteit') or ''))
    deadline, _ = split_date(r.get('date:Deadline:start'), 0)
    if deadline:
        notes['met deadline'] += 1
    entities.append({**base(tid, 'task'), 'content': txt(r.get('Taak')) or '(zonder titel)', 'description': description,
                     'projectId': proj, 'sectionId': sec, 'parentId': parent,
                     'order': number(r.get('Volgorde'), 1000 + i),
                     'priority': int(pr) if pr in ('1', '2', '3', '4') else 4, 'due': due,
                     'labels': [label_id[x] for x in arr(r.get('Labels'))], 'completedAt': None,
                     'createdAt': now_ms, 'deadline': deadline, 'rep': rep.lower()})

json.dump({'app': 'tedoen', 'version': 1, 'source': 'Notion',
           'exportedAt': datetime.datetime.now().isoformat(timespec='seconds'), 'entities': entities},
          open(OUT, 'w'), ensure_ascii=False, indent=1)
print('bron: taken', len(tasks), 'projecten', len(projects))
print('bestand:', dict(collections.Counter(e['kind'] for e in entities)))
print(dict(notes))
