/**
 * Seuils de classification, en points de probabilité de gain perdus (0 à 100).
 * Imprécision, erreur et gaffe reprennent les seuils de Lichess.
 */
export const CLASSIFICATION = {
  excellent: 2,
  inaccuracy: 5,
  mistake: 10,
  blunder: 15,
  /** Coup critique : le deuxième choix du moteur perdrait au moins autant. */
  criticalGap: 15,
  brilliant: {
    /** Matériel net offert, en points (pion = 1). */
    minSacrifice: 2,
    /** Pas de sacrifice « brillant » dans une position déjà gagnée… */
    maxWinBefore: 90,
    /** …ni s'il laisse une position perdante. */
    minWinAfter: 50,
  },
} as const;
