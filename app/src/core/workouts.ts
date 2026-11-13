import { dateKey } from './calc';

/** Only a summary is kept. Routes, heart-rate traces and the file itself are discarded. */
export interface Workout {
  /** Stable from the start time, sport and duration, so importing the same file twice adds nothing. */
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  startedAt: number;
  sport: string;
  durationSec: number;
  distanceM?: number;
  calories?: number;
}

export const MAX_IMPORT_BYTES = 10_000_000;

const SPORT_NAMES: Record<string, string> = {
  running: 'Running', biking: 'Cycling', cycling: 'Cycling', walking: 'Walking', hiking: 'Hiking', swimming: 'Swimming',
  other: 'Workout', training: 'Strength', rowing: 'Rowing', elliptical: 'Elliptical',
};
const FIT_SPORTS: Record<number, string> = { 0: 'Workout', 1: 'Running', 2: 'Cycling', 4: 'Fitness equipment', 5: 'Swimming', 10: 'Strength', 11: 'Walking', 17: 'Hiking', 15: 'Rowing' };

function make(startedAt: number, sport: string, durationSec: number, distanceM?: number, calories?: number): Workout | null {
  if (!Number.isFinite(startedAt) || !(durationSec > 0) || durationSec > 7 * 86400) return null;
  const w: Workout = { id: `w:${Math.floor(startedAt / 1000)}:${sport}:${Math.round(durationSec)}`, date: dateKey(new Date(startedAt)), startedAt, sport, durationSec: Math.round(durationSec) };
  if (distanceM !== undefined && distanceM >= 0 && Number.isFinite(distanceM)) w.distanceM = Math.round(distanceM);
  if (calories !== undefined && calories > 0 && Number.isFinite(calories)) w.calories = Math.round(calories);
  return w;
}

const tag = (xml: string, name: string) => new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`).exec(xml)?.[1];

/** Garmin TCX: one workout per Lap group inside each Activity. */
export function parseTcx(xml: string): Workout[] {
  const out: Workout[] = [];
  for (const act of xml.matchAll(/<Activity\b([^>]*)>([\s\S]*?)<\/Activity>/g)) {
    const sportName = /Sport="([^"]*)"/.exec(act[1])?.[1] ?? 'Other';
    const sport = SPORT_NAMES[sportName.toLowerCase()] ?? sportName;
    const startedAt = Date.parse(tag(act[2], 'Id') ?? /<Lap StartTime="([^"]*)"/.exec(act[2])?.[1] ?? '');
    let dur = 0, dist = 0, cal = 0, hasDist = false, hasCal = false;
    for (const lap of act[2].matchAll(/<Lap\b[^>]*>([\s\S]*?)<\/Lap>/g)) {
      dur += Number(tag(lap[1], 'TotalTimeSeconds') ?? 0) || 0;
      const d = tag(lap[1], 'DistanceMeters');
      if (d !== undefined && Number.isFinite(Number(d))) { dist += Number(d); hasDist = true; }
      const c = tag(lap[1], 'Calories');
      if (c !== undefined && Number.isFinite(Number(c))) { cal += Number(c); hasCal = true; }
    }
    const w = make(startedAt, sport, dur, hasDist ? dist : undefined, hasCal ? cal : undefined);
    if (w) out.push(w);
  }
  return out;
}

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);

/** Garmin FIT: reads only "session" messages (global number 18). Anything else is skipped. */
export function parseFit(bytes: Uint8Array): Workout[] {
  if (bytes.length < 14) return [];
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0];
  if (headerSize < 12 || String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== '.FIT') return [];
  const end = Math.min(bytes.length, headerSize + v.getUint32(4, true));
  type Def = { global: number; little: boolean; fields: { num: number; size: number }[]; devSize: number };
  const defs = new Map<number, Def>();
  const out: Workout[] = [];
  let pos = headerSize;
  while (pos < end) {
    const hdr = bytes[pos++];
    const compressed = (hdr & 0x80) !== 0;
    const local = compressed ? (hdr >> 5) & 3 : hdr & 15;
    if (!compressed && (hdr & 0x40)) {
      if (pos + 5 > end) break;
      const little = bytes[pos + 1] === 0;
      const global = v.getUint16(pos + 2, little);
      const n = bytes[pos + 4];
      pos += 5;
      if (pos + n * 3 > end) break;
      const fields = [];
      for (let i = 0; i < n; i++) fields.push({ num: bytes[pos + i * 3], size: bytes[pos + i * 3 + 1] });
      pos += n * 3;
      let devSize = 0;
      if (hdr & 0x20) {
        const dn = bytes[pos++];
        for (let i = 0; i < dn; i++) devSize += bytes[pos + i * 3 + 1];
        pos += dn * 3;
      }
      defs.set(local, { global, little, fields, devSize });
      continue;
    }
    const def = defs.get(local);
    if (!def) break;
    let size = def.devSize;
    for (const f of def.fields) size += f.size;
    if (pos + size > end) break;
    if (def.global === 18) {
      const m: Record<number, number> = {};
      let p = pos;
      for (const f of def.fields) {
        if (f.size === 4) m[f.num] = v.getUint32(p, def.little);
        else if (f.size === 2) m[f.num] = v.getUint16(p, def.little);
        else if (f.size === 1) m[f.num] = bytes[p];
        p += f.size;
      }
      const invalid = (x: number | undefined, max: number) => x === undefined || x === max;
      const start = invalid(m[2], 0xffffffff) ? NaN : FIT_EPOCH_MS + m[2] * 1000;
      const dur = invalid(m[7], 0xffffffff) ? 0 : m[7] / 1000;
      const dist = invalid(m[9], 0xffffffff) ? undefined : m[9] / 100;
      const cal = invalid(m[11], 0xffff) ? undefined : m[11];
      const sport = invalid(m[5], 0xff) ? 'Workout' : (FIT_SPORTS[m[5]] ?? 'Workout');
      const w = make(start, sport, dur, dist, cal);
      if (w) out.push(w);
    }
    pos += size;
  }
  return out;
}

export type ImportResult = { ok: true; workouts: Workout[] } | { ok: false; error: string };

/** Picks the parser from the file's contents, not its name. */
export function parseWorkoutFile(bytes: Uint8Array): ImportResult {
  if (bytes.length === 0) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > MAX_IMPORT_BYTES) return { ok: false, error: 'That file is too large (limit 10 MB).' };
  let workouts: Workout[];
  if (bytes.length > 12 && String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === '.FIT') workouts = parseFit(bytes);
  else {
    const text = new TextDecoder().decode(bytes);
    if (!/<TrainingCenterDatabase/.test(text)) return { ok: false, error: 'Use a .fit or .tcx file exported from your watch or Garmin Connect.' };
    workouts = parseTcx(text);
  }
  return workouts.length ? { ok: true, workouts } : { ok: false, error: 'No workouts with a duration were found in that file.' };
}
