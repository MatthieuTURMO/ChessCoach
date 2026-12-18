import { useState } from 'react';
import { INITIAL_FEN, gameStatus } from '../../domain/chess/position';
import type { Color, Role } from '../../domain/chess/position';
import { buildFen, checkFen, possibleCastling } from '../../domain/chess/setup';
import type { FenProblem } from '../../domain/chess/setup';
import { createTree } from '../../domain/tree/tree';
import { t } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { useGameStore } from '../../stores/gameStore';
import { SetupBoard } from '../board/SetupBoard';
import type { SetupTool } from '../board/SetupBoard';
import { Button } from '../components/Button';
import { Choice } from '../components/Choice';
import { PlayFromDialog } from './PlayFromDialog';

const ROLES: readonly Role[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
const CASTLINGS = [
  ['K', 'white', 'O-O'],
  ['Q', 'white', 'O-O-O'],
  ['k', 'black', 'O-O'],
  ['q', 'black', 'O-O-O'],
] as const;
const PROBLEMS: Record<FenProblem, MessageKey> = {
  syntax: 'fenSyntax',
  kings: 'fenKings',
  oppositeCheck: 'fenOppositeCheck',
  pawns: 'fenPawns',
};

export function SetupScreen({ onOpenBoard }: { onOpenBoard(): void }) {
  const openBoard = useGameStore((s) => s.openBoard);
  const [fen, setFen] = useState(INITIAL_FEN);
  const [tool, setTool] = useState<SetupTool>('hand');
  const [playing, setPlaying] = useState(false);

  // Le texte de la FEN est la seule source ; le reste en est déduit.
  const [board = '', turnField, castling = ''] = fen.trim().split(/\s+/);
  const turn: Color = turnField === 'b' ? 'black' : 'white';
  const possible = possibleCastling(board);
  const check = checkFen(fen);
  const canPlay = check.ok && gameStatus([check.fen]).kind === 'playing';
  const update = (patch: { board?: string; turn?: Color; castling?: string }) =>
    setFen(buildFen({ board, turn, castling, ...patch }));

  const sameTool = (color: Color, role: Role) =>
    typeof tool === 'object' && tool.color === color && tool.role === role;
  const toolClass = (active: boolean) =>
    `relative aspect-square w-full max-w-12 rounded-lg ${active ? 'bg-accent' : 'bg-raised hover:bg-accent/40'}`;

  return (
    <main className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-6 p-4 lg:grid-cols-[min(calc(100dvh-7rem),40rem)_1fr]">
      <SetupBoard
        board={check.ok || check.problem !== 'syntax' ? board : '8/8/8/8/8/8/8/8'}
        tool={tool}
        onChange={(next) => update({ board: next })}
      />
      <section className="space-y-5 rounded-xl border border-line bg-panel p-5">
        <div>
          <h2 className="text-lg font-semibold">{t('setupBoard')}</h2>
          <p className="text-sm text-muted">{t('setupHint')}</p>
        </div>
        <div className="cg-wrap">
          {(['white', 'black'] as const).map((color) => (
            <div key={color} className="mb-2 grid grid-cols-6 gap-1.5">
              {ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  aria-label={`${t(role)}, ${t(color)}`}
                  aria-pressed={sameTool(color, role)}
                  onClick={() => setTool({ color, role })}
                  className={`promotion-choice ${toolClass(sameTool(color, role))}`}
                  dangerouslySetInnerHTML={{ __html: `<piece class="${role} ${color}"></piece>` }}
                />
              ))}
            </div>
          ))}
          <div className="grid grid-cols-2 gap-1.5">
            {(['hand', 'eraser'] as const).map((name) => (
              <Button
                key={name}
                aria-pressed={tool === name}
                variant={tool === name ? 'primary' : 'plain'}
                onClick={() => setTool(name)}
              >
                {t(name)}
              </Button>
            ))}
            <Button onClick={() => setFen(INITIAL_FEN)}>{t('initialPosition')}</Button>
            <Button onClick={() => update({ board: '8/8/8/8/8/8/8/8' })}>{t('clearBoard')}</Button>
          </div>
        </div>
        <Choice
          legend={t('turn')}
          value={turn}
          onChange={(next) => update({ turn: next })}
          options={[
            { value: 'white', label: t('white') },
            { value: 'black', label: t('black') },
          ]}
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t('castling')}</legend>
          <div className="grid grid-cols-2 gap-1.5 text-sm">
            {CASTLINGS.map(([right, color, label]) => (
              <label key={right} className="flex items-center gap-2 has-disabled:opacity-40">
                <input
                  type="checkbox"
                  disabled={!possible.includes(right)}
                  checked={possible.includes(right) && castling.includes(right)}
                  onChange={(e) =>
                    update({
                      castling: e.target.checked
                        ? castling + right
                        : castling.replace(right, ''),
                    })
                  }
                  className="size-4 accent-accent"
                />
                {t(color)} {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t('fen')}</span>
          <input
            value={fen}
            spellCheck={false}
            aria-invalid={!check.ok}
            onChange={(e) => setFen(e.target.value)}
            className="w-full rounded-md border border-line bg-page p-2 font-mono text-xs"
          />
        </label>
        <p role="status" className="min-h-5 text-sm text-danger">
          {!check.ok && t(PROBLEMS[check.problem])}
        </p>
        <div className="flex gap-2">
          <Button
            variant="primary"
            className="flex-1"
            disabled={!check.ok}
            onClick={() => {
              if (!check.ok) return;
              openBoard('free', createTree(check.fen));
              onOpenBoard();
            }}
          >
            {t('explore')}
          </Button>
          <Button className="flex-1" disabled={!canPlay} onClick={() => setPlaying(true)}>
            {t('playFromHere')}
          </Button>
        </div>
      </section>
      {playing && check.ok && (
        <PlayFromDialog fen={check.fen} onStarted={onOpenBoard} onClose={() => setPlaying(false)} />
      )}
    </main>
  );
}
