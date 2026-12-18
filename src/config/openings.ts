export const OPENINGS = {
  /** Suites de la base affichées avant « Afficher plus ». */
  continuations: 4,
  /** Demi-coups lus pour reconnaître l'ouverture d'une partie importée. */
  scanPlies: 40,
  /** Statistiques facultatives des parties de maîtres (Lichess). */
  masters: {
    url: 'https://explorer.lichess.org/masters',
    moves: 6,
    /** Attente avant une requête, pour ne rien envoyer en naviguant vite. */
    delayMs: 400,
  },
} as const;
