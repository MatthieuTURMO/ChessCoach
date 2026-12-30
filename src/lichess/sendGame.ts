import { LICHESS } from '../config/lichess';
import { importGame } from './importGame';

export type SendResult =
  | { kind: 'done'; url: string }
  /** Formulaire envoyé dans l'onglet : Lichess ne permet pas d'en connaître le résultat. */
  | { kind: 'form' }
  | { kind: 'failed' };

/**
 * Envoie la partie par l'API, sinon par un formulaire dans `tab`. L'onglet doit être ouvert
 * dès le clic, avant tout appel réseau, sinon le navigateur le bloque ; null s'il l'a été.
 */
export async function sendGame(
  pgn: string,
  tab: Window | null,
  send: (pgn: string) => Promise<string> = importGame,
): Promise<SendResult> {
  // Lichess ne doit pas pouvoir agir sur la page de ChessCoach.
  if (tab) tab.opener = null;
  try {
    const url = await send(pgn);
    if (tab && !tab.closed) tab.location.replace(url);
    return { kind: 'done', url };
  } catch (error) {
    console.error('Import Lichess', error);
    if (!tab || tab.closed) return { kind: 'failed' };
    submitForm(tab.document, pgn);
    return { kind: 'form' };
  }
}

function submitForm(page: Document, pgn: string) {
  const form = page.createElement('form');
  form.method = 'post';
  form.action = LICHESS.importForm;
  form.hidden = true;
  const field = page.createElement('textarea');
  field.name = 'pgn';
  field.value = pgn;
  form.append(field);
  page.body.append(form);
  form.submit();
}
