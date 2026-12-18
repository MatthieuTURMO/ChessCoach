import type { GameStatus } from '../domain/chess/position';
import { t } from '../i18n';

export function statusText(status: GameStatus): string {
  switch (status.kind) {
    case 'checkmate':
      return t(status.winner === 'white' ? 'whiteWins' : 'blackWins');
    case 'draw':
      return t(status.reason);
    case 'playing': {
      const turn = t(status.turn === 'white' ? 'whiteToMove' : 'blackToMove');
      return status.check ? `${turn} (${t('check')})` : turn;
    }
  }
}
