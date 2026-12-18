import { useEffect } from 'react';
import { useBoardStore } from '../stores/boardStore';

export function useBoardKeyboard() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select, dialog, [contenteditable]')) return;
      const store = useBoardStore.getState();
      const actions: Record<string, () => void> = {
        ArrowLeft: store.previous,
        ArrowRight: store.next,
        ArrowUp: () => store.switchVariation(-1),
        ArrowDown: () => store.switchVariation(1),
        Home: store.goToStart,
        End: store.goToEnd,
        f: store.flip,
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
