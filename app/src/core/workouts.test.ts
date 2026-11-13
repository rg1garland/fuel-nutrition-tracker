import { describe, expect, it } from 'vitest';
import { buildReport } from './report';
import { parseFit, parseTcx, parseWorkoutFile } from './workouts';

const TCX = `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-11-07T15:00:00Z</Id>
<Lap StartTime="2026-11-07T15:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>1600.5</DistanceMeters><Calories>120</Calories></Lap>
<Lap StartTime="2026-11-07T15:10:00Z"><TotalTimeSeconds>1200</TotalTimeSeconds><DistanceMeters>3200</DistanceMeters><Calories>240</Calories></Lap>
</Activity></Activities></TrainingCenterDatabase>`;

function fitFile(opts: { little: boolean }): Uint8Array {
  const le = opts.little;
  const rec: number[] = [];
  const u16 = (n: number) => (le ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => { const b = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; return le ? b.reverse() : b; };
  // Unrelated record message (global 20) first, to prove it is skipped.
  rec.push(0x41, 0, le ? 0 : 1, ...u16(20), 1, 3, 2, 0x84);
  rec.push(0x01, ...u16(7));
  // Session definition: start_time(2,4), sport(5,1), total_elapsed_time(7,4), total_distance(9,4), total_calories(11,2)
  rec.push(0x42, 0, le ? 0 : 1, ...u16(18), 5, 2, 4, 0x86, 5, 1, 0, 7, 4, 0x86, 9, 4, 0x86, 11, 2, 0x84);
  const start = Math.floor((Date.UTC(2026, 10, 7, 15) - Date.UTC(1989, 11, 31)) / 1000);
  rec.push(0x02, ...u32(start), 1, ...u32(1800_000), ...u32(480050), ...u16(360));
  const header = [12, 0x10, 0, 0, ...(le ? [rec.length & 255, rec.length >> 8, 0, 0] : [0, 0, 0, 0]), 0x2e, 0x46, 0x49, 0x54];
  if (!le) { header[4] = 0; header[5] = 0; header[6] = rec.length >> 8; header[7] = rec.length & 255; }
  // The header always stores data size little endian; fix it up.
  header[4] = rec.length & 255; header[5] = rec.length >> 8; header[6] = 0; header[7] = 0;
  return new Uint8Array([...header, ...rec, 0, 0]);
}

describe('workout import', () => {
  it('reads TCX laps as one workout with summed numbers', () => {
    const [w] = parseTcx(TCX);
    expect(w).toMatchObject({ sport: 'Running', durationSec: 1800, distanceM: 4801, calories: 360 });
  });
  it('reads FIT session messages, both byte orders, skipping other messages', () => {
    for (const little of [true, false]) {
      const [w] = parseFit(fitFile({ little }));
      expect(w).toMatchObject({ sport: 'Running', durationSec: 1800, distanceM: 4801, calories: 360 });
      expect(w.startedAt).toBe(Date.UTC(2026, 10, 7, 15));
    }
  });
  it('gives the same id for the same workout in either format, so re-importing adds nothing', () => {
    expect(parseTcx(TCX)[0].id).toBe(parseFit(fitFile({ little: true }))[0].id);
  });
  it('rejects empty, wrong and truncated files without throwing', () => {
    expect(parseWorkoutFile(new Uint8Array())).toMatchObject({ ok: false });
    expect(parseWorkoutFile(new TextEncoder().encode('hello'))).toMatchObject({ ok: false });
    const f = fitFile({ little: true });
    expect(() => parseFit(f.slice(0, 30))).not.toThrow();
    expect(parseWorkoutFile(new TextEncoder().encode(TCX))).toMatchObject({ ok: true });
  });
  it('drops sessions with no duration', () => {
    expect(parseTcx(TCX.replace(/<TotalTimeSeconds>\d+/g, '<TotalTimeSeconds>0'))).toEqual([]);
  });
});

describe('daily report', () => {
  const base = { date: '2026-11-07', targets: { calories: 2000, protein: 100, carbs: 250, fat: 67 }, dailyValues: { sodium: 2300, iron: 18, fiber: 28 }, nutrients: ['sodium', 'iron', 'fiber'] as const, workouts: [], entryCount: 3 };
  it('is a gentle prompt when nothing is logged', () => {
    const r = buildReport({ ...base, nutrients: [...base.nutrients], totals: {}, entryCount: 0 });
    expect(r.empty).toBe(true);
  });
  it('flags a limit nutrient that is over and a nutrient that is low', () => {
    const r = buildReport({ ...base, nutrients: [...base.nutrients], totals: { calories: 2050, protein: 95, sodium: 3000, iron: 4, fiber: 28 } });
    const text = r.lines.map((l) => l.text).join(' ');
    expect(r.headline).toBe('Right around your calorie goal');
    expect(text).toMatch(/Over the daily limit: Sodium/);
    expect(text).toMatch(/Below half.*Iron/);
    expect(text).toMatch(/not medical advice/);
  });
  it('says training does not change the calorie goal', () => {
    const w = parseTcx(TCX);
    const r = buildReport({ ...base, nutrients: [...base.nutrients], totals: { calories: 900, protein: 20 }, workouts: w });
    expect(r.headline).toBe('Light day so far');
    expect(r.lines.some((l) => /does not change automatically/.test(l.text))).toBe(true);
  });
  it('mentions nutrients with no data instead of calling them low', () => {
    const r = buildReport({ ...base, nutrients: [...base.nutrients], totals: { calories: 2000, protein: 100 } });
    expect(r.lines.some((l) => /Not counted yet/.test(l.text))).toBe(true);
    expect(r.lines.some((l) => /Below half/.test(l.text))).toBe(false);
  });
});
