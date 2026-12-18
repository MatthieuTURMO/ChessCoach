import { create } from 'zustand';
import { levelById } from '../config/levels';
import { gameStatus, turnOf } from '../domain/chess/position';
import type { Color } from '../domain/chess/position';
import {
  createClock, flaggedColor, pressClock, remainingMs, stopClock, thawClock,
} from '../domain/clock/clock';
import type { Clock } from '../domain/clock/clock';
import type { BoardKind, Game, GameMode, GameSetup } from '../domain/game/game';
import { botAcceptsDraw, resultFromStatus, timeoutResult } from '../domain/game/result';
import type { GameResult } from '../domain/game/result';
import { pgnResult } from '../domain/pgn/exportPgn';
import { createTree, gameLine, getNode, movesTo, pathTo } from '../domain/tree/tree';
import type { GameTree, MoveNode, NodeId } from '../domain/tree/types';
import { BotPlayer } from '../engine/BotPlayer';
import type { Bot } from '../engine/BotPlayer';
import { scoreToCp } from '../engine/score';
import { UciEngine } from '../engine/UciEngine';
import { createWorkerTransport } from '../engine/workerTransport';
import { useBoardStore } from './boardStore';
import type { Session } from './boardStore';

export type { Game, GameMode, GameSetup };

export type BotStatus = 'idle' | 'thinking' | 'error';

interface GameState {
  game: Game | null;
  botStatus: BotStatus;
  drawPending: boolean;
  /** `fen` : position de départ, par défaut celle du début de partie. */
  start(setup: GameSetup, fen?: string): void;
  /** Ouvre un arbre sans robot : échiquier libre ou partie importée. */
  openBoard(
    kind: Exclude<BoardKind, 'bot'>,
    tree: GameTree,
    orientation?: Color,
    session?: Session,
  ): void;
  /** Reprend une partie enregistrée, déjà chargée dans boardStore. */
  resume(game: Game | null): void;
  playMove(uci: string): void;
  /** Reprend mon dernier coup et la réponse du robot (entraînement). */
  undo(): void;
  undoEdit(): void;
  redoEdit(): void;
  askBot(): void;
  resign(): void;
  offerDraw(): void;
  checkFlag(): void;
}

const DRAW_RETRY_PLIES = 10;

const fensTo = (tree: GameTree, id: NodeId) => pathTo(tree, id).map((n) => n.fen);
const lastGameNode = (tree: GameTree) => gameLine(tree).at(-1)!;

/** Camp que l'utilisateur peut déplacer dans la position affichée. */
export function movableSide(
  game: Game | null,
  tree: GameTree,
  currentId: NodeId,
): Color | 'both' | null {
  if (!game || game.result) return 'both';
  const turn = turnOf(getNode(tree, currentId).fen);
  if (turn !== game.playerColor) return null;
  if (game.mode === 'normal') return lastGameNode(tree).id === currentId ? turn : null;
  return gameStatus(fensTo(tree, currentId)).kind === 'playing' ? turn : null;
}

/** Ni aide ni modification pendant une partie normale. */
export function canAnalyze(game: Game | null): boolean {
  return !game || game.mode === 'training' || game.result !== null;
}

/** Les coups réellement joués d'une partie terminée ou importée ne s'effacent pas. */
export function canDelete(game: Game | null, kind: BoardKind, node: MoveNode): boolean {
  if (node.parentId === null || !canAnalyze(game)) return false;
  return node.origin === 'user' || kind === 'free' || (game?.mode === 'training');
}

function pgnHeaders(setup: GameSetup, date: Date): Record<string, string> {
  const level = levelById(setup.levelId);
  const bot = `Stockfish 19 (niveau ${level.id}, env. ${level.elo} Elo)`;
  const control = setup.mode === 'normal' ? setup.timeControl : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    Event: setup.mode === 'normal' ? 'ChessCoach' : 'ChessCoach, entraînement',
    Site: 'ChessCoach',
    Date: `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`,
    Round: '-',
    White: setup.playerColor === 'white' ? 'Moi' : bot,
    Black: setup.playerColor === 'black' ? 'Moi' : bot,
    Result: '*',
    TimeControl: control ? `${control.initialMs / 1000}+${control.incrementMs / 1000}` : '-',
  };
}

export function canOfferDraw(game: Game, tree: GameTree): boolean {
  const { fen, ply } = lastGameNode(tree);
  return (
    game.mode === 'normal' &&
    !game.result &&
    turnOf(fen) === game.playerColor &&
    (game.drawDeclinedPly === null || ply - game.drawDeclinedPly >= DRAW_RETRY_PLIES)
  );
}

export function createGameStore(bot: Bot, now: () => number = Date.now) {
  let request = new AbortController();
  let flagTimer: ReturnType<typeof setTimeout> | undefined;

  return create<GameState>()((set, get) => {
    const board = () => useBoardStore.getState();
    const updateGame = (patch: Partial<Game>) =>
      set(({ game }) => ({ game: game && { ...game, ...patch } }));

    /** Annule ce que fait le moteur et renvoie le signal de la nouvelle demande. */
    function renewRequest(): AbortSignal {
      request.abort();
      request = new AbortController();
      return request.signal;
    }

    function finish(result: GameResult) {
      renewRequest();
      clearTimeout(flagTimer);
      const clock = get().game?.clock;
      updateGame({ result, clock: clock ? stopClock(clock, now()) : null });
      set({ botStatus: 'idle', drawPending: false });
      board().closeGame(pgnResult(result));
    }

    function scheduleFlagCheck(clock: Clock) {
      clearTimeout(flagTimer);
      if (!clock.running) return;
      flagTimer = setTimeout(get().checkFlag, remainingMs(clock, clock.running, now()) + 10);
    }

    /** Joue un coup du joueur ou du robot à partir de `parentId`. */
    function applyMove(parentId: NodeId, uci: string, byPlayer: boolean) {
      get().checkFlag();
      const { game } = get();
      if (!game || game.result) return;
      const { tree, currentId, insertMove } = board();
      const parent = getNode(tree, parentId);
      const clock = game.clock && pressClock(game.clock, turnOf(parent.fen), now());
      const nodeId = insertMove(parentId, uci, {
        origin: lastGameNode(tree).id === parentId ? 'game' : 'user',
        clockMs: clock?.[turnOf(parent.fen)],
        follow: currentId === parentId,
        // La réponse du robot s'annule avec le coup du joueur, jamais seule.
        record: byPlayer && game.mode === 'training',
      });
      if (nodeId === null) return;
      if (clock) {
        updateGame({ clock });
        scheduleFlagCheck(clock);
      }
      const status = gameStatus(fensTo(board().tree, nodeId));
      const result = resultFromStatus(status);
      if (result) {
        if (game.mode === 'normal') finish(result);
      } else if (status.kind === 'playing' && status.turn !== game.playerColor) {
        // Une réponse déjà explorée dans l'arbre n'est pas rejouée d'office.
        if (getNode(board().tree, nodeId).children.length === 0) void requestBotMove(nodeId);
      }
    }

    async function requestBotMove(fromId: NodeId) {
      const { game } = get();
      if (!game) return;
      const signal = renewRequest();
      set({ botStatus: 'thinking', drawPending: false });
      try {
        const { tree } = board();
        const botColor = turnOf(getNode(tree, fromId).fen);
        const uci = await bot.chooseMove(
          { initialFen: tree.initialFen, moves: movesTo(tree, fromId) },
          levelById(game.levelId),
          game.clock && remainingMs(game.clock, botColor, now()),
          signal,
        );
        if (signal.aborted) return;
        set({ botStatus: 'idle' });
        // La position a pu être supprimée de l'arbre pendant la réflexion.
        if (board().tree.nodes[fromId]) applyMove(fromId, uci, false);
      } catch (error) {
        if (signal.aborted) return;
        console.error('Robot indisponible', error);
        set({ botStatus: 'error' });
      }
    }

    return {
      game: null,
      botStatus: 'idle',
      drawPending: false,

      start(setup, fen) {
        const { mode, playerColor, levelId, timeControl } = setup;
        renewRequest();
        clearTimeout(flagTimer);
        const tree = createTree(fen, pgnHeaders(setup, new Date(now())));
        board().open({ kind: 'bot', tree, orientation: playerColor });
        bot.newGame();
        set({
          game: {
            mode,
            playerColor,
            levelId,
            clock: mode === 'normal' && timeControl ? createClock(timeControl) : null,
            result: null,
            drawDeclinedPly: null,
          },
          botStatus: 'idle',
          drawPending: false,
        });
        if (turnOf(tree.initialFen) !== playerColor) void requestBotMove(tree.rootId);
      },

      openBoard(kind, tree, orientation = 'white', session) {
        renewRequest();
        clearTimeout(flagTimer);
        board().open({ kind, tree, orientation, session });
        set({ game: null, botStatus: 'idle', drawPending: false });
      },

      resume(saved) {
        renewRequest();
        clearTimeout(flagTimer);
        const clock = saved?.clock ? thawClock(saved.clock, now()) : null;
        set({ game: saved && { ...saved, clock }, botStatus: 'idle', drawPending: false });
        if (clock) scheduleFlagCheck(clock);
        const { tree, currentId } = board();
        const id = saved?.mode === 'normal' ? lastGameNode(tree).id : currentId;
        if (getNode(tree, id).children.length === 0) get().askBot();
      },

      playMove(uci) {
        const { game } = get();
        const { tree, currentId, insertMove } = board();
        if (movableSide(game, tree, currentId) === null) return;
        if (game && !game.result) {
          renewRequest();
          set({ botStatus: 'idle', drawPending: false });
          applyMove(currentId, uci, true);
          return;
        }
        // Échiquier libre, ou partie terminée : la partie jouée ne change plus.
        const extendsLine = board().kind === 'free' && lastGameNode(tree).id === currentId;
        insertMove(currentId, uci, {
          origin: extendsLine ? 'game' : 'user',
          follow: true,
          record: true,
        });
      },

      undo() {
        const { game } = get();
        if (game?.mode !== 'training') return;
        const { tree, currentId, remove } = board();
        const lastOwnMove = pathTo(tree, currentId).findLast(
          (n) => n.parentId !== null && turnOf(getNode(tree, n.parentId).fen) === game.playerColor,
        );
        if (!lastOwnMove) return;
        renewRequest();
        set({ botStatus: 'idle' });
        remove(lastOwnMove.id);
      },

      undoEdit() {
        if (!canAnalyze(get().game) || board().past.length === 0) return;
        renewRequest();
        set({ botStatus: 'idle' });
        board().undoEdit();
      },

      redoEdit() {
        if (!canAnalyze(get().game) || board().future.length === 0) return;
        renewRequest();
        set({ botStatus: 'idle' });
        board().redoEdit();
      },

      askBot() {
        const { game } = get();
        if (!game || game.result) return;
        const { tree, currentId } = board();
        const id = game.mode === 'normal' ? lastGameNode(tree).id : currentId;
        const status = gameStatus(fensTo(tree, id));
        if (status.kind === 'playing' && status.turn !== game.playerColor) void requestBotMove(id);
      },

      resign() {
        const { game } = get();
        if (game?.mode !== 'normal' || game.result) return;
        finish({ winner: game.playerColor === 'white' ? 'black' : 'white', reason: 'resign' });
      },

      offerDraw() {
        const { game, drawPending } = get();
        const { tree } = board();
        if (!game || drawPending || !canOfferDraw(game, tree)) return;
        const { id, ply } = lastGameNode(tree);
        const signal = renewRequest();
        set({ drawPending: true });
        bot
          .evaluate({ initialFen: tree.initialFen, moves: movesTo(tree, id) }, signal)
          // Le joueur a le trait : l'évaluation du robot est l'opposée.
          .then((score) => botAcceptsDraw(-scoreToCp(score), ply))
          .catch(() => false)
          .then((accepted) => {
            if (signal.aborted) return;
            set({ drawPending: false });
            if (accepted) finish({ winner: null, reason: 'agreement' });
            else updateGame({ drawDeclinedPly: ply });
          });
      },

      checkFlag() {
        const { game } = get();
        if (!game?.clock || game.result) return;
        const flagged = flaggedColor(game.clock, now());
        if (flagged) finish(timeoutResult(lastGameNode(board().tree).fen, flagged));
        else scheduleFlagCheck(game.clock);
      },
    };
  });
}

export const useGameStore = createGameStore(
  new BotPlayer(() => new UciEngine(createWorkerTransport())),
);
