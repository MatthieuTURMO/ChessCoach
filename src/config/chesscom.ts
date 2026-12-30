export const CHESSCOM = {
  api: 'https://api.chess.com/pub',
  /** Pause entre deux requêtes, jamais envoyées en parallèle. */
  gapMs: 300,
  /** Attentes avant chaque nouvel essai (limite de débit, serveur ou réseau). */
  retryMs: [1000, 3000, 8000],
  /** Première synchronisation : on remonte les mois jusqu'à avoir autant de parties. */
  firstLoadGames: 30,
  firstLoadMonths: 6,
  /** Un mois terminé depuis ce délai ne change plus : il n'est plus téléchargé. */
  settledMs: 24 * 3600 * 1000,
  pageSize: 30,
  /** Parties analysées d'un coup par « Analyser mes dernières parties ». */
  batchSize: 10,
} as const;
