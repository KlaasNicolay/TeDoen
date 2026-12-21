/**
 * Doorgeefluik naar de Notion-API.
 *
 * Een webpagina mag de Notion-API niet rechtstreeks aanroepen (Notion staat dat niet toe), dus de app
 * stuurt zijn verzoeken via dit adres. De server bewaart niets: de Notion-sleutel komt bij elk verzoek
 * van het apparaat mee en wordt alleen doorgestuurd. Alleen de handelingen die de app nodig heeft zijn
 * toegestaan, en alleen vanaf de app zelf.
 */
const NOTION = 'https://api.notion.com/v1/';
const NOTION_VERSION = '2022-06-28';
const MAX_BODY = 200_000;
const ID = '[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}';

const ALLOWED: [string, RegExp][] = [
  ['POST', /^search$/],
  ['POST', new RegExp(`^databases/${ID}/query$`)],
  ['POST', /^pages$/],
  ['PATCH', new RegExp(`^pages/${ID}$`)],
  ['GET', /^comments$/],
  ['POST', /^comments$/],
];
const QUERY_KEYS = ['block_id', 'page_size', 'start_cursor'];

const reply = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ object: 'error', status, code, message }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/** Behandelt een verzoek op /api/notion/<pad>. `send` is fetch; apart meegegeven zodat het te testen is. */
export async function notionProxy(req: Request, send: typeof fetch = fetch): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/notion\//, '');

  // Alleen de app zelf: een andere website kan dit adres niet vanuit een browser gebruiken.
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return reply(403, 'forbidden', 'origin');
  if (!ALLOWED.some(([method, re]) => method === req.method && re.test(path))) return reply(404, 'not_allowed', 'path');

  const auth = req.headers.get('authorization') ?? '';
  if (!/^Bearer [A-Za-z0-9_\-.]{20,200}$/.test(auth)) return reply(401, 'unauthorized', 'token');

  let body: string | undefined;
  if (req.method !== 'GET') {
    body = await req.text();
    if (body.length > MAX_BODY) return reply(413, 'too_large', 'body');
    try {
      JSON.parse(body);
    } catch {
      return reply(400, 'invalid_json', 'body');
    }
  }

  const target = new URL(NOTION + path);
  for (const key of QUERY_KEYS) {
    const value = url.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }

  let res: Response;
  try {
    res = await send(target.toString(), {
      method: req.method,
      headers: { authorization: auth, 'notion-version': NOTION_VERSION, 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return reply(502, 'notion_unreachable', 'Notion is niet bereikbaar');
  }
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  const retry = res.headers.get('retry-after');
  if (retry) headers['retry-after'] = retry;
  return new Response(await res.text(), { status: res.status, headers });
}
