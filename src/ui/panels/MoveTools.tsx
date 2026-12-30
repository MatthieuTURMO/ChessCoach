import { useMemo, useState } from 'react';
import { exportPgn, lineText, pgnFileName } from '../../domain/pgn/exportPgn';
import { gameLine, getNode, isOnMainline } from '../../domain/tree/tree';
import { t } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { useBoardStore } from '../../stores/boardStore';
import { canDelete, useGameStore } from '../../stores/gameStore';
import { Button } from '../components/Button';
import { useOpening } from '../useOpening';
import { NAG_STYLES, QUALITY_NAGS } from '../verdictStyles';
import { LichessExport } from './LichessExport';

interface Props {
  /** La partie peut continuer dans la position affichée. */
  canPlay: boolean;
  onPlayFrom(): void;
}

/** Édition du coup affiché et export. Un seul volet ouvert à la fois. */
export function MoveTools({ canPlay, onPlayFrom }: Props) {
  const board = useBoardStore();
  const { tree, currentId, kind } = board;
  const game = useGameStore((s) => s.game);
  const [message, setMessage] = useState<MessageKey | null>(null);
  const node = getNode(tree, currentId);
  const isStart = node.parentId === null;
  const onMainline = isOnMainline(tree, currentId);
  const next = node.children.map((id) => getNode(tree, id));

  const opening = useOpening(useMemo(() => gameLine(tree), [tree]))?.opening;
  const pgn = () => exportPgn(tree, opening);

  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => setMessage('copied'),
      () => setMessage('copyFailed'),
    );
  };

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([pgn()], { type: 'application/x-chess-pgn' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = pgnFileName(tree);
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="shrink-0 border-t border-line text-sm">
      <details name="tools" className="group border-b border-line">
        <summary className="cursor-pointer px-4 py-2 font-medium">
          {t(isStart ? 'editStart' : 'editMove')}
        </summary>
        <div className="space-y-3 overflow-y-auto lg:max-h-48 px-4 pb-3">
          {!isStart && (
            <div role="group" aria-label={t('annotation')} className="flex gap-1">
              {QUALITY_NAGS.map((nag) => {
                const active = node.nags.includes(nag);
                const style = NAG_STYLES[nag]!;
                return (
                  <button
                    key={nag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => board.annotate(currentId, nag)}
                    className={`flex-1 rounded-md py-1 font-bold ${
                      active ? 'bg-accent text-on-accent' : `bg-raised ${style.text}`
                    }`}
                  >
                    {style.glyph}
                  </button>
                );
              })}
            </div>
          )}
          <label className="block">
            <span className="sr-only">{t('comment')}</span>
            <textarea
              rows={2}
              value={node.comment ?? ''}
              placeholder={t('commentPlaceholder')}
              onChange={(e) => board.comment(currentId, e.target.value)}
              className="w-full resize-y rounded-md border border-line bg-page p-2"
            />
          </label>
          <p className="text-xs text-muted">{t('drawHint')}</p>
          {!isStart && (
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={onMainline} onClick={() => board.promote(currentId)}>
                {t('promoteVariation')}
              </Button>
              <Button disabled={onMainline} onClick={() => board.makeMainline(currentId)}>
                {t('makeMainline')}
              </Button>
              <Button
                disabled={next.length === 0 || !next.every((n) => canDelete(game, kind, n))}
                onClick={() => board.removeAfter(currentId)}
              >
                {t('deleteAfter')}
              </Button>
              <Button
                variant="danger"
                disabled={!canDelete(game, kind, node)}
                onClick={() => board.remove(currentId)}
              >
                {t('deleteMove')}
              </Button>
            </div>
          )}
        </div>
      </details>
      <details name="tools" onToggle={() => setMessage(null)}>
        <summary className="cursor-pointer px-4 py-2 font-medium">{t('positionTools')}</summary>
        <div className="grid grid-cols-2 gap-2 overflow-y-auto px-4 pb-3 lg:max-h-64">
          <Button variant="primary" className="col-span-2" disabled={!canPlay} onClick={onPlayFrom}>
            {t('playFromHere')}
          </Button>
          <Button onClick={() => copy(pgn())}>{t('copyPgn')}</Button>
          <Button onClick={download}>{t('downloadPgn')}</Button>
          <Button onClick={() => copy(node.fen)}>{t('copyFen')}</Button>
          <Button disabled={isStart} onClick={() => copy(lineText(tree, currentId))}>
            {t('copyLine')}
          </Button>
          <p role="status" className="col-span-2 text-xs text-muted">{message && t(message)}</p>
          <LichessExport
            key={board.session.id}
            pgn={pgn}
            disabled={getNode(tree, tree.rootId).children.length === 0}
          />
        </div>
      </details>
    </div>
  );
}
