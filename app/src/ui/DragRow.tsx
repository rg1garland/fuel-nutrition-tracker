import { createElement, type DragEvent, type ReactNode } from 'react';
import { Platform } from 'react-native';

let draggingId: string | null = null;

export function DragHandle({ id, label }: { id: string; label: string }) {
  if (Platform.OS !== 'web') return null;
  return createElement(
    'button',
    {
      type: 'button',
      role: 'button',
      'aria-label': label,
      draggable: true,
      onMouseDown: () => { draggingId = id; },
      onMouseUp: () => { draggingId = null; },
      onDragStart: (event: DragEvent<HTMLButtonElement>) => {
        event.dataTransfer.setData('text/plain', id);
        event.dataTransfer.effectAllowed = 'move';
      },
      onDragEnd: () => { draggingId = null; },
      style: { minWidth: 32, minHeight: 40, border: 0, background: 'transparent', cursor: 'grab', fontSize: 18 },
    },
    '⋮⋮',
  );
}

export function DropTarget({ children, onDrop }: { children: ReactNode; onDrop: (id: string) => void }) {
  if (Platform.OS !== 'web') return children;
  return createElement(
    'div',
    {
      onDragOver: (event: DragEvent<HTMLDivElement>) => event.preventDefault(),
      onDrop: (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        const id = event.dataTransfer.getData('text/plain') || draggingId;
        draggingId = null;
        if (id) onDrop(id);
      },
      onMouseUp: () => {
        const id = draggingId;
        draggingId = null;
        if (id) onDrop(id);
      },
    },
    children,
  );
}
