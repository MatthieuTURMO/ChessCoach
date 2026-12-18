import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Piece } from '@lichess-org/chessground/types';
import { useEffect, useLayoutEffect, useRef } from 'react';

/** hand : déplacer les pièces. eraser : retirer. Sinon, la pièce à poser. */
export type SetupTool = 'hand' | 'eraser' | Piece;

interface Props {
  /** Placement des pièces (premier champ d'une FEN). */
  board: string;
  tool: SetupTool;
  onChange(board: string): void;
}

export function SetupBoard({ board, tool, onChange }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;

  useLayoutEffect(() => {
    const cg = Chessground(host.current!, {
      fen: '8/8/8/8/8/8/8/8',
      animation: { enabled: false },
      highlight: { lastMove: false },
      premovable: { enabled: false },
      drawable: { enabled: false },
      draggable: { deleteOnDropOff: true },
      movable: { free: true, color: 'both' },
      events: { change: () => changed.current(cg.getFen()) },
    });
    api.current = cg;
    return () => cg.destroy();
  }, []);

  useEffect(() => {
    if (api.current && api.current.getFen() !== board) api.current.set({ fen: board });
  }, [board]);

  useEffect(() => {
    const cg = api.current!;
    const moving = tool === 'hand';
    cg.selectSquare(null);
    cg.set({
      movable: { color: moving ? 'both' : undefined },
      draggable: { enabled: moving },
      events: {
        select: (key) => {
          if (tool === 'hand') return;
          cg.setPieces(new Map([[key, tool === 'eraser' ? undefined : tool]]));
          changed.current(cg.getFen());
        },
      },
    });
  }, [tool]);

  return <div ref={host} className="aspect-square w-full" data-testid="setup-board" />;
}
