import { useState } from 'react';
import { LICHESS } from '../../config/lichess';
import { t } from '../../i18n';
import { sendGame } from '../../lichess/sendGame';
import type { SendResult } from '../../lichess/sendGame';
import { Button } from '../components/Button';

interface Props {
  pgn(): string;
  /** Aucun coup à envoyer. */
  disabled: boolean;
}

/** Envoi de la partie à Lichess, avec copie du PGN en dernier recours. */
export function LichessExport({ pgn, disabled }: Props) {
  const [state, setState] = useState<SendResult | { kind: 'idle' | 'sending' }>({ kind: 'idle' });
  const [copyFailed, setCopyFailed] = useState(false);

  const send = async () => {
    const tab = window.open('about:blank', '_blank');
    if (tab) {
      tab.document.title = t('lichessSending');
      tab.document.body.textContent = t('lichessSending');
    }
    setCopyFailed(false);
    setState({ kind: 'sending' });
    setState(await sendGame(pgn(), tab));
  };

  const copyAndOpen = async () => {
    try {
      await navigator.clipboard.writeText(pgn());
      setCopyFailed(false);
      window.open(LICHESS.paste, '_blank', 'noopener');
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <div data-testid="lichess" className="col-span-2 space-y-2 border-t border-line pt-3">
      <Button className="w-full" disabled={disabled || state.kind === 'sending'} onClick={() => void send()}>
        {t(state.kind === 'sending' ? 'lichessSending' : 'lichessSend')}
      </Button>
      <p className="text-xs text-muted">{t('lichessHint')}</p>
      <div role="status" className="space-y-2 empty:hidden">
        {state.kind === 'done' && (
          <p>
            {t('lichessDone')}{' '}
            <a href={state.url} target="_blank" rel="noopener noreferrer" className="text-variation underline">
              {t('lichessOpen')}
            </a>
          </p>
        )}
        {(state.kind === 'form' || state.kind === 'failed') && (
          <>
            <p>{t(state.kind === 'form' ? 'lichessForm' : 'lichessFailed')}</p>
            <Button className="w-full" onClick={() => void copyAndOpen()}>{t('lichessPaste')}</Button>
          </>
        )}
        {copyFailed && <p className="text-danger">{t('copyFailed')}</p>}
      </div>
    </div>
  );
}
