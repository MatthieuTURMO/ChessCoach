import { useMemo } from 'react';
import { engineArrows } from '../../analysis/arrows';
import { classifyTree } from '../../analysis/classify';
import { levelById } from '../../config/levels';
import { gameStatus } from '../../domain/chess/position';
import type { Color } from '../../domain/chess/position';
import { getNode, pathTo } from '../../domain/tree/tree';
import { locale, t } from '../../i18n';
import { useBoardStore } from '../../stores/boardStore';
import { evalOf, feedbackNodeId, useAnalysisStore } from '../../stores/analysisStore';
import { canAnalyze, movableSide, useGameStore } from '../../stores/gameStore';
import { Board } from '../board/Board';
import { EvalBar } from '../board/EvalBar';
import { PlayerBar } from '../board/PlayerBar';
import { Button } from '../components/Button';
import { IconButton } from '../components/IconButton';
import { EnginePanel } from '../panels/EnginePanel';
import { GameActions } from '../panels/GameActions';
import { MoveFeedback } from '../panels/MoveFeedback';
import { MoveList } from '../panels/MoveList';
import { resultText, statusText } from '../statusText';
import { useAnalysis } from '../useAnalysis';
import { useBoardKeyboard } from '../useBoardKeyboard';

// U+FE0E force l'affichage de ces symboles en texte plutôt qu'en emoji.
const ICONS = { start: '⏮\uFE0E', previous: '◀\uFE0E', next: '▶\uFE0E', end: '⏭\uFE0E' };

export function BoardScreen() {
  useBoardKeyboard();
  const board = useBoardStore();
  const { tree, currentId, orientation } = board;
  const { game, botStatus, playMove } = useGameStore();
  const node = getNode(tree, currentId);
  const status = useMemo(
    () => gameStatus(pathTo(tree, currentId).map((n) => n.fen)),
    [tree, currentId],
  );
  const movable = useMemo(() => movableSide(game, tree, currentId), [game, tree, currentId]);
  const analysis = useAnalysisStore();
  const analyzed = canAnalyze(game);
  const feedbackId = analyzed ? feedbackNodeId(game, tree, currentId) : null;
  useAnalysis(analyzed, tree, currentId, feedbackId, game?.mode === 'training');
  const evaluation = analyzed ? evalOf(analysis, node.fen) : null;
  const verdicts = useMemo(
    () => (analyzed ? classifyTree(tree, analysis.evals) : {}),
    [analyzed, tree, analysis.evals],
  );
  const { bestMoves } = analysis;
  const arrows = useMemo(() => engineArrows(evaluation, bestMoves), [evaluation, bestMoves]);
  const atStart = node.parentId === null;
  const atEnd = node.children.length === 0;

  const player = (color: Color) => {
    if (!game) return null;
    const isBot = color !== game.playerColor;
    const level = levelById(game.levelId);
    return (
      <PlayerBar
        color={color}
        name={isBot ? t('bot', { name: level.name[locale], elo: level.elo }) : t('you')}
        clock={game.clock}
        thinking={isBot && botStatus === 'thinking'}
      />
    );
  };

  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 content-start justify-center gap-5 p-4 lg:grid-cols-[min(calc(100dvh-14rem),52rem)_minmax(19rem,26rem)]">
      <section>
        {player(orientation === 'white' ? 'black' : 'white')}
        <div className="flex gap-2">
          {analyzed && analysis.showBar && (
            <EvalBar fen={node.fen} evaluation={evaluation} orientation={orientation} />
          )}
          <div className="min-w-0 flex-1">
            <Board
              fen={node.fen}
              lastUci={node.uci}
              orientation={orientation}
              movable={movable}
              arrows={arrows}
              onMove={playMove}
            />
          </div>
        </div>
        {player(orientation)}
        <p role="status" className="mt-2 flex items-center gap-2 text-sm">
          {game?.result ? (
            <strong className="text-base">{resultText(game.result)}</strong>
          ) : (
            statusText(status)
          )}
          {node.origin === 'user' && (
            <span className="rounded bg-variation/20 px-2 py-0.5 text-xs text-variation">
              {t('inVariation')}
            </span>
          )}
        </p>
        {feedbackId && (
          <MoveFeedback tree={tree} nodeId={feedbackId} verdict={verdicts[feedbackId]} />
        )}
      </section>

      <aside className="flex h-[26rem] flex-col rounded-xl border border-line bg-panel lg:h-[min(calc(100dvh-9rem),52rem)]">
        {analyzed && <EnginePanel fen={node.fen} evaluation={evaluation} />}
        <h2 className="border-b border-line px-4 py-2.5 text-sm font-semibold">{t('moves')}</h2>
        <MoveList tree={tree} currentId={currentId} verdicts={verdicts} onSelect={board.goTo} />
        <div className="mt-auto space-y-2 border-t border-line p-3">
          <GameActions playing={status.kind === 'playing'} />
          {node.origin === 'user' && (
            <Button variant="variation" onClick={board.backToGame} className="w-full">
              {t('backToGame')}
            </Button>
          )}
          <div className="flex gap-2">
            <IconButton label={t('start')} disabled={atStart} onClick={board.goToStart}>{ICONS.start}</IconButton>
            <IconButton label={t('previous')} disabled={atStart} onClick={board.previous}>{ICONS.previous}</IconButton>
            <IconButton label={t('next')} disabled={atEnd} onClick={board.next}>{ICONS.next}</IconButton>
            <IconButton label={t('end')} disabled={atEnd} onClick={board.goToEnd}>{ICONS.end}</IconButton>
            <IconButton label={t('flip')} onClick={board.flip}>⇅</IconButton>
          </div>
          <p className="text-center text-xs text-muted">{t('keyboardHint')}</p>
        </div>
      </aside>
    </main>
  );
}
