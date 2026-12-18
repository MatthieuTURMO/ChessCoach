import { useEffect, useRef } from 'react';
import { soundBetween } from '../audio/moveSound';
import type { Shown } from '../audio/moveSound';
import type { MoveNode } from '../domain/tree/types';
import type { Preview } from '../stores/previewStore';
import { useSoundStore } from '../stores/soundStore';

/** Joue le son de chaque coup qui apparaît : le mien, celui du robot ou en avançant. */
export function useMoveSounds(session: string, node: MoveNode, preview: Preview | null) {
  const last = useRef<Shown | null>(null);
  const { id, parentId, san } = node;
  const line = preview?.line;
  const index = preview?.index;
  const previewSan = preview?.moves[preview.index]?.san;

  useEffect(() => useSoundStore.getState().preload(), []);

  useEffect(() => {
    const now: Shown = {
      session, nodeId: id, parentId, san,
      preview:
        line !== undefined && index !== undefined && previewSan !== undefined
          ? { line, index, san: previewSan }
          : null,
    };
    const sound = soundBetween(last.current, now);
    last.current = now;
    if (sound) useSoundStore.getState().play(sound);
  }, [session, id, parentId, san, line, index, previewSan]);
}
