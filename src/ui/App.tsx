import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { useChesscomStore } from '../stores/chesscomStore';
import { useSoundStore } from '../stores/soundStore';
import { startAutosave, useSaveStatus } from '../stores/library';
import { Button } from './components/Button';
import { BoardScreen } from './screens/BoardScreen';
import { ChesscomScreen } from './screens/ChesscomScreen';
import { Home } from './screens/Home';
import { ProgressScreen } from './screens/ProgressScreen';
import { SetupScreen } from './screens/SetupScreen';

export function App() {
  const [screen, setScreen] = useState<'home' | 'board' | 'setup' | 'chesscom' | 'progress'>('home');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const saveFailed = useSaveStatus((s) => s.failed);
  const { enabled: soundOn, toggle: toggleSound } = useSoundStore();
  const chesscomUser = useChesscomStore((s) => s.username);
  useEffect(startAutosave, []);
  const openBoard = () => setScreen('board');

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
        {screen === 'board' && chesscomUser && (
          <Button onClick={() => setScreen('chesscom')}>{t('chesscomShort')}</Button>
        )}
        {screen !== 'home' && <Button onClick={() => setScreen('home')}>{t('home')}</Button>}
        <Button onClick={toggleSound} aria-pressed={soundOn} aria-label={t('sounds')} title={t(soundOn ? 'soundsOn' : 'soundsOff')}>
          <span aria-hidden>{soundOn ? '🔊\uFE0E' : '🔇\uFE0E'}</span>
        </Button>
        <Button onClick={toggleTheme} aria-label={t('theme')} title={t('theme')}>
          <span aria-hidden>{theme === 'dark' ? '☀\uFE0E' : '☾'}</span>
        </Button>
      </header>
      {saveFailed && (
        <p role="alert" className="bg-danger/15 px-4 py-2 text-sm text-danger">{t('saveFailed')}</p>
      )}
      {screen === 'home' && (
        <Home
          onOpenBoard={openBoard}
          onOpenSetup={() => setScreen('setup')}
          onOpenChesscom={() => setScreen('chesscom')}
          onOpenProgress={() => setScreen('progress')}
        />
      )}
      {screen === 'chesscom' && <ChesscomScreen onOpenBoard={openBoard} />}
      {screen === 'progress' && <ProgressScreen />}
      {screen === 'board' && <BoardScreen />}
      {screen === 'setup' && <SetupScreen onOpenBoard={openBoard} />}
    </div>
  );
}
