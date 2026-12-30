import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawBrush, DrawBrushes, DrawShape } from '@lichess-org/chessground/draw';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  checkedKingSquare, legalDests, needsPromotion, turnOf,
} from '../../domain/chess/position';
import type { Color, PromotionRole, SquareName } from '../../domain/chess/position';
import type { Shape } from '../../domain/tree/types';
import type { EngineArrow } from '../../analysis/arrows';
import { DRAWING, DRAWING_COLORS, DRAWING_KEYS, ENGINE_ARROWS } from '../../config/drawing';
import { watchKnightArrows } from './knightArrows';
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
  /** Pastille du verdict, posée sur la case d'arrivée du dernier coup. */
  badge?: MoveBadge | null;
}

export interface MoveBadge {
  square: SquareName;
  glyph: string;
  /** Classe de fond de la pastille. */
  bg: string;
  label: string;
}

const ROLE_LETTER: Record<PromotionRole, string> = {
  queen: 'q', rook: 'r', bishop: 'b', knight: 'n',
};

/**
 * Pinceaux que Chessground associe aux touches : aucune, Maj, Alt, Maj + Alt.
 * Leur nom est imposé et ne dit rien de la couleur : voir DRAWING_KEYS.
 */
const KEY_BRUSHES = ['green', 'red', 'blue', 'yellow'] as const;

const drawingBrush = (rank: number): DrawBrush => ({
  key: `drawing${rank}`,
  color: DRAWING_COLORS[DRAWING_KEYS[rank]!],
  ...DRAWING,
});

const engineBrush = (rank: number) => `engine${rank}`;

const BRUSHES: DrawBrushes = {
  green: drawingBrush(0),
  red: drawingBrush(1),
  blue: drawingBrush(2),
  yellow: drawingBrush(3),
  ...Object.fromEntries(
    ENGINE_ARROWS.map((style, rank) => [engineBrush(rank), { key: engineBrush(rank), ...style }]),
  ),
};

/** Coin haut-droit de la case, en pourcentage de l'échiquier. */
function cornerOf(square: SquareName, orientation: Color) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 7 - rank : rank;
  return { left: (col + 1) * 12.5, top: row * 12.5, right: col === 7, top0: row === 0 };
}

function toShape({ orig, dest, brush }: DrawShape): Shape {
  const color = DRAWING_KEYS[KEY_BRUSHES.findIndex((name) => name === brush)] ?? DRAWING_KEYS[0]!;
  return { color, from: orig, to: dest ?? orig };
}

export function Board({ fen, lastUci, orientation, movable, arrows, shapes, onDraw, onMove, badge }: Props) {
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
    const unwatch = watchKnightArrows(host.current!);
    api.current = Chessground(host.current!, {
      animation: {
        enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches,
        duration: 180,
      },
      premovable: { enabled: false },
      draggable: { showGhost: true },
      // Sinon, cliquer une pièce pour jouer effacerait les dessins enregistrés.
      drawable: { eraseOnMovablePieceClick: false, brushes: BRUSHES },
    });
    return () => {
      unwatch();
      api.current?.destroy();
    };
  }, []);

  useEffect(() => {
    setPending(null);
    api.current?.set(config);
  }, [config]);

  // Séparé de la position : une évaluation qui arrive ne doit pas interrompre
  // un glisser-déposer ni fermer le choix de promotion.
  useEffect(() => {
    api.current?.setAutoShapes(
      arrows.map(({ from, to }, rank) => ({ orig: from, dest: to, brush: engineBrush(rank) })),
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
        brush: KEY_BRUSHES[DRAWING_KEYS.indexOf(color)],
      })),
    );
  }, [shapes, onDraw, config]);

  return (
    <div className="@container relative aspect-square w-full">
      <div ref={host} className="h-full w-full" data-testid="board" />
      {/* La clé rejoue l'apparition à chaque coup. */}
      {badge && <Badge key={fen} badge={badge} orientation={orientation} />}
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

function Badge({ badge, orientation }: { badge: MoveBadge; orientation: Color }) {
  const corner = cornerOf(badge.square, orientation);
  // Déborde de la case comme une étiquette, sauf au bord de l'échiquier.
  const x = corner.right ? '-100%' : '-55%';
  const y = corner.top0 ? '0' : '-45%';
  return (
    <span
      role="img"
      aria-label={badge.label}
      title={badge.label}
      style={{ left: `${corner.left}%`, top: `${corner.top}%`, translate: `${x} ${y}` }}
      className="pointer-events-none absolute z-10"
    >
      <span
        className={`move-badge flex size-[5cqw] items-center justify-center rounded-full font-bold leading-none text-[2.6cqw] text-on-accent shadow-md ring-2 ring-black/25 ${badge.bg}`}
      >
        {badge.glyph}
      </span>
    </span>
  );
}
