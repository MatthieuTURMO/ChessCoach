import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  checkedKingSquare, legalDests, needsPromotion, turnOf,
} from '../../domain/chess/position';
import type { Color, PromotionRole, SquareName } from '../../domain/chess/position';
import type { Shape } from '../../domain/tree/types';
import type { EngineArrow } from '../../analysis/arrows';
import { PromotionDialog } from './PromotionDialog';

interface Props {
  fen: string;
  lastUci: string;
  orientation: Color;
  /** Camp que l'utilisateur peut déplacer, null si l'échiquier est verrouillé. */
  movable: Color | 'both' | null;
  /** Meilleurs coups du moteur, du premier au dernier choix. */
  arrows: readonly EngineArrow[];
  /** Flèches et cases dessinées par l'utilisateur sur ce coup. */
  shapes: readonly Shape[];
  /** null : dessin désactivé. */
  onDraw: ((shapes: Shape[]) => void) | null;
  onMove(uci: string): void;
}

const ROLE_LETTER: Record<PromotionRole, string> = {
  queen: 'q', rook: 'r', bishop: 'b', knight: 'n',
};

const ARROW_STYLES = [
  { brush: 'green', modifiers: { lineWidth: 12 } },
  { brush: 'blue', modifiers: { lineWidth: 8 } },
  { brush: 'yellow', modifiers: { lineWidth: 5 } },
];

const DRAW_COLORS: readonly string[] = ['green', 'red', 'yellow', 'blue'];

function toShape({ orig, dest, brush = 'green' }: DrawShape): Shape {
  const color = DRAW_COLORS.includes(brush) ? (brush as Shape['color']) : 'green';
  return { color, from: orig, to: dest ?? orig };
}

export function Board({ fen, lastUci, orientation, movable, arrows, shapes, onDraw, onMove }: Props) {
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
      // Sinon, cliquer une pièce pour jouer effacerait les dessins enregistrés.
      drawable: { eraseOnMovablePieceClick: false },
    });
    return () => api.current?.destroy();
  }, []);

  useEffect(() => {
    setPending(null);
    api.current?.set(config);
  }, [config]);

  // Séparé de la position : une évaluation qui arrive ne doit pas interrompre
  // un glisser-déposer ni fermer le choix de promotion.
  useEffect(() => {
    api.current?.setAutoShapes(
      arrows.map(({ from, to }, rank) => ({ orig: from, dest: to, ...ARROW_STYLES[rank] })),
    );
  }, [arrows, config]);

  useEffect(() => {
    api.current?.set({
      drawable: {
        enabled: onDraw !== null,
        onChange: (drawn) => onDraw?.(drawn.map(toShape)),
      },
    });
    api.current?.setShapes(
      shapes.map(({ from, to, color }) => ({
        orig: from as SquareName,
        dest: from === to ? undefined : (to as SquareName),
        brush: color,
      })),
    );
  }, [shapes, onDraw, config]);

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
