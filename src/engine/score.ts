/** Évaluation du point de vue du camp au trait. `mate` négatif : il se fait mater. */
export type Score = { kind: 'cp'; value: number } | { kind: 'mate'; value: number };

const MATE_CP = 100_000;

/** Valeur unique pour comparer deux scores ; un mat rapide vaut plus qu'un mat lent. */
export function scoreToCp(score: Score): number {
  if (score.kind === 'cp') return score.value;
  return score.value > 0 ? MATE_CP - score.value : -MATE_CP - score.value;
}
