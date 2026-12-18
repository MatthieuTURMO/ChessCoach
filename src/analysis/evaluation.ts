import { gameStatus, playUci, turnOf } from '../domain/chess/position';
import type { Color, PlayedMove } from '../domain/chess/position';
import type { Score } from '../engine/score';

export interface EvalLine {
  score: Score;
  pv: string[];
}

/** Évaluation d'une position. Les scores sont du point de vue du camp au trait. */
export interface PositionEval {
  depth: number;
  score: Score;
  /** Vide si la partie est terminée dans cette position. */
  lines: EvalLine[];
}

/** Mat, pat ou matériel insuffisant : pas besoin du moteur. */
export function terminalEval(fen: string): PositionEval | null {
  const status = gameStatus([fen]);
  if (status.kind === 'checkmate') return { depth: 0, score: { kind: 'mate', value: 0 }, lines: [] };
  if (status.kind === 'draw') return { depth: 0, score: { kind: 'cp', value: 0 }, lines: [] };
  return null;
}

/**
 * Probabilité de gain (0 à 100) du camp au trait, formule de Lichess.
 * Un mat vaut 100 ou 0, ce qui le place toujours au-delà des centipions.
 */
export function winPercent(score: Score): number {
  if (score.kind === 'mate') return score.value > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, score.value));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}

/** Même probabilité, vue par `color`. */
export function winPercentFor(color: Color, fen: string, score: Score): number {
  const win = winPercent(score);
  return turnOf(fen) === color ? win : 100 - win;
}

/** Texte du score vu par les Blancs : « +1.3 », « -0.4 », « M3 », « -M3 », « # ». */
export function formatScore(score: Score, fen: string): string {
  const sign = turnOf(fen) === 'white' ? 1 : -1;
  if (score.kind === 'mate') {
    if (score.value === 0) return '#';
    return `${score.value * sign < 0 ? '-' : ''}M${Math.abs(score.value)}`;
  }
  const pawns = (score.value * sign) / 100;
  const text = Math.abs(pawns).toFixed(1);
  return text === '0.0' ? text : `${pawns > 0 ? '+' : '-'}${text}`;
}

/** Rejoue une ligne du moteur ; s'arrête au premier coup invalide. */
export function playLine(fen: string, ucis: readonly string[], max = Infinity): PlayedMove[] {
  const moves: PlayedMove[] = [];
  let current = fen;
  for (const uci of ucis.slice(0, max)) {
    const move = playUci(current, uci);
    if (!move) break;
    moves.push(move);
    current = move.fen;
  }
  return moves;
}
