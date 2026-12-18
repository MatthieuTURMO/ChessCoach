import { useEffect, useMemo, useState } from 'react';
import type { MoveVerdict } from '../analysis/classify';
import { positionKey } from '../domain/chess/position';
import { getNode, pathTo } from '../domain/tree/tree';
import type { GameTree, NodeId } from '../domain/tree/types';
import { heuristicProvider } from '../explain/heuristicProvider';
import type { Explanation, ExplanationProvider } from '../explain/types';
import { moveTimes } from '../report/time';
import { useAnalysisStore } from '../stores/analysisStore';

/** Explication du coup, ou null tant qu'elle n'est pas prête. */
export function useExplanation(
  tree: GameTree,
  nodeId: NodeId,
  verdict: MoveVerdict | undefined,
  provider: ExplanationProvider = heuristicProvider,
): Explanation | null {
  const [result, setResult] = useState<{ key: string; explanation: Explanation } | null>(null);
  const node = getNode(tree, nodeId);
  const parent = node.parentId === null ? null : getNode(tree, node.parentId);
  const before = useAnalysisStore((s) => (parent ? s.evals[positionKey(parent.fen)] : undefined));
  const after = useAnalysisStore((s) => s.evals[positionKey(node.fen)]);
  const grandParent = parent?.parentId ? getNode(tree, parent.parentId) : null;
  const time = useMemo(() => {
    if (node.origin !== 'game') return null;
    return moveTimes(pathTo(tree, nodeId), tree.headers['TimeControl']).at(-1) ?? null;
  }, [tree, nodeId, node.origin]);
  const key = `${parent?.fen}|${node.uci}|${before?.depth}|${after?.depth}`;

  useEffect(() => {
    if (!verdict || !parent || !before || !after) return;
    const controller = new AbortController();
    provider
      .explain(
        {
          fenBefore: parent.fen,
          fenAfter: node.fen,
          uci: node.uci,
          before,
          after,
          verdict,
          previous: grandParent && { fen: grandParent.fen, uci: parent.uci },
          time,
        },
        controller.signal,
      )
      .then((explanation) => {
        if (!controller.signal.aborted) setResult({ key, explanation });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error('Explication indisponible', error);
      });
    return () => controller.abort();
    // `key` résume la position, le coup et les évaluations.
  }, [key, verdict === undefined, provider]);

  return result?.key === key ? result.explanation : null;
}
