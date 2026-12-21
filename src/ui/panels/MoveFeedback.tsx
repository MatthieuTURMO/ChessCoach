import { useMemo } from 'react';
import type { MoveVerdict } from '../../analysis/classify';
import { playLine } from '../../analysis/evaluation';
import { EXPLANATION } from '../../config/explanation';
import { positionKey } from '../../domain/chess/position';
import type { PlayedMove } from '../../domain/chess/position';
import { localizeSan } from '../../domain/chess/san';
import { getNode, hasLine } from '../../domain/tree/tree';
import type { GameTree, NodeId } from '../../domain/tree/types';
import { locale, t } from '../../i18n';
import { useAnalysisStore } from '../../stores/analysisStore';
import { useBoardStore } from '../../stores/boardStore';
import { usePreviewStore } from '../../stores/previewStore';
import type { Preview } from '../../stores/previewStore';
import type { Demo } from '../../explain/types';
import { useExplanation } from '../useExplanation';
import { VERDICT_STYLES } from '../verdictStyles';

interface Props {
  tree: GameTree;
  nodeId: NodeId;
  verdict: MoveVerdict | undefined;
}

/** Classification d'un coup, explication et suites du moteur. */
export function MoveFeedback({ tree, nodeId, verdict }: Props) {
  const node = getNode(tree, nodeId);
  const parent = node.parentId === null ? null : getNode(tree, node.parentId);
  const explanation = useExplanation(tree, nodeId, verdict);
  const before = useAnalysisStore((s) => (parent ? s.evals[positionKey(parent.fen)] : undefined));
  const after = useAnalysisStore((s) => s.evals[positionKey(node.fen)]);
  const played = useMemo(
    () => playLine(node.fen, after?.lines[0]?.pv ?? [], EXPLANATION.previewPlies),
    [node.fen, after],
  );
  const best = useMemo(
    () => (parent ? playLine(parent.fen, before?.lines[0]?.pv ?? [], EXPLANATION.previewPlies) : []),
    [parent, before],
  );
  const san = localizeSan(node.san, locale);
  const style = verdict && VERDICT_STYLES[verdict.kind];
  const loss = Math.round(verdict?.winLoss ?? 0);
  const isBest = best[0]?.uci === node.uci;

  return (
    <div
      aria-live="polite"
      data-testid="feedback"
      className="mt-2 min-h-12 space-y-2 rounded-lg border border-line bg-panel px-4 py-2.5 text-sm"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong className="text-base">
          {san}
          {style && <span className={`ml-0.5 ${style.text}`}>{style.glyph}</span>}
        </strong>
        {verdict && style ? (
          <>
            <span className={`font-semibold ${style.text}`}>{t(verdict.kind)}</span>
            {loss > 0 && <span className="text-muted">{t('winLoss', { loss })}</span>}
            {explanation && (
              <span data-testid="theme" className="ml-auto rounded bg-raised px-2 py-0.5 text-xs text-muted">
                {t(`theme_${explanation.theme}`)}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted">{t('analyzing')}</span>
        )}
      </div>
      {explanation && explanation.reasons.length > 0 && (
        <ul data-testid="reasons" className="space-y-1">
          {explanation.reasons.map(({ about, text, demo }) => (
            <li key={text} className="flex gap-2">
              <span aria-hidden className={about === 'mistake' ? 'text-danger' : 'text-accent'}>
                {about === 'mistake' ? '✗' : '✓'}
              </span>
              <span className="min-w-0 flex-1">
                {about === 'improvement' && <strong>{t('better')} </strong>}
                {text}
              </span>
              {demo && parent && (
                <ShowReason nodeId={nodeId} fen={parent.fen} text={text} demo={demo} />
              )}
            </li>
          ))}
        </ul>
      )}
      {verdict && (
        <div className="space-y-1">
          {!isBest && best.length > 0 && parent && (
            <Line tree={tree} nodeId={nodeId} parentId={parent.id} line="best" label={t('bestWas')} moves={best} />
          )}
          {played.length > 0 && (
            <Line tree={tree} nodeId={nodeId} parentId={nodeId} line="played" label={t('afterMove', { san })} moves={played} />
          )}
        </div>
      )}
    </div>
  );
}

interface LineProps {
  tree: GameTree;
  nodeId: NodeId;
  /** Position de départ de la suite dans l'arbre. */
  parentId: NodeId;
  line: Preview['line'];
  label: string;
  moves: readonly PlayedMove[];
}

/** Suite cliquable : chaque coup s'affiche sur l'échiquier sans modifier la partie. */
function Line({ tree, nodeId, parentId, line, label, moves }: LineProps) {
  const { preview, show } = usePreviewStore();
  const insertLine = useBoardStore((s) => s.insertLine);
  const ucis = moves.map((move) => move.uci);
  const added = hasLine(tree, parentId, ucis);
  const active = preview?.nodeId === nodeId && preview.line === line ? preview.index : -1;

  return (
    <div data-testid={`line-${line}`} className="flex items-start gap-2">
      <p className="min-w-0 flex-1 leading-6">
        <span className="text-muted">{label}</span>{' '}
        {moves.map((move, index) => (
          <button
            key={index}
            type="button"
            title={t('showLine')}
            aria-pressed={index === active}
            onClick={() => show({ nodeId, line, moves, index })}
            className={`rounded px-1 ${index === active ? 'bg-accent text-on-accent' : 'hover:bg-raised'} ${
              index === 0 && line === 'best' ? 'font-bold' : ''
            }`}
          >
            {localizeSan(move.san, locale)}
          </button>
        ))}
      </p>
      <button
        type="button"
        disabled={added}
        onClick={() => insertLine(parentId, ucis)}
        className="shrink-0 rounded-md border border-variation/60 px-2 py-0.5 text-xs text-variation hover:bg-variation/10 disabled:opacity-50"
      >
        {t(added ? 'variationAdded' : 'addVariation')}
      </button>
    </div>
  );
}

interface ShowReasonProps {
  nodeId: NodeId;
  /** Position qui précède le coup commenté, d'où part la variante. */
  fen: string;
  text: string;
  demo: Demo;
}

/** Bouton qui montre sur l'échiquier la variante du moteur à l'origine d'une raison. */
function ShowReason({ nodeId, fen, text, demo }: ShowReasonProps) {
  const { preview, show } = usePreviewStore();
  const moves = useMemo(() => playLine(fen, demo.moves), [fen, demo.moves]);
  if (demo.focus >= moves.length) return null;
  const active = preview?.nodeId === nodeId && preview.line === 'reason' && preview.reason?.text === text;
  return (
    <button
      type="button"
      title={t('showReasonTitle')}
      aria-pressed={active}
      onClick={() =>
        show({ nodeId, line: 'reason', moves, index: demo.focus, reason: { text, focus: demo.focus, marks: demo.marks } })
      }
      className={`shrink-0 self-start rounded-md border border-variation/60 px-2 py-0.5 text-xs ${
        active ? 'bg-variation text-on-accent' : 'text-variation hover:bg-variation/10'
      }`}
    >
      {t('showReason')}
    </button>
  );
}
