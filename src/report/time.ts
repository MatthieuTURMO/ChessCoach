import { REPORT } from '../config/report';
import type { MoveNode } from '../domain/tree/types';

export interface PgnTimeControl {
  baseMs: number;
  incrementMs: number;
}

/** « 180 » ou « 60+1 ». null par correspondance (« 1/86400 ») ou sans pendule. */
export function parseTimeControl(text: string | undefined): PgnTimeControl | null {
  const match = /^(\d+)(?:\+(\d+(?:\.\d+)?))?$/.exec(text?.trim() ?? '');
  if (!match || Number(match[1]) === 0) return null;
  return { baseMs: Number(match[1]) * 1000, incrementMs: Number(match[2] ?? 0) * 1000 };
}

export interface MoveTime {
  spentMs: number;
  /** Temps restant après le coup. */
  leftMs: number;
  rushed: boolean;
  /** Le joueur manquait déjà de temps avant de jouer. */
  trouble: boolean;
}

/**
 * Temps de chaque coup de `line` (racine comprise), aligné sur ses coups ; null
 * si une horloge manque.
 */
export function moveTimes(
  line: readonly MoveNode[],
  timeControl: string | undefined,
): (MoveTime | null)[] {
  const control = parseTimeControl(timeControl);
  const { share, minMs, maxMs } = REPORT.time.rushed;
  return line.slice(1).map((node, index) => {
    if (!control || node.clockMs === undefined) return null;
    const before = index < 2 ? control.baseMs : line[index - 1]?.clockMs;
    if (before === undefined) return null;
    const spentMs = Math.max(0, before + control.incrementMs - node.clockMs);
    const limit = Math.max(minMs, Math.min(maxMs, control.baseMs * share));
    return {
      spentMs,
      leftMs: node.clockMs,
      // Les tout premiers coups se jouent de mémoire.
      rushed: index >= 10 && spentMs <= limit,
      trouble: before < control.baseMs * REPORT.time.troubleShare,
    };
  });
}
