import { describe, expect, it } from 'vitest';
import { knightPath } from '../src/ui/board/knightArrows';

describe('flèches de cavalier', () => {
  it('trace la grande branche puis la petite', () => {
    expect(knightPath({ x1: 0, y1: 0, x2: 1, y2: -2 })).toBe('M0,0 V-2 H1');
    expect(knightPath({ x1: 0, y1: 0, x2: -2, y2: 1 })).toBe('M0,0 H-2 V1');
  });
  it('garde la marge avant la case d’arrivée, dans l’axe de la dernière branche', () => {
    const margin = 20 / 64;
    const angle = Math.atan2(-2, 1);
    const path = knightPath({
      x1: 0.5, y1: 0.5, x2: 1.5 - Math.cos(angle) * margin, y2: -1.5 - Math.sin(angle) * margin,
    });
    expect(Number(path!.split('H')[1])).toBeCloseTo(1.5 - margin);
  });
  it('laisse droites les autres flèches', () => {
    for (const [x2, y2] of [[0, 2], [2, 2], [1, 1], [3, 1], [2, 0], [1, 0]] as const) {
      expect(knightPath({ x1: 0, y1: 0, x2, y2 })).toBeNull();
    }
  });
});
