import { useState } from 'react';
import { DEFAULT_LEVEL_ID, LEVELS, levelById } from '../../config/levels';
import { TIME_CONTROLS } from '../../config/timeControls';
import type { Color } from '../../domain/chess/position';
import { locale, t } from '../../i18n';
import { useGameStore } from '../../stores/gameStore';
import type { GameMode } from '../../stores/gameStore';
import { Button } from '../components/Button';
import { Choice } from '../components/Choice';

const NO_CLOCK = 'none';

export function Home({ onOpenBoard }: { onOpenBoard(): void }) {
  const start = useGameStore((s) => s.start);
  const openFreeBoard = useGameStore((s) => s.openFreeBoard);
  const ongoing = useGameStore((s) => s.game !== null && s.game.result === null);
  const [color, setColor] = useState<Color | 'random'>('white');
  const [levelId, setLevelId] = useState(DEFAULT_LEVEL_ID);
  const [mode, setMode] = useState<GameMode>('normal');
  const [clock, setClock] = useState(NO_CLOCK);
  const level = levelById(levelId);

  const play = () => {
    start({
      mode,
      levelId,
      playerColor: color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : color,
      timeControl: TIME_CONTROLS.find((c) => c.label === clock)?.control ?? null,
    });
    onOpenBoard();
  };

  return (
    <main className="mx-auto w-full max-w-xl space-y-5 p-4 sm:py-8">
      {ongoing && (
        <section className="flex items-center gap-4 rounded-xl border border-accent bg-panel p-5">
          <p className="text-sm text-muted">{t('resumeHint')}</p>
          <Button variant="primary" onClick={onOpenBoard} className="ml-auto">
            {t('resume')}
          </Button>
        </section>
      )}

      <section className="space-y-5 rounded-xl border border-line bg-panel p-5">
        <div>
          <h2 className="text-lg font-semibold">{t('newGame')}</h2>
          <p className="text-sm text-muted">{t('newGameHint')}</p>
        </div>
        <Choice
          legend={t('color')}
          value={color}
          onChange={setColor}
          options={[
            { value: 'white', label: t('white') },
            { value: 'random', label: t('random') },
            { value: 'black', label: t('black') },
          ]}
        />
        <label className="block">
          <span className="mb-1.5 flex justify-between text-sm">
            <span className="font-medium">{t('level')}</span>
            <output>{t('levelValue', { id: level.id, name: level.name[locale], elo: level.elo })}</output>
          </span>
          <input
            type="range"
            min={1}
            max={LEVELS.length}
            value={levelId}
            onChange={(e) => setLevelId(Number(e.target.value))}
            className="w-full accent-accent"
          />
          <span className="text-xs text-muted">{t('levelHint')}</span>
        </label>
        <div>
          <Choice
            legend={t('mode')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'normal', label: t('modeNormal') },
              { value: 'training', label: t('modeTraining') },
            ]}
          />
          <p className="mt-1.5 text-xs text-muted">
            {t(mode === 'normal' ? 'modeNormalHint' : 'modeTrainingHint')}
          </p>
        </div>
        <Choice
          legend={t('clock')}
          value={mode === 'training' ? NO_CLOCK : clock}
          disabled={mode === 'training'}
          onChange={setClock}
          options={[
            { value: NO_CLOCK, label: t('noClock') },
            ...TIME_CONTROLS.map(({ label }) => ({ value: label, label })),
          ]}
        />
        <Button variant="primary" onClick={play} className="w-full py-3 text-base">
          {t('play')}
        </Button>
      </section>

      <section className="flex items-center gap-4 rounded-xl border border-line bg-panel p-5">
        <div>
          <h2 className="font-semibold">{t('freeBoard')}</h2>
          <p className="text-sm text-muted">{t('freeBoardHint')}</p>
        </div>
        <Button
          className="ml-auto"
          onClick={() => {
            openFreeBoard();
            onOpenBoard();
          }}
        >
          {t('freeBoard')}
        </Button>
      </section>
    </main>
  );
}
