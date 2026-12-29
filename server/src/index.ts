import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { Accounts } from './accounts.js';
import { createHandler } from './app.js';
import { createBilling } from './billing.js';
import { createFoodService } from './foods.js';
import { Reports } from './reports.js';
import { NutritionCatalog } from './nutritionDb.js';
import { consoleMailer, createResendMailer } from './mailer.js';

const env = process.env;
const appUrl = (env.APP_URL ?? 'http://localhost:8081').replace(/\/$/, '');
const billing =
  env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.STRIPE_PRICE_PRO && env.STRIPE_PRICE_ATHLETE
    ? createBilling({ secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, prices: { pro: env.STRIPE_PRICE_PRO, athlete: env.STRIPE_PRICE_ATHLETE }, appUrl })
    : null;
const nutritionPath = env.NUTRITION_DB_PATH ?? 'data/nutrition.db';
const nutrition = existsSync(nutritionPath) ? new NutritionCatalog(nutritionPath) : undefined;

const handler = createHandler({
  foods: createFoodService({ fetch, usdaKey: env.USDA_API_KEY, nutrition }),
  accounts: new Accounts(env.DB_PATH ?? 'fuel.db'),
  mailer: env.RESEND_API_KEY && env.MAIL_FROM ? createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM }) : consoleMailer,
  billing,
  reports: new Reports(env.REPORTS_DB_PATH ?? 'fuel-reports.db'),
  appUrl,
  allowedOrigins: (env.ALLOWED_ORIGINS ?? appUrl).split(',').map((s) => s.trim()),
});

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const out = await handler(new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(Number(env.PORT ?? 8790), () => console.log(`Fuel server on ${env.PORT ?? 8790}${billing ? '' : ' (billing off)'}`));
