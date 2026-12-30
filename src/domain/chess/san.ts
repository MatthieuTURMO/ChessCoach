const FRENCH: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };

/** Les SAN sont stockées en anglais (norme PGN) et traduites seulement à l'affichage. */
export function localizeSan(san: string, locale: string): string {
  return locale === 'fr' ? san.replace(/[KQRBN]/g, (c) => FRENCH[c] ?? c) : san;
}

const ENGLISH = Object.fromEntries(Object.entries(FRENCH).map(([en, fr]) => [fr, en]));

/** Inverse de `localizeSan`, pour les coups saisis au clavier. */
export function englishSan(san: string, locale: string): string {
  return locale === 'fr' ? san.replace(/[RDTFC]/g, (c) => ENGLISH[c] ?? c) : san;
}
