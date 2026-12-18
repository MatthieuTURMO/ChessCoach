import { create } from 'zustand';
import { levelById } from '../config/levels';
import { gameStatus, turnOf } from '../domain/chess/position';
import type { Color } from '../domain/chess/position';
import {
  createClock, flaggedColor, pressClock, remainingMs, stopClock,
} from '../domain/clock/clock';
import type { Clock, TimeControl } from '../domain/clock/clock';
import { botAcceptsDraw, resultFromStatus, timeoutResult } from '../domain/game/result';
import type { GameResult } from '../domain/game/result';
import { gameLine, getNode, movesTo, pathTo } from '../domain/tree/tree';
import type { GameTree, NodeId } from '../domain/tree/types';
import { BotPlayer } from '../engine/BotPlayer';
import type { Bot } from '../engine/BotPlayer';
import { scoreToCp } from '../engine/score';
import { UciEngine } from '../engine/UciEngine';
import { createWorkerTransport } from '../engine/workerTransport';
import { useBoardStore } from './boardStore';

/** normal : partie officielle, sans aide. training : annulation et variantes libres. */
export type GameMode = 'normal' | 'training';

export interface GameSetup {
  mode: GameMode;
  playerColor: Color;
  levelId: number;
  /** Ignoré en entraînement : une pendule n'a pas de sens si l'on revient en arrière. */
  timeControl: TimeControl | null;
}

export interface Game {
  mode: GameMode;
  playerColor: Color;
  levelId: number;
  clock: Clock | null;
  /** Mode normal uniquement ; en entraînement, la fin dépend de la branche affichée. */
  result: GameResult | null;
  drawDeclinedPly: number | null;
}

export type BotStatus = 'idle' | 'thinking' | 'error';

interface GameState {
  game: Game | null;
  botStatus: BotStatus;
  drawPending: boolean;
  start(setup: GameSetup): void;
  openFreeBoard(): void;
  playMove(uci: string): void;
  undo(): void;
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

/** Aucune aide pendant une partie normale. */
export function canAnalyze(game: Game | null): boolean {
  return !game || game.mode === 'training' || game.result !== null;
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
    }

    function scheduleFlagCheck(clock: Clock) {
      clearTimeout(flagTimer);
      if (!clock.running) return;
      flagTimer = setTimeout(get().checkFlag, remainingMs(clock, clock.running, now()) + 10);
    }

    /** Joue un coup du joueur ou du robot à partir de `parentId`. */
    function applyMove(parentId: NodeId, uci: string) {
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
        applyMove(fromId, uci);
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

      start({ mode, playerColor, levelId, timeControl }) {
        renewRequest();
        clearTimeout(flagTimer);
        board().reset(playerColor);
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
        if (playerColor === 'black') void requestBotMove(board().tree.rootId);
      },

      openFreeBoard() {
        renewRequest();
        clearTimeout(flagTimer);
        board().reset('white');
        set({ game: null, botStatus: 'idle', drawPending: false });
      },

      playMove(uci) {
        const { game } = get();
        const { tree, currentId, insertMove } = board();
        if (movableSide(game, tree, currentId) === null) return;
        if (game && !game.result) {
          renewRequest();
          set({ botStatus: 'idle', drawPending: false });
          applyMove(currentId, uci);
          return;
        }
        // Échiquier libre, ou partie terminée : la partie jouée ne change plus.
        const extendsLine = !game && lastGameNode(tree).id === currentId;
        insertMove(currentId, uci, { origin: extendsLine ? 'game' : 'user', follow: true });
      },

      undo() {
        const { game } = get();
        if (game?.mode !== 'training') return;
        const { tree, currentId, removeFrom } = board();
        const lastOwnMove = pathTo(tree, currentId).findLast(
          (n) => n.parentId !== null && turnOf(getNode(tree, n.parentId).fen) === game.playerColor,
        );
        if (!lastOwnMove) return;
        renewRequest();
        set({ botStatus: 'idle' });
        removeFrom(lastOwnMove.id);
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
