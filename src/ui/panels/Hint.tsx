import { useEffect, useState } from 'react';
import type { PositionEval } from '../../analysis/evaluation';
import { EXPLANATION } from '../../config/explanation';
import { playUci } from '../../domain/chess/position';
import { localizeSan } from '../../domain/chess/san';
import { getNode } from '../../domain/tree/tree';
import type { GameTree, NodeId } from '../../domain/tree/types';
import { hintFact } from '../../explain/heuristicProvider';
import { locale, t } from '../../i18n';
import { describeHint } from '../../i18n/explain.fr';
import { Button } from '../components/Button';

export interface HintState {
  /** 0 : rien ; 1 : idée générale ; 2 : coup suggéré. */
  level: 0 | 1 | 2;
  /** null tant que l'analyse n'est pas assez profonde. */
  content: { idea: string; uci: string; san: string } | null;
  more(): void;
}

/** L'indice est figé dès qu'il est trouvé : il ne change plus pendant le calcul. */
export function useHint(
  tree: GameTree,
  currentId: NodeId,
  evaluation: PositionEval | null,
): HintState {
  const [state, setState] = useState<Pick<HintState, 'level' | 'content'>>({ level: 0, content: null });
  const { level, content } = state;
  useEffect(() => setState({ level: 0, content: null }), [currentId]);

  useEffect(() => {
    if (level === 0 || content || !evaluation || evaluation.depth < EXPLANATION.hintDepth) return;
    const node = getNode(tree, currentId);
    const best = evaluation.lines[0];
    const move = best?.pv[0] && playUci(node.fen, best.pv[0]);
    if (!best || !move) return;
    const parent = node.parentId === null ? null : getNode(tree, node.parentId);
    const fact = hintFact(node.fen, best.pv, best.score, parent && { fen: parent.fen, uci: node.uci });
    setState({ level, content: { idea: describeHint(fact), uci: move.uci, san: move.san } });
  }, [level, content, evaluation, tree, currentId]);

  return {
    level,
    content,
    more: () => setState((s) => ({ ...s, level: s.level === 0 ? 1 : 2 })),
  };
}

export function Hint({ level, content, more }: HintState) {
  return (
    <div data-testid="hint" className="space-y-2">
      {level > 0 && (
        <p role="status" className="rounded-lg bg-raised px-3 py-2 text-sm">
          {content ? content.idea : t('analyzing')}
          {content && level === 2 && (
            <strong className="mt-1 block">
              {t('hintMove', { san: localizeSan(content.san, locale) })}
            </strong>
          )}
        </p>
      )}
      {level < 2 && (
        <Button className="w-full" disabled={level === 1 && !content} onClick={more}>
          {t(level === 0 ? 'hint' : 'hintShowMove')}
        </Button>
      )}
    </div>
  );
}
