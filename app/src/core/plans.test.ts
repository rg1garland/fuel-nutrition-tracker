import { describe, expect, it } from 'vitest';
import { MICRO_KEYS } from './nutrients';
import { FREE_NUTRIENTS, MAX_PRIORITY, can, visibleMicroKeys } from './plans';

describe('plans', () => {
  it('Free shows ten nutrients in all: four macros and six more', () => {
    expect(FREE_NUTRIENTS.length).toBe(10);
    expect(visibleMicroKeys('free').length).toBe(6);
  });
  it('gates features by plan', () => {
    expect(can('free', 'trainingImport')).toBe(false);
    expect(can('pro', 'trainingImport')).toBe(true);
    expect(can('pro', 'trainingTargets')).toBe(false);
    expect(can('athlete', 'trainingTargets')).toBe(true);
  });
});

describe('priority nutrients', () => {
  it('shows a picked nutrient first on Free, even one outside the Free set', () => {
    const keys = visibleMicroKeys('free', ['zinc', 'iron']);
    expect(keys.slice(0, 2)).toEqual(['zinc', 'iron']);
    expect(keys.length).toBe(visibleMicroKeys('free').length + 1);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('reorders but does not add or drop anything on Pro', () => {
    const keys = visibleMicroKeys('pro', ['magnesium']);
    expect(keys[0]).toBe('magnesium');
    expect([...keys].sort()).toEqual([...MICRO_KEYS].sort());
  });
  it('ignores macros, unknown keys and repeats', () => {
    expect(visibleMicroKeys('free', ['calories', 'nope' as never])).toEqual(visibleMicroKeys('free'));
    expect(visibleMicroKeys('free', ['zinc', 'zinc']).filter((k) => k === 'zinc').length).toBe(1);
    expect(MAX_PRIORITY).toBe(5);
  });
});
