/** Réglages du rapport de partie. Les probabilités de gain vont de 0 à 100. */
export const REPORT = {
  /** Moteurs en parallèle : un quart des cœurs, pour que la machine reste disponible. */
  workers: { share: 0.25, max: 4 },
  moments: {
    /** Au moins cette probabilité de gain : la partie n'était pas perdue. */
    balanced: 45,
    /** Position nettement gagnante, puis gain laissé échapper. */
    winning: 75,
    escaped: 60,
    max: 5,
  },
  time: {
    /** Coup « trop rapide » : base / 120, entre ces bornes (en ms). */
    rushed: { share: 1 / 120, minMs: 500, maxMs: 5000 },
    /** Manque de temps : moins de cette part du temps initial. */
    troubleShare: 0.1,
    /** Longue réflexion : part du temps initial, et multiple de la médiane. */
    long: { share: 1 / 15, medianFactor: 3 },
    /** Position simple : les premiers choix du moteur se valent à ce point près. */
    simpleGap: 3,
  },
} as const;
