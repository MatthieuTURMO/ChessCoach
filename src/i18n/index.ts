import { fr } from './fr';

export type MessageKey = keyof typeof fr;
export type Locale = 'fr';

// Pour ajouter une langue : créer en.ts typé Record<MessageKey, string>,
// l'ajouter ici et étendre Locale.
const messages: Record<Locale, Record<MessageKey, string>> = { fr };

export const locale: Locale = 'fr';
export const t = (key: MessageKey): string => messages[locale][key];
