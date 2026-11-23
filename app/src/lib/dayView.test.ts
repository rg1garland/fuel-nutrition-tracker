import { describe, expect, it } from 'vitest';
import { isDayLocked } from './dayView';

describe('isDayLocked', () => {
  it('locks only days that are over', () => {
    expect(isDayLocked('2026-11-20', null, '2026-11-21')).toBe(true);
    expect(isDayLocked('2026-11-21', null, '2026-11-21')).toBe(false);
    expect(isDayLocked('2026-11-22', null, '2026-11-21')).toBe(false);
  });
  it('lets one unlocked day through, and only that day', () => {
    expect(isDayLocked('2026-11-20', '2026-11-20', '2026-11-21')).toBe(false);
    expect(isDayLocked('2026-11-19', '2026-11-20', '2026-11-21')).toBe(true);
  });
});
