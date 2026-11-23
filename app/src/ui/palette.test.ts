import { describe, expect, it } from 'vitest';
import { darkColors, lightColors, resolveScheme } from './palette';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('resolveScheme', () => {
  it('follows the system only when asked to', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', null)).toBe('light');
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });
});

describe('palettes', () => {
  for (const [name, p] of [['light', lightColors], ['dark', darkColors]] as const) {
    it(`${name}: text and links are readable on the background and cards`, () => {
      for (const bg of [p.bg, p.card]) {
        for (const fg of [p.text, p.muted, p.primaryDark, p.danger]) expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(ratio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name}: the top and bottom bars are readable`, () => {
      for (const fg of [p.onChrome, p.chromeMuted, p.chromeActive]) expect(ratio(fg, p.chrome)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
