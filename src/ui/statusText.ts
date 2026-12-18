import type { GameStatus } from '../domain/chess/position';
import { resultFromStatus } from '../domain/game/result';
import type { GameResult } from '../domain/game/result';
import { t } from '../i18n';

export function resultText(result: GameResult): string {
  if (result.winner === null) return `${t('draw')} : ${t(result.reason)}`;
  const winner = t(result.winner === 'white' ? 'whiteWins' : 'blackWins');
  return `${winner} : ${t(result.reason === 'resign' ? 'resignation' : result.reason)}`;
}

export function statusText(status: GameStatus): string {
  const result = resultFromStatus(status);
  if (result) return resultText(result);
  if (status.kind !== 'playing') return '';
  const turn = t(status.turn === 'white' ? 'whiteToMove' : 'blackToMove');
  return status.check ? `${turn} (${t('check')})` : turn;
}
