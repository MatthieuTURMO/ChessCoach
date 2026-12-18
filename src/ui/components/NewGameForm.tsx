import { useState } from 'react';
import { DEFAULT_LEVEL_ID, LEVELS, levelById } from '../../config/levels';
import { TIME_CONTROLS } from '../../config/timeControls';
import type { Color } from '../../domain/chess/position';
import type { GameMode, GameSetup } from '../../domain/game/game';
import { locale, t } from '../../i18n';
import { Button } from './Button';
import { Choice } from './Choice';

const NO_CLOCK = 'none';

interface Props {
  defaultColor?: Color;
  onStart(setup: GameSetup): void;
}

export function NewGameForm({ defaultColor = 'white', onStart }: Props) {
  const [color, setColor] = useState<Color | 'random'>(defaultColor);
  const [levelId, setLevelId] = useState(DEFAULT_LEVEL_ID);
  const [mode, setMode] = useState<GameMode>('normal');
  const [clock, setClock] = useState(NO_CLOCK);
  const level = levelById(levelId);

  const play = () =>
    onStart({
      mode,
      levelId,
      playerColor: color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : color,
      timeControl: TIME_CONTROLS.find((c) => c.label === clock)?.control ?? null,
    });

  return (
    <div className="space-y-5">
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
          <output>
            {t('levelValue', { id: level.id, name: level.name[locale], elo: level.elo })}
          </output>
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
    </div>
  );
}
