import { useEffect, useRef } from 'react';
import { turnOf } from '../../domain/chess/position';
import { t } from '../../i18n';
import { useGameStore } from '../../stores/gameStore';
import { NewGameForm } from '../components/NewGameForm';

interface Props {
  fen: string;
  onStarted?(): void;
  onClose(): void;
}

/** Nouvelle partie contre le robot depuis une position ; la partie ouverte reste enregistrée. */
export function PlayFromDialog({ fen, onStarted, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useGameStore((s) => s.start);
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={t('playFromHere')}
      className="m-auto w-full max-w-lg rounded-xl border border-line bg-panel p-5 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <h2 className="mb-4 text-lg font-semibold">{t('playFromHere')}</h2>
      <NewGameForm
        defaultColor={turnOf(fen)}
        onStart={(setup) => {
          start(setup, fen);
          onClose();
          onStarted?.();
        }}
      />
      <button type="button" onClick={onClose} className="mt-3 w-full text-sm text-muted hover:text-ink">
        {t('cancel')}
      </button>
    </dialog>
  );
}
