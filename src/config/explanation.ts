export const EXPLANATION = {
  /** Demi-coups de la ligne du moteur examinés : au-delà, elle devient peu fiable. */
  linePlies: 12,
  /** Un pion gagné doit le rester autant de demi-coups : il est souvent repris aussitôt. */
  pawnHoldPlies: 4,
  /** Raisons affichées au plus pour chaque coup comparé. */
  maxReasons: 2,
  /** Demi-coups proposés en aperçu et ajoutés comme variante. */
  previewPlies: 10,
  /** Profondeur minimale pour donner un indice sans attendre la fin du calcul. */
  hintDepth: 14,
} as const;
