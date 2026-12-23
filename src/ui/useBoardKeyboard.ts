import { useEffect } from 'react';
import { useBoardStore } from '../stores/boardStore';
import { useGameStore } from '../stores/gameStore';
import { usePreviewStore } from '../stores/previewStore';

export function useBoardKeyboard() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input:not([type=checkbox]), textarea, select, dialog, [contenteditable]')) return;
      if (event.altKey) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        const { undoEdit, redoEdit } = useGameStore.getState();
        const edit =
          key === 'y' || (key === 'z' && event.shiftKey) ? redoEdit : key === 'z' ? undoEdit : null;
        if (!edit) return;
        event.preventDefault();
        edit();
        return;
      }
      const store = useBoardStore.getState();
      const { preview, step, close } = usePreviewStore.getState();
      const previewActions: Record<string, () => void> = {
        ArrowLeft: () => step(-1),
        ArrowRight: () => step(1),
        Escape: close,
        f: store.flip,
      };
      const boardActions: Record<string, () => void> = {
        ArrowLeft: store.previous,
        ArrowRight: store.next,
        ArrowUp: () => store.switchVariation(-1),
        ArrowDown: () => store.switchVariation(1),
        Home: store.goToStart,
        End: store.goToEnd,
        Escape: () => store.draw(store.currentId, []),
        f: store.flip,
      };
      const action = (preview ? previewActions : boardActions)[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
