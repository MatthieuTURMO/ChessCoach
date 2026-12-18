import { describe, expect, it } from 'vitest';
import { soundBetween, soundOf } from '../src/audio/moveSound';
import type { Shown } from '../src/audio/moveSound';

const at = (nodeId: string, parentId: string | null, san = 'e4', preview: Shown['preview'] = null): Shown =>
  ({ session: 's', nodeId, parentId, san, preview });

describe('sons', () => {
  it('choisit le son le plus important du coup', () => {
    expect(['Nf3', 'O-O', 'exd5', 'e8=Q', 'Qxf7+', 'bxa8=Q+', 'Qh4#'].map(soundOf)).toEqual([
      'move', 'move', 'capture', 'promotion', 'check', 'check', 'checkmate',
    ]);
  });
  it('ne sonne que lorsqu’un coup est joué', () => {
    expect(soundBetween(null, at('a', 'root'))).toBeNull();
    expect(soundBetween(at('root', null), at('a', 'root', 'exd5'))).toBe('capture');
    expect(soundBetween(at('b', 'a'), at('a', 'root'))).toBeNull();
    expect(soundBetween(at('root', null), at('z', 'y'))).toBeNull();
    expect(soundBetween(at('a', 'root'), at('a', 'root'))).toBeNull();
    expect(soundBetween({ ...at('root', null), session: 'autre' }, at('a', 'root'))).toBeNull();
  });
  it('suit l’aperçu en avançant seulement', () => {
    const show = (index: number, line = 'best') => at('a', 'root', 'e4', { line, index, san: 'Qh4#' });
    expect(soundBetween(at('a', 'root'), show(0))).toBe('checkmate');
    expect(soundBetween(show(0), show(1))).toBe('checkmate');
    expect(soundBetween(show(1), show(0))).toBeNull();
    expect(soundBetween(show(1), show(1))).toBeNull();
    expect(soundBetween(show(1), at('a', 'root'))).toBeNull();
  });
});
