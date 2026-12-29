import { servingAmount } from '../core/servings';
import type { Food, MealSlot } from '../core/types';
import { fmtAmount } from '../core/units';
import type { Amount } from '../core/foodList';
import { useStore } from '../store';
import { SLOT_LABEL } from './format';
import { offerUndo } from './undo';
import { useUnits } from './units';
import { saveFood } from './viewedFoods';

/** "2 medium · 236 g", or only the weight when that is how it was entered. */
export function amountText(a: Amount, basis: Food['basis'], system = useUnits.getState().system): string {
  return `${a.serving ? `${servingAmount(a.serving)} · ` : ''}${fmtAmount(a.grams, system, basis)}`;
}

/** Logs a food in one tap, with a few seconds to take it back. */
export function quickLog(food: Food, amount: Amount, slot: MealSlot, date: string): void {
  saveFood(food);
  const entry = useStore.getState().logFood({ foodId: food.id, ...amount, slot, date });
  if (entry) offerUndo(`Added ${food.name}, ${amountText(amount, food.basis)}, to ${SLOT_LABEL[slot]}.`, () => useStore.getState().removeEntries([entry.id]));
}

/** Removes a logged food, with a few seconds to put it back where it was. */
export function removeWithUndo(entryId: string, name: string): void {
  const { entries, foodSnapshots, removeEntries } = useStore.getState();
  const index = entries.findIndex((e) => e.id === entryId);
  if (index < 0) return;
  const entry = entries[index];
  const snapshot = entry.snapshotId ? foodSnapshots[entry.snapshotId] : undefined;
  removeEntries([entryId]);
  offerUndo(`Removed ${name}.`, () => useStore.getState().restoreEntry(entry, index, snapshot));
}
