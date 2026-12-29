// Starts the real food server code against fake USDA and Open Food Facts replies, and serves the web build.
// Usage: npx --prefix ../server tsx servers.ts <dist-dir>
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { Accounts } from '../server/src/accounts.ts';
import { createHandler } from '../server/src/app.ts';
import { createFoodService } from '../server/src/foods.ts';
import { parseUsdaSearch } from '../server/src/usda.ts';
import { Reports } from '../server/src/reports.ts';

const oats = { fdcId: 169705, dataType: 'SR Legacy', description: 'OATS, ROLLED', foodNutrients: [{ nutrientNumber: '208', value: 379 }, { nutrientNumber: '203', value: 13.2 }, { nutrientNumber: '205', value: 67.7 }, { nutrientNumber: '204', value: 6.5 }, { nutrientNumber: '291', value: 10.1 }, { nutrientNumber: '303', value: 4.3 }, { nutrientNumber: '309', value: 3.6 }] };
const banana = { fdcId: 1105073, dataType: 'Foundation', description: 'BANANAS, RAW', foodNutrients: [{ nutrientNumber: '208', value: 89 }, { nutrientNumber: '203', value: 1.09 }, { nutrientNumber: '205', value: 22.8 }, { nutrientNumber: '204', value: 0.33 }, { nutrientNumber: '306', value: 358 }, { nutrientNumber: '401', value: 8.7 }] };
const brandedOats = { fdcId: 999001, dataType: 'Branded', description: 'Quick oats, dry', brandName: 'Grain Co', servingSize: 40, servingSizeUnit: 'g', foodNutrients: [{ nutrientNumber: '208', value: 379 }, { nutrientNumber: '203', value: 13.2 }, { nutrientNumber: '205', value: 67.7 }, { nutrientNumber: '204', value: 6.5 }] };
const spread = { code: '3017620422003', product_name: 'Hazelnut spread', brands: 'Nutella', serving_quantity: '15', serving_size: '15 g', quantity: '400 g', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sodium_100g: 0.041 } };

const fakeFetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  if (url.includes('/fdc/v1/food/1105073')) return json({ foodPortions: [{ portionDescription: '1 medium', gramWeight: 118 }, { amount: 1, measureUnit: { name: 'cup' }, modifier: 'sliced', gramWeight: 150 }] });
  if (url.includes('/fdc/v1/food/169705')) return json({ foodPortions: [{ amount: 1, measureUnit: { name: 'cup' }, gramWeight: 81 }] });
  if (url.includes('api.nal.usda.gov')) {
    const q = decodeURIComponent(/query=([^&]*)/.exec(url)?.[1] ?? '').toLowerCase();
    return json({ foods: [oats, banana, brandedOats].filter((f) => f.description.toLowerCase().includes(q)) });
  }
  if (url.includes('/api/v2/product/')) return url.includes(spread.code) ? json({ status: 1, product: spread }) : json({ status: 0 });
  if (url.includes('search.pl')) return json({ products: /spread|nutella/i.test(decodeURIComponent(url)) ? [spread] : [] });
  return new Response('{}', { status: 404 });
}) as typeof fetch;

/** Stands in for the local USDA catalog. */
const nutrition = { search: (q: string) => parseUsdaSearch({ foods: [oats, banana].filter((f) => f.description.toLowerCase().includes(q.toLowerCase())) }) };

const mails: { to: string; subject: string; text: string }[] = [];
const mailer = { async send(to: string, subject: string, text: string) { mails.push({ to, subject, text }); } };
const accounts = new Accounts(':memory:');
const reports = new Reports(':memory:');
const real = createHandler({ foods: createFoodService({ fetch: fakeFetch, usdaKey: 'test', nutrition }), accounts, mailer, billing: null, reports, appUrl: 'http://localhost:5173', allowedOrigins: ['*'] });
// Test-only peek at the last emailed message.
const api = async (req: Request) => {
  const u = new URL(req.url);
  if (u.pathname === '/__test/reports') return new Response(JSON.stringify(reports.summary()), { headers: { 'Access-Control-Allow-Origin': '*' } });
  if (u.pathname === '/__test/grant') {
    const email = u.searchParams.get('email') ?? '';
    const row = (accounts as unknown as { db: import('node:sqlite').DatabaseSync }).db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (row) accounts.setSubscription(row.id, { plan: (u.searchParams.get('plan') ?? 'pro') as 'pro', status: 'active', periodEnd: Date.now() + 30 * 86400_000, customerId: null }, Date.now());
    return new Response(JSON.stringify({ ok: !!row }), { headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  return handle(req);
};
const handle = async (req: Request) => (new URL(req.url).pathname === '/__test/last-mail' ? new Response(JSON.stringify(mails.at(-1) ?? null), { headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }) : real(req));
const dist = resolve(process.argv[2] ?? 'dist-web');
const apiPort = Number(process.env.E2E_API_PORT ?? 8790);
const webPort = Number(process.env.E2E_WEB_PORT ?? 5173);
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };

async function nodeToFetch(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, h: (r: Request) => Promise<Response>) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const hasBody = !['GET', 'HEAD'].includes(req.method ?? 'GET') && chunks.length > 0;
  const out = await h(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}

createServer((req, res) => void nodeToFetch(req, res, api)).listen(apiPort);
createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = join(dist, path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(webPort, () => console.log(`ready on ${webPort}`));
