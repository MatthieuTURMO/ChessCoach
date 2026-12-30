import { playSanOn, playUci, positionFromFen } from './position';
import type { PlayedMove } from './position';
import { englishSan } from './san';

/**
 * Coup saisi au clavier : « Cf3 », « Nf3 », « e2e4 » ou « 0-0 ». La lecture dans la langue
 * de l'interface l'emporte : en français, R est le roi. Renvoie null si le coup est illégal.
 */
export function playTyped(fen: string, text: string, locale: string): PlayedMove | null {
  const typed = text.trim();
  const san = typed.replace(/0/g, 'O');
  return (
    playUci(fen, typed.toLowerCase()) ??
    playSanOn(positionFromFen(fen), englishSan(san, locale)) ??
    playSanOn(positionFromFen(fen), san)
  );
}
