import { useEffect, useRef } from 'react';
import { BOARD_THEMES, PIECE_SETS } from '../../config/appearance';
import type { BoardTheme, PieceSet } from '../../config/appearance';
import { t } from '../../i18n';
import { useOpeningStore } from '../../stores/openingStore';
import { updateSettings, useSettingsStore } from '../../stores/settingsStore';
import type { BestMovesCount } from '../../stores/settingsStore';
import { useSoundStore } from '../../stores/soundStore';
import { Board } from '../board/Board';
import { Button } from '../components/Button';
import { Choice } from '../components/Choice';
import { Select } from '../components/Select';

const PREVIEW_FEN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
const COUNTS = ['0', '1', '2', '3'] as const;
const NOTHING: readonly [] = [];
const ignore = () => {};

export function SettingsDialog({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const settings = useSettingsStore();
  const { enabled: soundOn, toggle: toggleSound } = useSoundStore();
  const { masters, setMasters } = useOpeningStore();
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="settings-title"
      className="m-auto w-full max-w-2xl rounded-xl border border-line bg-panel p-5 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <h2 id="settings-title" className="mb-4 text-lg font-semibold">{t('settings')}</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-4">
          <h3 className="font-semibold">{t('settingsAppearance')}</h3>
          <Choice
            legend={t('settingsTheme')}
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: 'dark', label: t('themeDark') },
              { value: 'light', label: t('themeLight') },
            ]}
          />
          <Select
            label={t('settingsBoard')}
            value={settings.board}
            onChange={(board) => updateSettings({ board: board as BoardTheme })}
          >
            {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((board) => (
              <option key={board} value={board}>{t(`board_${board}`)}</option>
            ))}
          </Select>
          <Select
            label={t('settingsPieces')}
            value={settings.pieces}
            onChange={(pieces) => updateSettings({ pieces: pieces as PieceSet })}
          >
            {Object.entries(PIECE_SETS).map(([set, { name }]) => (
              <option key={set} value={set}>{name}</option>
            ))}
          </Select>
          <Check
            label={t('settingsCoordinates')}
            checked={settings.coordinates}
            onChange={(coordinates) => updateSettings({ coordinates })}
          />
        </div>
        <div role="img" aria-label={t('settingsPreview')} className="mx-auto w-full max-w-72 self-center">
          <Board
            fen={PREVIEW_FEN}
            lastUci="f8c5"
            orientation="white"
            movable={null}
            arrows={NOTHING}
            shapes={NOTHING}
            onDraw={null}
            onMove={ignore}
          />
        </div>
        <div className="space-y-4">
          <h3 className="font-semibold">{t('analysis')}</h3>
          <Check
            label={t('evalBar')}
            checked={settings.showBar}
            onChange={(showBar) => updateSettings({ showBar })}
          />
          <Choice
            legend={t('bestMoves')}
            value={COUNTS[settings.bestMoves]}
            onChange={(count) => updateSettings({ bestMoves: Number(count) as BestMovesCount })}
            options={COUNTS.map((count) => ({
              value: count, label: count === '0' ? t('hidden') : count,
            }))}
          />
        </div>
        <div className="space-y-4">
          <h3 className="font-semibold">{t('settingsOther')}</h3>
          <Check label={t('sounds')} checked={soundOn} onChange={toggleSound} />
          <div>
            <Check label={t('masters')} checked={masters} onChange={setMasters} />
            <p className="mt-1 text-xs text-muted">{t('mastersHint')}</p>
          </div>
        </div>
      </div>
      <Button variant="primary" onClick={onClose} className="mt-6 w-full">{t('close')}</Button>
    </dialog>
  );
}

function Check({ label, checked, onChange }: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 shrink-0 accent-accent"
      />
      {label}
    </label>
  );
}
