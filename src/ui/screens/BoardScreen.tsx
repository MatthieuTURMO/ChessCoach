import { useCallback, useMemo, useState } from 'react';
import { engineArrows } from '../../analysis/arrows';
import { classifyTree } from '../../analysis/classify';
import { levelById } from '../../config/levels';
import { gameStatus } from '../../domain/chess/position';
import type { Color } from '../../domain/chess/position';
import type { Shape } from '../../domain/tree/types';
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
import { MoveTools } from '../panels/MoveTools';
import { PlayFromDialog } from './PlayFromDialog';
import { resultText, statusText } from '../statusText';
import { useAnalysis } from '../useAnalysis';
import { useBoardKeyboard } from '../useBoardKeyboard';

// U+FE0E force l'affichage de ces symboles en texte plutôt qu'en emoji.
const ICONS = { start: '⏮\uFE0E', previous: '◀\uFE0E', next: '▶\uFE0E', end: '⏭\uFE0E' };

export function BoardScreen() {
  useBoardKeyboard();
  const board = useBoardStore();
  const { tree, currentId, orientation } = board;
  const { game, botStatus, playMove, undoEdit, redoEdit } = useGameStore();
  const [playFrom, setPlayFrom] = useState(false);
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
  const { draw } = board;
  const drawOnNode = useCallback((shapes: Shape[]) => draw(currentId, shapes), [draw, currentId]);
  const atStart = node.parentId === null;
  const atEnd = node.children.length === 0;

  const player = (color: Color) => {
    if (!game) {
      const name = tree.headers[color === 'white' ? 'White' : 'Black'];
      const elo = tree.headers[color === 'white' ? 'WhiteElo' : 'BlackElo'];
      if (!name) return null;
      return (
        <PlayerBar
          color={color}
          name={elo && elo !== '?' ? `${name} (${elo})` : name}
          clock={null}
          thinking={false}
        />
      );
    }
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
              shapes={node.shapes}
              onDraw={analyzed ? drawOnNode : null}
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

      <aside className="flex flex-col rounded-xl border border-line bg-panel lg:h-[min(calc(100dvh-6rem),52rem)]">
        {analyzed && <EnginePanel fen={node.fen} evaluation={evaluation} />}
        <div className="flex items-center gap-1 border-b border-line py-1.5 pr-2 pl-4">
          <h2 className="mr-auto text-sm font-semibold">{t('moves')}</h2>
          {analyzed && (
            <>
              <Button onClick={undoEdit} disabled={board.past.length === 0} aria-label={t('undoEdit')} title={`${t('undoEdit')} (Ctrl+Z)`} className="py-1">↶</Button>
              <Button onClick={redoEdit} disabled={board.future.length === 0} aria-label={t('redoEdit')} title={`${t('redoEdit')} (Ctrl+Y)`} className="py-1">↷</Button>
            </>
          )}
        </div>
        <MoveList tree={tree} currentId={currentId} verdicts={verdicts} onSelect={board.goTo} />
        {analyzed && (
          <MoveTools canPlay={status.kind === 'playing'} onPlayFrom={() => setPlayFrom(true)} />
        )}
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
      {playFrom && <PlayFromDialog fen={node.fen} onClose={() => setPlayFrom(false)} />}
    </main>
  );
}
