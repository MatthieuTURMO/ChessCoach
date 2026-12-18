import { fr } from './fr';

export type MessageKey = keyof typeof fr;
export type Locale = 'fr';

// Pour ajouter une langue : créer en.ts typé Record<MessageKey, string>,
// l'ajouter ici et étendre Locale.
const messages: Record<Locale, Record<MessageKey, string>> = { fr };

export const locale: Locale = 'fr';

const plural = new Intl.PluralRules(locale);

/**
 * `{nom}` dans un message est remplacé par `params.nom`,
 * et `{nom|coup|coups}` par le singulier ou le pluriel selon ce nombre.
 */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  return messages[locale][key].replace(
    /\{(\w+)(?:\|([^|}]*)\|([^|}]*))?\}/g,
    (match, name: string, one?: string, other?: string) => {
      const value = params[name];
      if (value === undefined) return match;
      if (one === undefined || other === undefined) return String(value);
      return plural.select(Number(value)) === 'one' ? one : other;
    },
  );
}
