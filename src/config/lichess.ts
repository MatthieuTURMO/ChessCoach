/** Export d'une partie vers Lichess, seulement quand l'utilisateur le demande. */
export const LICHESS = {
  origin: 'https://lichess.org',
  importApi: 'https://lichess.org/api/import',
  /** Page qui reçoit le formulaire de secours. */
  importForm: 'https://lichess.org/import',
  /** Page où coller le PGN à la main. */
  paste: 'https://lichess.org/paste',
  /** Au-delà, on passe au formulaire. */
  timeoutMs: 15_000,
} as const;
