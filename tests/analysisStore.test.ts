import { describe, expect, it } from 'vitest';
import type { AnalysisRequest } from '../src/analysis/AnalysisQueue';
import type { PositionEval } from '../src/analysis/evaluation';
import { INITIAL_FEN, playUci } from '../src/domain/chess/position';
import { addMove, createTree } from '../src/domain/tree/tree';
import { createAnalysisStore, evalOf, feedbackNodeId } from '../src/stores/analysisStore';
import { canAnalyze } from '../src/stores/gameStore';
import type { Game } from '../src/stores/gameStore';

const A = INITIAL_FEN;
const B = playUci(A, 'e2e4')!.fen;
const C = playUci(B, 'e7e5')!.fen;
const evaluation = (depth: number): PositionEval => ({
  depth, score: { kind: 'cp', value: depth }, lines: [],
});

function setup() {
  const requests: (AnalysisRequest & { resolve(e: PositionEval): void })[] = [];
  const store = createAnalysisStore({
    analyze: (request) =>
      new Promise((resolve, reject) => {
        requests.push({ ...request, resolve });
        request.signal.addEventListener('abort', () => reject(request.signal.reason));
      }),
  });
  const active = () =>
    requests.filter((r) => !r.signal.aborted).map((r) => [r.fen, r.limits.depth, r.priority]);
  return { requests, store, state: store.getState, active };
}
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('suivi de la position affichée', () => {
  it('abandonne l’ancienne position mais finit de classer mon coup', () => {
    const s = setup();
    s.state().follow({ fen: B, feedback: [A, B], keepFeedback: true });
    s.state().follow({ fen: C, feedback: [], keepFeedback: true });
    expect(s.active()).toEqual([[A, 16, 1], [B, 16, 1], [C, 18, 2]]);
    s.state().stop();
    expect(s.active()).toEqual([]);
  });
  it('ignore une évaluation provisoire périmée', () => {
    const s = setup();
    s.state().follow({ fen: A, feedback: [], keepFeedback: false });
    s.requests[0]!.onUpdate!(evaluation(10));
    expect(evalOf(s.state(), A)?.depth).toBe(10);
    s.state().follow({ fen: B, feedback: [], keepFeedback: false });
    s.requests[0]!.onUpdate!(evaluation(12));
    expect(evalOf(s.state(), A)).toBeNull();
    expect(evalOf(s.state(), B)).toBeNull();
  });
  it('garde l’évaluation la plus profonde', async () => {
    const s = setup();
    s.state().follow({ fen: A, feedback: [A], keepFeedback: false });
    s.requests[0]!.resolve(evaluation(18));
    await flush();
    s.requests[1]!.resolve(evaluation(16));
    await flush();
    expect(evalOf(s.state(), A)?.depth).toBe(18);
    expect(s.state().failed).toBe(false);
  });
});

describe('coup à commenter', () => {
  const game: Game = {
    mode: 'training', playerColor: 'white', levelId: 1, clock: null, result: null, drawDeclinedPly: null,
  };
  const one = addMove(createTree(), 'root', 'e2e4', 'game')!;
  const two = addMove(one.tree, one.nodeId, 'e7e5', 'game')!;

  it('reste mon coup pendant que le robot répond', () => {
    expect(feedbackNodeId(game, two.tree, one.nodeId)).toBe(one.nodeId);
    expect(feedbackNodeId(game, two.tree, two.nodeId)).toBe(one.nodeId);
    expect(feedbackNodeId({ ...game, playerColor: 'black' }, two.tree, one.nodeId)).toBeNull();
    expect(feedbackNodeId(game, two.tree, 'root')).toBeNull();
  });
  it('est le coup affiché sur l’échiquier libre ou après la partie', () => {
    expect(feedbackNodeId(null, two.tree, two.nodeId)).toBe(two.nodeId);
    const over: Game = { ...game, mode: 'normal', result: { winner: 'black', reason: 'resign' } };
    expect(feedbackNodeId(over, two.tree, two.nodeId)).toBe(two.nodeId);
  });
  it('n’autorise aucune analyse pendant une partie normale', () => {
    expect(canAnalyze({ ...game, mode: 'normal' })).toBe(false);
    expect(canAnalyze({ ...game, mode: 'normal', result: { winner: 'black', reason: 'resign' } })).toBe(true);
    expect(canAnalyze(game)).toBe(true);
    expect(canAnalyze(null)).toBe(true);
  });
});
