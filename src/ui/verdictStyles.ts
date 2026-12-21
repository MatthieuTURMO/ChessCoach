import type { MoveClass, MoveVerdict } from '../analysis/classify';

export interface MarkStyle {
  /** Symbole écrit après le coup dans la notation. */
  glyph: string;
  /** Symbole de la pastille posée sur l'échiquier, vide si aucune. */
  badge: string;
  text: string;
  /** Fond de la pastille. */
  bg: string;
}

/** Le symbole double toujours la couleur, pour rester lisible sans elle. */
export const VERDICT_STYLES: Record<MoveClass, MarkStyle> = {
  brilliant: { glyph: '!!', badge: '!!', text: 'text-brilliant', bg: 'bg-brilliant' },
  critical: { glyph: '!', badge: '!', text: 'text-critical', bg: 'bg-critical' },
  best: { glyph: '', badge: '★', text: 'text-accent', bg: 'bg-accent' },
  excellent: { glyph: '', badge: '', text: 'text-accent', bg: 'bg-accent' },
  good: { glyph: '', badge: '', text: 'text-ink', bg: 'bg-raised' },
  inaccuracy: { glyph: '?!', badge: '?!', text: 'text-inaccuracy', bg: 'bg-inaccuracy' },
  mistake: { glyph: '?', badge: '?', text: 'text-mistake', bg: 'bg-mistake' },
  blunder: { glyph: '??', badge: '??', text: 'text-danger', bg: 'bg-danger' },
};

/** Annotations manuelles, par code NAG du format PGN. */
export const NAG_STYLES: Readonly<Record<number, MarkStyle>> = {
  3: VERDICT_STYLES.brilliant,
  1: VERDICT_STYLES.critical,
  5: { glyph: '!?', badge: '!?', text: 'text-accent', bg: 'bg-accent' },
  6: VERDICT_STYLES.inaccuracy,
  2: VERDICT_STYLES.mistake,
  4: VERDICT_STYLES.blunder,
};
/** Ordre d'affichage, du meilleur au pire. */
export const QUALITY_NAGS = [3, 1, 5, 6, 2, 4] as const;

/** Une annotation manuelle prime sur le verdict du moteur. */
export function moveMark(nags: readonly number[], verdict: MoveVerdict | undefined): MarkStyle | undefined {
  const nag = nags.find((n) => NAG_STYLES[n]);
  return nag ? NAG_STYLES[nag] : verdict && VERDICT_STYLES[verdict.kind];
}

/** Verdict dont ce style est issu, undefined pour une annotation sans équivalent. */
export function markKind(mark: MarkStyle): MoveClass | undefined {
  return (Object.keys(VERDICT_STYLES) as MoveClass[]).find((kind) => VERDICT_STYLES[kind] === mark);
}
