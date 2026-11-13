import { expect, it } from 'vitest';
import { buildWidgetSnapshot } from './widget';

it('builds a small snapshot with rounded numbers and the goals', () => {
  expect(buildWidgetSnapshot('2026-11-09', { calories: 1250.6, protein: 70.04, carbs: 150.55 }, { calories: 2000, protein: 100, carbs: 250, fat: 67 })).toEqual({
    date: '2026-11-09', calories: 1251, calorieGoal: 2000, protein: 70, proteinGoal: 100, carbs: 150.6, carbsGoal: 250, fat: 0, fatGoal: 67,
  });
});
