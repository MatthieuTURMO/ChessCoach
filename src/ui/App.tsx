import { useState } from 'react';
import { t } from '../i18n';
import { Button } from './components/Button';
import { BoardScreen } from './screens/BoardScreen';
import { Home } from './screens/Home';

export function App() {
  const [screen, setScreen] = useState<'home' | 'board'>('home');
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
        {screen === 'board' && <Button onClick={() => setScreen('home')}>{t('home')}</Button>}
        <Button onClick={toggleTheme} aria-label={t('theme')} title={t('theme')}>
          <span aria-hidden>{theme === 'dark' ? '☀\uFE0E' : '☾'}</span>
        </Button>
      </header>
      {screen === 'home' ? <Home onOpenBoard={() => setScreen('board')} /> : <BoardScreen />}
    </div>
  );
}
