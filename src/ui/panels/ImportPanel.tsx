import { useState } from 'react';
import { decodePgnFile } from '../../domain/pgn/decode';
import { importPgn } from '../../domain/pgn/importPgn';
import { t } from '../../i18n';
import { useGameStore } from '../../stores/gameStore';
import { saveImportedGames } from '../../stores/library';
import { Button } from '../components/Button';

export function ImportPanel({ onOpenBoard }: { onOpenBoard(): void }) {
  const openBoard = useGameStore((s) => s.openBoard);
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');

  const load = async (pgn: string) => {
    const { games, rejected, truncated } = importPgn(pgn);
    const notes = [
      rejected > 0 && t('importRejected', { count: rejected }),
      truncated > 0 && t('importTruncated', { count: truncated }),
    ].filter((note) => note !== false);
    const [first] = games;
    if (!first) {
      setMessage(t('importEmpty'));
      return;
    }
    if (games.length === 1 && notes.length === 0) {
      openBoard('import', first);
      onOpenBoard();
      return;
    }
    // Plusieurs parties, ou un problème à signaler : on reste ici avec le bilan.
    await saveImportedGames(games);
    setText('');
    setMessage([t('importMany', { count: games.length }), ...notes].join(' '));
  };

  return (
    <section className="space-y-3 rounded-xl border border-line bg-panel p-5">
      <div>
        <h2 className="font-semibold">{t('importPgn')}</h2>
        <p className="text-sm text-muted">{t('importHint')}</p>
      </div>
      <textarea
        aria-label={t('importPgn')}
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="1. e4 e5 2. Nf3 Nc6 …"
        className="w-full resize-y rounded-md border border-line bg-page p-2 font-mono text-xs"
      />
      <div className="flex gap-2">
        <Button variant="primary" disabled={!text.trim()} onClick={() => void load(text)}>
          {t('import')}
        </Button>
        <label className="cursor-pointer rounded-lg bg-raised px-3 py-2 text-sm hover:bg-accent/40 has-focus-visible:outline-2 has-focus-visible:outline-accent">
          {t('chooseFile')}
          <input
            type="file"
            accept=".pgn,application/x-chess-pgn,text/plain"
            className="sr-only"
            onChange={async (e) => {
              const input = e.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              await load(decodePgnFile(await file.arrayBuffer()));
              input.value = '';
            }}
          />
        </label>
      </div>
      <p role="status" className="text-sm text-muted">{message}</p>
    </section>
  );
}
