import { useState } from 'react';
import { playTyped } from '../../domain/chess/typedMove';
import { locale, t } from '../../i18n';

export const MOVE_INPUT_ID = 'move-input';

interface Props {
  fen: string;
  /** Faux pendant le tour du robot : le champ reste là pour garder le focus. */
  canPlay: boolean;
  onPlay(uci: string): void;
}

/** Joue sans souris. Visible seulement quand le champ a le focus (Tab ou M). */
export function MoveInput({ fen, canPlay, onPlay }: Props) {
  const [text, setText] = useState('');
  const [illegal, setIllegal] = useState(false);
  return (
    <form
      className="sr-only text-sm focus-within:not-sr-only"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canPlay || !text.trim()) return;
        const move = playTyped(fen, text, locale);
        setIllegal(!move);
        if (!move) return;
        setText('');
        onPlay(move.uci);
      }}
    >
      <label className="flex flex-wrap items-center gap-2">
        {t('moveInput')}
        <input
          id={MOVE_INPUT_ID}
          value={text}
          readOnly={!canPlay}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={t('moveInputPlaceholder')}
          aria-invalid={illegal}
          onChange={(e) => {
            setText(e.target.value);
            setIllegal(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
          className="min-w-32 flex-1 rounded-md border border-line bg-page px-2 py-1.5"
        />
      </label>
      {illegal && <p role="alert" className="mt-1 text-danger">{t('moveInputIllegal')}</p>}
    </form>
  );
}
