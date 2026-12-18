import { useMemo, useState } from 'react';
import { gameStatus } from '../domain/chess/position';
import { getNode, pathTo } from '../domain/tree/tree';
import { t } from '../i18n';
import { useBoardStore } from '../stores/boardStore';
import { Board } from './board/Board';
import { IconButton } from './components/IconButton';
import { MoveList } from './panels/MoveList';
import { statusText } from './statusText';
import { useBoardKeyboard } from './useBoardKeyboard';

export function App() {
  useBoardKeyboard();
  const store = useBoardStore();
  const { tree, currentId, orientation } = store;
  const node = getNode(tree, currentId);
  const status = useMemo(
    () => gameStatus(pathTo(tree, currentId).map((n) => n.fen)),
    [tree, currentId],
  );
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2">
        <h1 className="mr-auto text-lg font-semibold">
          <span aria-hidden>♞</span> ChessCoach
        </h1>
        <button type="button" onClick={store.reset} className="rounded-lg bg-raised px-3 py-1.5 text-sm hover:bg-accent/40">
          {t('newBoard')}
        </button>
        <button type="button" onClick={toggleTheme} aria-label={t('theme')} title={t('theme')} className="rounded-lg bg-raised px-3 py-1.5 text-sm hover:bg-accent/40">
          <span aria-hidden>{theme === 'dark' ? '☀\uFE0E' : '☾'}</span>
        </button>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 content-start justify-center gap-5 p-4 lg:grid-cols-[min(calc(100dvh-9rem),52rem)_minmax(19rem,26rem)]">
        <section>
          <Board fen={node.fen} lastUci={node.uci} orientation={orientation} onMove={store.playMove} />
          <p role="status" className="mt-3 flex items-center gap-2 text-sm">
            {statusText(status)}
            {node.origin === 'user' && (
              <span className="rounded bg-variation/20 px-2 py-0.5 text-xs text-variation">
                {t('inVariation')}
              </span>
            )}
          </p>
        </section>

        <aside className="flex h-[26rem] flex-col rounded-xl border border-line bg-panel lg:h-[min(calc(100dvh-9rem),52rem)]">
          <h2 className="border-b border-line px-4 py-2.5 text-sm font-semibold">{t('moves')}</h2>
          <MoveList tree={tree} currentId={currentId} onSelect={store.goTo} />
          <div className="mt-auto space-y-2 border-t border-line p-3">
            {node.origin === 'user' && (
              <button type="button" onClick={store.backToGame} className="w-full rounded-lg border border-variation/60 py-2 text-sm text-variation hover:bg-variation/10">
                {t('backToGame')}
              </button>
            )}
            <div className="flex gap-2">
              <IconButton label={t('start')} disabled={node.parentId === null} onClick={store.goToStart}>{'⏮\uFE0E'}</IconButton>
              <IconButton label={t('previous')} disabled={node.parentId === null} onClick={store.previous}>{'◀\uFE0E'}</IconButton>
              <IconButton label={t('next')} disabled={node.children.length === 0} onClick={store.next}>{'▶\uFE0E'}</IconButton>
              <IconButton label={t('end')} disabled={node.children.length === 0} onClick={store.goToEnd}>{'⏭\uFE0E'}</IconButton>
              <IconButton label={t('flip')} onClick={store.flip}>⇅</IconButton>
            </div>
            <p className="text-center text-xs text-muted">{t('keyboardHint')}</p>
          </div>
        </aside>
      </main>
    </div>
  );
}
