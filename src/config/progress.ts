/** Réglages de la page « Ma progression ». */
export const PROGRESS = {
  /** Au-delà de cette durée, la précision est regroupée par mois et non plus par semaine. */
  maxWeeks: 26,
  /** Ouvertures affichées, de la plus jouée à la moins jouée. */
  openings: 8,
  /** Erreur récurrente : au moins ce nombre de parties, et cette part des parties de la cadence. */
  recurring: { minGames: 3, minShare: 0.2, max: 5 },
  /** Durée estimée d'une partie contre le robot (temps initial + 40 incréments), en ms. */
  pace: { bulletBelowMs: 3 * 60_000, blitzBelowMs: 10 * 60_000, moves: 40 },
} as const;
