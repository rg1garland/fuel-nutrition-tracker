import { create } from 'zustand';

interface Offer { id: number; message: string; undo: () => void }

/** The last thing that can still be taken back. Shown by ui/UndoBar for a few seconds. */
export const useUndo = create<{ offer: Offer | null }>(() => ({ offer: null }));

let next = 0;
export const offerUndo = (message: string, undo: () => void) => useUndo.setState({ offer: { id: ++next, message, undo } });
export const dismissUndo = () => useUndo.setState({ offer: null });

export function takeUndo(): void {
  const { offer } = useUndo.getState();
  dismissUndo();
  offer?.undo();
}
