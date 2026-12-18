import type { SquareName } from '../domain/chess/position';
import type { PositionEval } from './evaluation';

export interface EngineArrow {
  from: SquareName;
  to: SquareName;
}

export const toArrow = (uci: string): EngineArrow => ({
  from: uci.slice(0, 2) as SquareName,
  to: uci.slice(2, 4) as SquareName,
});

/** Flèches des `count` meilleurs coups, du premier au dernier choix. */
export function engineArrows(evaluation: PositionEval | null, count: number): EngineArrow[] {
  return (evaluation?.lines ?? []).slice(0, count).flatMap(({ pv: [uci] }) =>
    uci ? [toArrow(uci)] : [],
  );
}
