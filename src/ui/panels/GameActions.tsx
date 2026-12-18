import { useEffect, useState } from 'react';
import { turnOf } from '../../domain/chess/position';
import { gameLine, getNode } from '../../domain/tree/tree';
import { t } from '../../i18n';
import { useBoardStore } from '../../stores/boardStore';
import { canOfferDraw, useGameStore } from '../../stores/gameStore';
import { Button } from '../components/Button';

/** Actions liées à la partie en cours ; rien sur l'échiquier libre. */
export function GameActions({ playing }: { playing: boolean }) {
  const { game, botStatus, drawPending, undo, askBot, resign, offerDraw } = useGameStore();
  const { tree, currentId, goTo } = useBoardStore();
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [tree, game?.result]);

  if (!game) return null;
  if (game.result) return <p className="text-sm text-muted">{t('exploreAfter')}</p>;

  const node = getNode(tree, currentId);
  const botToMove = playing && turnOf(node.fen) !== game.playerColor;
  const liveId = gameLine(tree).at(-1)!.id;

  return (
    <div className="space-y-2">
      {botStatus === 'error' && (
        <p role="alert" className="flex items-center justify-between text-sm text-danger">
          {t('botError')}
          <Button onClick={askBot}>{t('retry')}</Button>
        </p>
      )}
      {game.mode === 'training' ? (
        <>
          {botToMove && botStatus === 'idle' && (
            <Button onClick={askBot} className="w-full">{t('askBot')}</Button>
          )}
          <Button onClick={undo} disabled={node.parentId === null} className="w-full">
            {t('undo')}
          </Button>
        </>
      ) : (
        <>
          {currentId !== liveId && (
            <Button variant="primary" onClick={() => goTo(liveId)} className="w-full">
              {t('backToLive')}
            </Button>
          )}
          {(drawPending || game.drawDeclinedPly !== null) && (
            <p role="status" className="text-sm text-muted">
              {t(drawPending ? 'drawPending' : 'drawDeclined')}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={offerDraw}
              disabled={drawPending || !canOfferDraw(game, tree)}
            >
              {t('offerDraw')}
            </Button>
            <Button
              className="flex-1"
              variant={confirming ? 'danger' : 'plain'}
              onClick={() => (confirming ? resign() : setConfirming(true))}
              onBlur={() => setConfirming(false)}
            >
              {t(confirming ? 'confirmResign' : 'resign')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
