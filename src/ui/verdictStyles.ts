import type { MoveClass } from '../analysis/classify';

/** Le symbole double toujours la couleur, pour rester lisible sans elle. */
export const VERDICT_STYLES: Record<MoveClass, { glyph: string; text: string }> = {
  brilliant: { glyph: '!!', text: 'text-brilliant' },
  critical: { glyph: '!', text: 'text-critical' },
  best: { glyph: '', text: 'text-accent' },
  excellent: { glyph: '', text: 'text-accent' },
  good: { glyph: '', text: 'text-ink' },
  inaccuracy: { glyph: '?!', text: 'text-inaccuracy' },
  mistake: { glyph: '?', text: 'text-mistake' },
  blunder: { glyph: '??', text: 'text-danger' },
};
