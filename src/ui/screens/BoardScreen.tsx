import { useCallback, useEffect, useMemo, useState } from 'react';
import { engineArrows, toArrow } from '../../analysis/arrows';
import { classifyTree } from '../../analysis/classify';
import { levelById } from '../../config/levels';
import { capturedPieces, materialBalance } from '../../domain/chess/exchange';
import { gameStatus, turnOf } from '../../domain/chess/position';
import type { Color } from '../../domain/chess/position';
import type { NodeId, Shape } from '../../domain/tree/types';
import { getNode, pathTo } from '../../domain/tree/tree';
import { locale, t } from '../../i18n';
import { useBoardStore } from '../../stores/boardStore';
import { evalOf, feedbackNodeId, useAnalysisStore } from '../../stores/analysisStore';
import { canAnalyze, movableSide, useGameStore } from '../../stores/gameStore';
import { Board } from '../board/Board';
import type { MoveBadge } from '../board/Board';
import type { SquareName } from '../../domain/chess/position';
import { markKind, moveMark } from '../verdictStyles';
import { EvalBar } from '../board/EvalBar';
import { OpeningLine } from '../board/OpeningLine';
import { PlayerBar } from '../board/PlayerBar';
import { Button } from '../components/Button';
import { IconButton } from '../components/IconButton';
import { useChesscomStore } from '../../stores/chesscomStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { usePreviewStore } from '../../stores/previewStore';
import { EnginePanel } from '../panels/EnginePanel';
import { GameActions } from '../panels/GameActions';
import { Hint, useHint } from '../panels/Hint';
import { MoveFeedback } from '../panels/MoveFeedback';
import { MoveInput } from '../panels/MoveInput';
import { MoveList } from '../panels/MoveList';
import { MoveTools } from '../panels/MoveTools';
import { OpeningPanel } from '../panels/OpeningPanel';
import { ReasonLine } from '../panels/ReasonLine';
import { ReportOffer } from '../panels/ReportOffer';
import { ReportPanel, useStoredReport } from '../panels/ReportPanel';
import { PlayFromDialog } from './PlayFromDialog';
import { moveLabel } from '../format';
import { resultText, statusText } from '../statusText';
import { useAnalysis } from '../useAnalysis';
import { useOpening } from '../useOpening';
import { useMoveSounds } from '../useMoveSounds';
import { useBoardKeyboard } from '../useBoardKeyboard';

// U+FE0E force l'affichage de ces symboles en texte plutôt qu'en emoji.
const ICONS = { start: '⏮\uFE0E', previous: '◀\uFE0E', next: '▶\uFE0E', end: '⏭\uFE0E' };

const NO_SHAPES: readonly Shape[] = [];

export function BoardScreen() {
  useBoardKeyboard();
  const board = useBoardStore();
  const { tree, currentId, orientation } = board;
  const { game, botStatus, playMove, undoEdit, redoEdit } = useGameStore();
  /** Position proposée pour une nouvelle partie contre le robot. */
  const [playFrom, setPlayFrom] = useState<string | null>(null);
  const node = getNode(tree, currentId);
  const path = useMemo(() => pathTo(tree, currentId), [tree, currentId]);
  const opening = useOpening(path);
  const status = useMemo(() => gameStatus(path.map((n) => n.fen)), [path]);
  const movable = useMemo(() => movableSide(game, tree, currentId), [game, tree, currentId]);
  const analysis = useAnalysisStore();
  const analyzed = canAnalyze(game);
  const feedbackId = analyzed ? feedbackNodeId(game, tree, currentId) : null;
  const { preview: anyPreview, step: stepPreview, close: closePreview } = usePreviewStore();
  // Un aperçu ne vaut que pour le coup commenté.
  const preview = anyPreview?.nodeId === feedbackId ? anyPreview : null;
  useEffect(() => closePreview, [feedbackId, closePreview]);
  useMoveSounds(board.session.id, node, preview);
  const shown = preview?.moves[preview.index] ?? node;
  useAnalysis(analyzed, tree, shown.fen, feedbackId, game?.mode === 'training');
  const evaluation = analyzed ? evalOf(analysis, shown.fen) : null;
  const myTurn = game?.mode === 'training' && !game.result && movable !== null && !preview;
  const hint = useHint(tree, currentId, myTurn ? evaluation : null);
  const hintUci = myTurn && hint.level === 2 ? hint.content?.uci : undefined;
  const verdicts = useMemo(
    () => (analyzed ? classifyTree(tree, analysis.evals) : {}),
    [analyzed, tree, analysis.evals],
  );
  const badge = useMemo<MoveBadge | null>(() => {
    // Pendant un aperçu, la position montrée n'est pas celle du coup jugé.
    if (preview || !node.uci) return null;
    const mark = moveMark(node.nags, verdicts[node.id]);
    if (!mark?.badge) return null;
    const kind = markKind(mark);
    return {
      square: node.uci.slice(2, 4) as SquareName,
      glyph: mark.badge,
      bg: mark.bg,
      label: kind ? t(kind) : mark.glyph,
    };
  }, [preview, node, verdicts]);
  const { bestMoves, showBar } = useSettingsStore();
  const nextUci = preview?.moves[preview.index + 1]?.uci;
  const arrows = useMemo(() => {
    const single = preview ? nextUci : hintUci;
    if (single) return [toArrow(single)];
    return preview ? [] : engineArrows(evaluation, bestMoves);
  }, [preview, nextUci, hintUci, evaluation, bestMoves]);
  const { draw } = board;
  const drawOnNode = useCallback((shapes: Shape[]) => draw(currentId, shapes), [draw, currentId]);
  /** Naviguer dans la partie ferme l'aperçu. */
  const leavePreview = (action: () => void) => () => {
    closePreview();
    action();
  };
  const select = (id: NodeId) => leavePreview(() => board.goTo(id))();
  const hasReport = board.kind === 'import' || Boolean(game?.result);
  useStoredReport(board.session.id, tree, hasReport);
  const tabs = (['moves', 'opening', 'report'] as const).filter(
    (name) => name === 'moves' || (name === 'opening' ? analyzed : hasReport),
  );
  const [chosenTab, setTab] = useState<'moves' | 'opening' | 'report'>('moves');
  const tab = tabs.includes(chosenTab) ? chosenTab : 'moves';
  const username = useChesscomStore((s) => s.username)?.toLowerCase();
  const isUser = (name: string | undefined) => Boolean(username) && name?.toLowerCase() === username;
  const mySide: Color =
    game?.playerColor ??
    (isUser(tree.headers['White'])
      ? 'white'
      : isUser(tree.headers['Black'])
        ? 'black'
        : orientation);
  const atStart = node.parentId === null;
  const atEnd = node.children.length === 0;

  /** Horloge enregistrée au moment affiché. */
  const leftMs = (color: Color) =>
    path.findLast((n) => n.clockMs !== undefined && turnOf(n.fen) !== color)
      ?.clockMs;

  // En aperçu, la suite du coup joué part de la position d'après ce coup, les autres de celle d'avant.
  const captured = useMemo(() => {
    if (!preview) return capturedPieces(path.map((n) => n.fen));
    const commented = pathTo(tree, preview.nodeId);
    const base = preview.line === 'played' ? commented : commented.slice(0, -1);
    return capturedPieces([...base, ...preview.moves.slice(0, preview.index + 1)].map((n) => n.fen));
  }, [tree, path, preview]);
  const balance = useMemo(() => materialBalance(shown.fen), [shown.fen]);

  const player = (color: Color) => {
    const material = { captured: captured[color], advantage: color === 'white' ? balance : -balance };
    if (!game) {
      const name = tree.headers[color === 'white' ? 'White' : 'Black'];
      const elo = tree.headers[color === 'white' ? 'WhiteElo' : 'BlackElo'];
      return (
        <PlayerBar
          leftMs={leftMs(color)}
          color={color}
          name={name && elo && elo !== '?' ? `${name} (${elo})` : name || t(color)}
          clock={null}
          thinking={false}
          {...material}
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
        {...material}
      />
    );
  };

  /** Boutons de navigation : sous l'échiquier sur téléphone, dans le panneau sur grand écran. */
  const navigation = (className: string) => (
    <div className={`flex gap-2 ${className}`}>
      <IconButton label={t('start')} disabled={atStart} onClick={leavePreview(board.goToStart)}>{ICONS.start}</IconButton>
      <IconButton label={t('previous')} disabled={atStart} onClick={leavePreview(board.previous)}>{ICONS.previous}</IconButton>
      <IconButton label={t('next')} disabled={atEnd} onClick={leavePreview(board.next)}>{ICONS.next}</IconButton>
      <IconButton label={t('end')} disabled={atEnd} onClick={leavePreview(board.goToEnd)}>{ICONS.end}</IconButton>
      <IconButton label={t('flip')} onClick={board.flip}>⇅</IconButton>
    </div>
  );

  return (
    <main className={`mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 content-start justify-center gap-5 p-4 ${
      analyzed
        ? 'lg:grid-cols-[min(calc(100dvh-19.5rem),52rem)_minmax(19rem,26rem)]'
        : 'lg:grid-cols-[min(calc(100dvh-15.5rem),52rem)_minmax(19rem,26rem)]'
    }`}>
      <section>
        {player(orientation === 'white' ? 'black' : 'white')}
        <div className="flex gap-2">
          {analyzed && showBar && (
            <EvalBar fen={shown.fen} evaluation={evaluation} orientation={orientation} />
          )}
          <div className="min-w-0 flex-1">
            <Board
              fen={shown.fen}
              lastUci={shown.uci}
              orientation={orientation}
              movable={preview ? null : movable}
              arrows={arrows}
              shapes={preview ? (preview.index === preview.reason?.focus ? preview.reason.marks : NO_SHAPES) : node.shapes}
              onDraw={preview ? null : drawOnNode}
              onMove={playMove}
              badge={badge}
            />
          </div>
        </div>
        {player(orientation)}
        {navigation('mt-2 lg:hidden')}
        {preview ? (
          <div role="status" className="mt-2 space-y-1 text-sm">
            <div className="flex items-center gap-2">
              <span className="mr-auto font-medium text-variation">
                {t(preview.reason ? 'reasonPreview' : 'previewing', { index: preview.index + 1, total: preview.moves.length })}
              </span>
              <Button className="py-1" aria-label={t('previewPrevious')} onClick={() => stepPreview(-1)}>{ICONS.previous}</Button>
              <Button className="py-1" aria-label={t('previewNext')} disabled={!nextUci} onClick={() => stepPreview(1)}>{ICONS.next}</Button>
              <Button className="py-1" variant="variation" onClick={closePreview}>
                {t(preview.reason ? 'backToPosition' : 'closePreview')}
              </Button>
            </div>
            {preview.reason && <ReasonLine preview={preview} reason={preview.reason} />}
          </div>
        ) : (
        <p role="status" className="mt-2 flex min-h-7 items-center gap-2 text-sm">
          {game?.result ? (
            <strong className="text-base">{resultText(game.result)}</strong>
          ) : (
            statusText(status)
          )}
          {node.san && <span className="sr-only">{t('lastMove', { move: moveLabel(node) })}</span>}
          {node.origin === 'user' && (
            <span className="rounded bg-variation/20 px-2 py-0.5 text-xs text-variation">
              {t('inVariation')}
            </span>
          )}
        </p>
        )}
        {game?.result && tab !== 'report' && tree.nodes[tree.rootId]!.children.length > 0 && (
          <ReportOffer id={board.session.id} tree={tree} onOpen={() => setTab('report')} />
        )}
        <OpeningLine found={opening} onOpen={analyzed ? () => setTab('opening') : null} />
        {!preview && status.kind === 'playing' && !game?.result && (
          <MoveInput
            fen={node.fen}
            canPlay={movable === 'both' || movable === turnOf(node.fen)}
            onPlay={playMove}
          />
        )}
        {feedbackId && (
          <MoveFeedback tree={tree} nodeId={feedbackId} verdict={verdicts[feedbackId]} />
        )}
      </section>

      <aside className="flex flex-col rounded-xl border border-line bg-panel lg:h-[min(calc(100dvh-6rem),52rem)]">
        {analyzed && <EnginePanel fen={shown.fen} evaluation={evaluation} />}
        <div className="flex items-center gap-1 border-b border-line py-1.5 pr-2 pl-4">
          {tabs.length > 1 ? (
            <div role="tablist" className="mr-auto -ml-2 flex gap-1 text-sm font-semibold">
              {tabs.map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  id={`tab-${name}`}
                  aria-controls="tab-panel"
                  aria-selected={tab === name}
                  tabIndex={tab === name ? 0 : -1}
                  onKeyDown={(event) => {
                    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
                    if (!step) return;
                    // Sinon, la flèche changerait aussi de coup.
                    event.stopPropagation();
                    const next = tabs[(tabs.indexOf(name) + step + tabs.length) % tabs.length]!;
                    setTab(next);
                    document.getElementById(`tab-${next}`)?.focus();
                  }}
                  onClick={() => setTab(name)}
                  className={`rounded-md px-2.5 py-1.5 ${tab === name ? 'bg-raised' : 'text-muted hover:text-ink'}`}
                >
                  {t(name)}
                </button>
              ))}
            </div>
          ) : (
            <h2 className="mr-auto text-sm font-semibold">{t('moves')}</h2>
          )}
          {analyzed && tab === 'moves' && (
            <>
              <Button onClick={undoEdit} disabled={board.past.length === 0} aria-label={t('undoEdit')} title={`${t('undoEdit')} (Ctrl+Z)`} className="py-1">↶</Button>
              <Button onClick={redoEdit} disabled={board.future.length === 0} aria-label={t('redoEdit')} title={`${t('redoEdit')} (Ctrl+Y)`} className="py-1">↷</Button>
            </>
          )}
        </div>
        <div
          id="tab-panel"
          {...(tabs.length > 1 && { role: 'tabpanel', 'aria-labelledby': `tab-${tab}` })}
          className="flex min-h-0 flex-1 flex-col"
        >
        {tab === 'report' ? (
          <ReportPanel
            id={board.session.id}
            tree={tree}
            side={mySide}
            currentId={currentId}
            onReplay={setPlayFrom}
            onSelect={select}
            onOpenIdeas={(id) => {
              select(id);
              setTab('opening');
            }}
          />
        ) : tab === 'opening' ? (
          <OpeningPanel
            tree={tree}
            node={node}
            found={opening}
            canPlay={movable !== null && !preview}
            onPlay={playMove}
            onSelect={select}
          />
        ) : (
          <MoveList tree={tree} currentId={currentId} verdicts={verdicts} onSelect={select} />
        )}
        {analyzed && tab === 'moves' && (
          <MoveTools canPlay={status.kind === 'playing'} onPlayFrom={() => setPlayFrom(node.fen)} />
        )}
        </div>
        <div className="mt-auto space-y-2 border-t border-line p-3">
          {myTurn && status.kind === 'playing' && <Hint {...hint} />}
          <GameActions playing={status.kind === 'playing'} />
          {node.origin === 'user' && (
            <Button variant="variation" onClick={leavePreview(board.backToGame)} className="w-full">
              {t('backToGame')}
            </Button>
          )}
          {navigation('hidden lg:flex')}
          <p className="hidden text-center text-xs text-muted lg:block">{t('keyboardHint')}</p>
        </div>
      </aside>
      {playFrom && <PlayFromDialog fen={playFrom} onClose={() => setPlayFrom(null)} />}
    </main>
  );
}
