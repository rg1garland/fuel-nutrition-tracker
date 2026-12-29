import { describe, expect, it } from 'vitest';
import { isDayLocked, useDayView } from './dayView';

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

describe('coming back to the app', () => {
  const view = () => useDayView.getState();
  it('moves to the new day and meal after midnight', () => {
    view().refresh(new Date(2026, 11, 1, 22));
    view().setSelected('snack');
    view().refresh(new Date(2026, 11, 2, 8));
    expect(view()).toMatchObject({ date: '2026-12-02', selected: 'breakfast', unlockedDate: null });
  });
  it('keeps the day being looked at within the same day, and updates only a meal picked long ago', () => {
    view().refresh(new Date(2026, 11, 3, 8));
    view().setDate('2026-11-30');
    view().unlock('2026-11-30');
    useDayView.setState({ selected: 'breakfast', pickedAt: new Date(2026, 11, 3, 8).getTime() });
    view().refresh(new Date(2026, 11, 3, 8, 30));
    expect(view()).toMatchObject({ date: '2026-11-30', unlockedDate: '2026-11-30', selected: 'breakfast' });
    view().refresh(new Date(2026, 11, 3, 13));
    expect(view()).toMatchObject({ date: '2026-11-30', selected: 'lunch' });
  });
});
