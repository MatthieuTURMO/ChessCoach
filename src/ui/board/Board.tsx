import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  checkedKingSquare, legalDests, needsPromotion, turnOf,
} from '../../domain/chess/position';
import type { Color, PromotionRole, SquareName } from '../../domain/chess/position';
import { PromotionDialog } from './PromotionDialog';

interface Props {
  fen: string;
  lastUci: string;
  orientation: Color;
  /** Camp que l'utilisateur peut déplacer, null si l'échiquier est verrouillé. */
  movable: Color | 'both' | null;
  onMove(uci: string): void;
}

const ROLE_LETTER: Record<PromotionRole, string> = {
  queen: 'q', rook: 'r', bishop: 'b', knight: 'n',
};

export function Board({ fen, lastUci, orientation, movable, onMove }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [pending, setPending] = useState<{ from: SquareName; to: SquareName } | null>(null);

  const config = useMemo<Config>(() => {
    const turn = turnOf(fen);
    const canMove = movable === 'both' || movable === turn;
    return {
      fen,
      orientation,
      turnColor: turn,
      check: checkedKingSquare(fen) !== null,
      lastMove: lastUci
        ? [lastUci.slice(0, 2) as SquareName, lastUci.slice(2, 4) as SquareName]
        : [],
      movable: {
        free: false,
        color: canMove ? turn : undefined,
        dests: canMove ? legalDests(fen) : new Map(),
        events: {
          after: (from, to) => {
            if (from === 'a0' || to === 'a0') return;
            if (needsPromotion(fen, from, to)) setPending({ from, to });
            else onMove(from + to);
          },
        },
      },
    };
  }, [fen, lastUci, orientation, movable, onMove]);

  useLayoutEffect(() => {
    api.current = Chessground(host.current!, {
      animation: { duration: 180 },
      premovable: { enabled: false },
      draggable: { showGhost: true },
    });
    return () => api.current?.destroy();
  }, []);

  useEffect(() => {
    setPending(null);
    api.current?.set(config);
  }, [config]);

  return (
    <div className="relative aspect-square w-full">
      <div ref={host} className="h-full w-full" data-testid="board" />
      {pending && (
        <PromotionDialog
          color={turnOf(fen)}
          onPick={(role) => onMove(pending.from + pending.to + ROLE_LETTER[role])}
          onCancel={() => {
            setPending(null);
            // Chessground a déjà déplacé le pion : on rétablit la position réelle.
            api.current?.set(config);
          }}
        />
      )}
    </div>
  );
}
