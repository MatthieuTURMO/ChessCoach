import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportPgn } from '../src/domain/pgn/exportPgn';
import { gameLine, getNode, movesTo } from '../src/domain/tree/tree';
import type { Bot, BotPosition } from '../src/engine/BotPlayer';
import type { Score } from '../src/engine/score';
import { useBoardStore } from '../src/stores/boardStore';
import { canOfferDraw, createGameStore, movableSide } from '../src/stores/gameStore';
import type { GameSetup } from '../src/stores/gameStore';

/** Robot factice : chaque réponse est déclenchée par le test. */
class FakeBot implements Bot {
  requests: { position: BotPosition; signal: AbortSignal; reply(uci: string): void; fail(): void }[] = [];
  score: Score = { kind: 'cp', value: 0 };
  newGame() {}
  chooseMove(position: BotPosition, _level: unknown, _ms: number | null, signal: AbortSignal) {
    return new Promise<string>((resolve, reject) => {
      this.requests.push({ position, signal, reply: resolve, fail: () => reject(new Error('panne')) });
    });
  }
  evaluate() {
    return Promise.resolve(this.score);
  }
}

const board = () => useBoardStore.getState();
const line = () => movesTo(board().tree, board().currentId).join(' ');
const game = () => gameLine(board().tree).slice(1).map((n) => n.uci).join(' ');
const flush = () => vi.advanceTimersByTimeAsync(0);

function setup(options: Partial<GameSetup> = {}) {
  const bot = new FakeBot();
  const store = createGameStore(bot);
  store.getState().start({
    mode: 'normal', playerColor: 'white', levelId: 1, timeControl: null, ...options,
  });
  const reply = async (uci: string) => {
    bot.requests.at(-1)!.reply(uci);
    await flush();
  };
  const exchange = async (moves: string) => {
    const ucis = moves.split(' ');
    for (let i = 0; i < ucis.length; i += 2) {
      store.getState().playMove(ucis[i]!);
      if (ucis[i + 1]) await reply(ucis[i + 1]!);
    }
  };
  const movable = () => movableSide(store.getState().game, board().tree, board().currentId);
  return { bot, store, reply, exchange, movable, state: store.getState };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('mode normal', () => {
  it('alterne joueur et robot, et transmet tout l’historique au moteur', async () => {
    const g = setup();
    await g.exchange('e2e4 e7e5 g1f3');
    expect(game()).toBe('e2e4 e7e5 g1f3');
    expect(g.bot.requests.at(-1)!.position.moves).toEqual(['e2e4', 'e7e5', 'g1f3']);
    expect(g.state().botStatus).toBe('thinking');
    expect(g.movable()).toBeNull();
  });
  it('indique le niveau du robot et la cadence dans le PGN exporté', () => {
    setup({ playerColor: 'black', levelId: 3, timeControl: { initialMs: 180_000, incrementMs: 2000 } });
    const pgn = exportPgn(board().tree);
    expect(pgn).toMatch(/\[White "Stockfish 19 \(niveau 3, env\. \d+ Elo\)"\]/);
    expect(pgn).toContain('[Black "Moi"]');
    expect(pgn).toContain('[TimeControl "180+2"]');
  });
  it('laisse le robot commencer quand le joueur a les Noirs', async () => {
    const g = setup({ playerColor: 'black' });
    expect(board().orientation).toBe('black');
    await g.reply('d2d4');
    expect(game()).toBe('d2d4');
    expect(g.movable()).toBe('black');
  });
  it('interdit d’annuler ou de rejouer une position passée', async () => {
    const g = setup();
    await g.exchange('e2e4 e7e5');
    g.state().undo();
    expect(game()).toBe('e2e4 e7e5');
    board().goToStart();
    expect(g.movable()).toBeNull();
    g.state().playMove('d2d4');
    expect(Object.keys(board().tree.nodes)).toHaveLength(3);
  });
  it('ne déplace pas la vue si le joueur consulte un coup passé', async () => {
    const g = setup();
    g.state().playMove('e2e4');
    board().goToStart();
    await g.reply('e7e5');
    expect(line()).toBe('');
    expect(game()).toBe('e2e4 e7e5');
  });
  it('se termine au mat, puis laisse explorer sans modifier la partie', async () => {
    const g = setup();
    await g.exchange('f2f3 e7e5 g2g4 d8h4');
    expect(g.state().game!.result).toEqual({ winner: 'black', reason: 'checkmate' });
    board().previous();
    board().previous();
    expect(g.movable()).toBe('both');
    g.state().playMove('e2e4');
    expect(getNode(board().tree, board().currentId).origin).toBe('user');
    expect(game()).toBe('f2f3 e7e5 g2g4 d8h4');
    expect(g.bot.requests).toHaveLength(2);
  });
  it('prolonge une partie abandonnée sous forme de variante', async () => {
    const g = setup();
    await g.exchange('e2e4 e7e5');
    g.state().resign();
    expect(g.state().game!.result).toEqual({ winner: 'black', reason: 'resign' });
    g.state().playMove('g1f3');
    expect(game()).toBe('e2e4 e7e5');
    expect(line()).toBe('e2e4 e7e5 g1f3');
  });
  it('ignore la réponse du robot après un abandon', async () => {
    const g = setup();
    g.state().playMove('e2e4');
    g.state().resign();
    expect(g.bot.requests[0]!.signal.aborted).toBe(true);
    await g.reply('e7e5');
    expect(game()).toBe('e2e4');
  });
  it('signale une panne du robot et permet de réessayer', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const g = setup();
    g.state().playMove('e2e4');
    g.bot.requests[0]!.fail();
    await flush();
    expect(g.state().botStatus).toBe('error');
    g.state().askBot();
    await g.reply('e7e5');
    expect(game()).toBe('e2e4 e7e5');
    error.mockRestore();
  });
  it('refuse la nulle dans l’ouverture et impose un délai', async () => {
    const g = setup();
    g.state().offerDraw();
    await flush();
    expect(g.state().game).toMatchObject({ result: null, drawDeclinedPly: 0 });
    expect(canOfferDraw(g.state().game!, board().tree)).toBe(false);
  });
  it('accepte la nulle dans une position égale avancée', async () => {
    const g = setup();
    // 32 demi-coups sans triple répétition : chaque cycle est séparé par un coup de pion.
    const shuffle = 'g1f3 g8f6 f3g1 f6g8';
    await g.exchange(['a2a3 a7a6', shuffle, 'b2b3 b7b6', shuffle, 'c2c3 c7c6', shuffle, 'd2d3 d7d6', shuffle, 'h2h3 h7h6', shuffle, 'g2g3 g7g6'].join(' '));
    expect(g.state().game!.result).toBeNull();
    g.state().offerDraw();
    expect(g.state().drawPending).toBe(true);
    await flush();
    expect(g.state().game!.result).toEqual({ winner: null, reason: 'agreement' });
  });
});

describe('pendule', () => {
  const timeControl = { initialMs: 60_000, incrementMs: 1000 };
  it('décompte, ajoute l’incrément et mémorise le temps de chaque coup', async () => {
    const g = setup({ timeControl });
    g.state().playMove('e2e4');
    await vi.advanceTimersByTimeAsync(2000);
    await g.reply('e7e5');
    expect(getNode(board().tree, board().currentId).clockMs).toBe(59_000);
  });
  it('fait perdre au temps sans action du joueur', async () => {
    const g = setup({ timeControl });
    await g.exchange('e2e4 e7e5');
    await vi.advanceTimersByTimeAsync(59_000);
    expect(g.state().game!.result).toBeNull();
    await vi.advanceTimersByTimeAsync(1100);
    expect(g.state().game!.result).toEqual({ winner: 'black', reason: 'timeout' });
    expect(g.state().game!.clock).toMatchObject({ white: 0, running: null });
  });
  it('est désactivée en entraînement', () => {
    expect(setup({ timeControl, mode: 'training' }).state().game!.clock).toBeNull();
  });
});

describe('mode entraînement', () => {
  it('annule mon dernier coup et la réponse du robot', async () => {
    const g = setup({ mode: 'training' });
    await g.exchange('e2e4 e7e5 g1f3 b8c6');
    g.state().undo();
    expect(line()).toBe('e2e4 e7e5');
    g.state().playMove('f1c4');
    expect(game()).toBe('e2e4 e7e5 f1c4');
  });
  it('annule pendant la réflexion du robot', async () => {
    const g = setup({ mode: 'training' });
    g.state().playMove('e2e4');
    g.state().undo();
    await g.reply('e7e5');
    expect(game()).toBe('');
    expect(g.state().botStatus).toBe('idle');
  });
  it('crée une variante depuis une position passée, où le robot répond', async () => {
    const g = setup({ mode: 'training' });
    await g.exchange('e2e4 e7e5 g1f3 b8c6');
    board().goToStart();
    await g.exchange('d2d4 d7d5');
    expect(line()).toBe('d2d4 d7d5');
    expect(game()).toBe('e2e4 e7e5 g1f3 b8c6');
    expect(getNode(board().tree, board().currentId).origin).toBe('user');
  });
  it('abandonne une réflexion devenue inutile, puis la relance à la demande', async () => {
    const g = setup({ mode: 'training' });
    g.state().playMove('e2e4');
    const pending = board().currentId;
    board().goToStart();
    g.state().playMove('d2d4');
    expect(g.bot.requests[0]!.signal.aborted).toBe(true);
    await g.reply('d7d5');
    board().goTo(pending);
    expect(g.movable()).toBeNull();
    g.state().askBot();
    await g.reply('c7c5');
    expect(line()).toBe('e2e4 c7c5');
  });
  it('continue après un mat subi dans une branche', async () => {
    const g = setup({ mode: 'training' });
    await g.exchange('f2f3 e7e5 g2g4 d8h4');
    expect(g.state().game!.result).toBeNull();
    expect(g.movable()).toBeNull();
    g.state().undo();
    expect(line()).toBe('f2f3 e7e5');
    expect(g.movable()).toBe('white');
  });
});
