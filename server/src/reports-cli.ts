import { Reports } from './reports.js';

/** `npm run reports` prints the foods people have reported most, so the data can be fixed at the source. */
const reports = new Reports(process.env.REPORTS_DB_PATH ?? 'fuel-reports.db');
const rows = reports.summary(Number(process.argv[2] ?? 30));
if (rows.length === 0) console.log('No reports yet.');
for (const r of rows) {
  console.log(`${r.foodId}  ${r.count} report${r.count === 1 ? '' : 's'}  (${Object.entries(r.reasons).map(([k, v]) => `${k} ${v}`).join(', ')})  last ${new Date(r.lastAt).toISOString().slice(0, 10)}`);
  for (const n of reports.list(r.foodId).filter((x) => x.note).slice(0, 3)) console.log(`    "${n.note}"`);
}
