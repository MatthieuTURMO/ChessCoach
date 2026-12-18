import { localizeSan } from '../domain/chess/san';
import type { MoveNode } from '../domain/tree/types';
import { locale } from '../i18n';

/** « 7. Cf3 » ou « 7… a5 ». */
export const moveLabel = ({ ply, san }: MoveNode) =>
  `${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '…'} ${localizeSan(san, locale)}`;

/** « 0,8 s », « 42 s » ou « 2 min 05 s ». */
export function formatSeconds(ms: number): string {
  const total = ms / 1000;
  if (total < 59.5) {
    return `${total.toLocaleString(locale, { maximumFractionDigits: total < 10 ? 1 : 0 })} s`;
  }
  const rounded = Math.round(total);
  return `${Math.floor(rounded / 60)} min ${String(rounded % 60).padStart(2, '0')} s`;
}

/** Cadence PGN : « 60+1 » devient « 1+1 », « 1/86400 » devient « 1 j ». */
export function formatTimeControl(text: string): string {
  const daily = /^1\/(\d+)$/.exec(text);
  if (daily) return `${Math.round(Number(daily[1]) / 86400)} j`;
  const match = /^(\d+)(?:\+(\d+))?$/.exec(text);
  if (!match) return text;
  const minutes = (Number(match[1]) / 60).toLocaleString(locale, { maximumFractionDigits: 1 });
  return `${minutes}+${match[2] ?? 0}`;
}
