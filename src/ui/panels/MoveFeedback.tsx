import type { MoveVerdict } from '../../analysis/classify';
import { playUci } from '../../domain/chess/position';
import { localizeSan } from '../../domain/chess/san';
import { getNode } from '../../domain/tree/tree';
import type { GameTree, NodeId } from '../../domain/tree/types';
import { locale, t } from '../../i18n';
import { VERDICT_STYLES } from '../verdictStyles';

interface Props {
  tree: GameTree;
  nodeId: NodeId;
  verdict: MoveVerdict | undefined;
}

/** Classification d'un coup ; les explications viendront s'y ajouter. */
export function MoveFeedback({ tree, nodeId, verdict }: Props) {
  const node = getNode(tree, nodeId);
  const san = localizeSan(node.san, locale);
  const parentFen = node.parentId === null ? null : getNode(tree, node.parentId).fen;
  const best =
    verdict && parentFen && verdict.bestUci !== node.uci
      ? playUci(parentFen, verdict.bestUci)
      : null;
  const style = verdict && VERDICT_STYLES[verdict.kind];
  const loss = Math.round(verdict?.winLoss ?? 0);

  return (
    <div
      aria-live="polite"
      data-testid="feedback"
      className="mt-2 flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-panel px-4 py-2.5 text-sm"
    >
      <strong className="text-base">
        {san}
        {style && <span className={`ml-0.5 ${style.text}`}>{style.glyph}</span>}
      </strong>
      {verdict && style ? (
        <>
          <span className={`font-semibold ${style.text}`}>{t(verdict.kind)}</span>
          {loss > 0 && <span className="text-muted">{t('winLoss', { loss })}</span>}
          {best && (
            <span className="ml-auto">
              {t('bestWas')} <strong>{localizeSan(best.san, locale)}</strong>
            </span>
          )}
        </>
      ) : (
        <span className="text-muted">{t('analyzing')}</span>
      )}
    </div>
  );
}
