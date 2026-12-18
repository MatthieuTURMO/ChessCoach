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

/** Annotations manuelles, par code NAG du format PGN. */
export const NAG_STYLES: Readonly<Record<number, { glyph: string; text: string }>> = {
  3: VERDICT_STYLES.brilliant,
  1: VERDICT_STYLES.critical,
  5: { glyph: '!?', text: 'text-accent' },
  6: VERDICT_STYLES.inaccuracy,
  2: VERDICT_STYLES.mistake,
  4: VERDICT_STYLES.blunder,
};
/** Ordre d'affichage, du meilleur au pire. */
export const QUALITY_NAGS = [3, 1, 5, 6, 2, 4] as const;
