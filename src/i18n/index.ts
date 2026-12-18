import { fr } from './fr';

export type MessageKey = keyof typeof fr;
export type Locale = 'fr';

// Pour ajouter une langue : créer en.ts typé Record<MessageKey, string>,
// l'ajouter ici et étendre Locale.
const messages: Record<Locale, Record<MessageKey, string>> = { fr };

export const locale: Locale = 'fr';

/** `{nom}` dans un message est remplacé par `params.nom`. */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  return messages[locale][key].replace(/\{(\w+)\}/g, (match, name: string) =>
    String(params[name] ?? match),
  );
}
