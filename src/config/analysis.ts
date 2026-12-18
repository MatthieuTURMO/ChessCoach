/** Réglages du moteur d'analyse. Une recherche s'arrête à la première limite atteinte. */
export const ANALYSIS = {
  /** Nombre de lignes calculées pour chaque position. */
  multiPv: 3,
  hashMb: 64,
  /** Position affichée : barre d'évaluation et meilleurs coups. */
  displayed: { depth: 18, movetimeMs: 8000 },
  /** Positions avant et après un coup à classer. */
  feedback: { depth: 16, movetimeMs: 4000 },
  /** En dessous, les évaluations provisoires varient trop pour être affichées. */
  minLiveDepth: 8,
  liveIntervalMs: 120,
} as const;

/** À changer avec le moteur ou multiPv : les analyses en cache sont alors refaites. */
export const ANALYSIS_ENGINE_ID = `sf19-lite-m${ANALYSIS.multiPv}`;
