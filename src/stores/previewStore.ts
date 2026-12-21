import { create } from 'zustand';
import type { PlayedMove } from '../domain/chess/position';
import type { NodeId, Shape } from '../domain/tree/types';

/** Suite du moteur montrée sur l'échiquier sans toucher à la partie. */
export interface Preview {
  /** Coup commenté auquel la suite se rapporte. */
  nodeId: NodeId;
  /** `reason` : variante qui montre une raison du commentaire. */
  line: 'played' | 'best' | 'reason';
  moves: readonly PlayedMove[];
  /** Coup affiché dans `moves`. */
  index: number;
  /** Pour une raison : son texte, et le coup où son motif se voit avec ses marques. */
  reason?: { text: string; focus: number; marks: readonly Shape[] };
}

interface PreviewState {
  preview: Preview | null;
  show(preview: Preview): void;
  step(delta: 1 | -1): void;
  close(): void;
}

export const usePreviewStore = create<PreviewState>()((set) => ({
  preview: null,
  show: (preview) => set({ preview }),
  step: (delta) =>
    set(({ preview }) => {
      if (!preview) return {};
      const index = preview.index + delta;
      // Reculer avant le premier coup ramène à la partie.
      if (index < 0) return { preview: null };
      return index < preview.moves.length ? { preview: { ...preview, index } } : {};
    }),
  close: () => set({ preview: null }),
}));
