const FRENCH: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };

/** Les SAN sont stockées en anglais (norme PGN) et traduites seulement à l'affichage. */
export function localizeSan(san: string, locale: string): string {
  return locale === 'fr' ? san.replace(/[KQRBN]/g, (c) => FRENCH[c] ?? c) : san;
}
