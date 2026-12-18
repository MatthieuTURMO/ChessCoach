import { useEffect } from 'react';
import { getNode } from '../domain/tree/tree';
import type { GameTree, NodeId } from '../domain/tree/types';
import { useAnalysisStore } from '../stores/analysisStore';

/** Fait suivre au moteur la position affichée et le coup à commenter. */
export function useAnalysis(
  enabled: boolean,
  tree: GameTree,
  currentId: NodeId,
  feedbackId: NodeId | null,
  keepFeedback: boolean,
) {
  const follow = useAnalysisStore((s) => s.follow);
  const stop = useAnalysisStore((s) => s.stop);
  const { fen } = getNode(tree, currentId);
  const feedback = feedbackId === null ? null : getNode(tree, feedbackId);
  const after = feedback?.fen;
  const before = feedback?.parentId ? getNode(tree, feedback.parentId).fen : undefined;

  useEffect(() => {
    if (!enabled) return;
    follow({ fen, feedback: before && after ? [before, after] : [], keepFeedback });
  }, [enabled, fen, before, after, keepFeedback, follow]);

  // Quitter l'écran ou commencer une partie normale arrête tout calcul.
  useEffect(() => {
    if (!enabled) return;
    return stop;
  }, [enabled, stop]);
}
