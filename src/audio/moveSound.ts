import type { NodeId } from '../domain/tree/types';

/** Chaque nom est aussi celui du fichier dans `public/sounds/`. */
export const MOVE_SOUNDS = ['move', 'capture', 'promotion', 'check', 'checkmate'] as const;
export type MoveSound = (typeof MOVE_SOUNDS)[number];

/** Le son le plus important l'emporte : une prise qui fait échec sonne comme un échec. */
export function soundOf(san: string): MoveSound {
  if (san.includes('#')) return 'checkmate';
  if (san.includes('+')) return 'check';
  if (san.includes('=')) return 'promotion';
  return san.includes('x') ? 'capture' : 'move';
}

/** Ce que montre l'échiquier. */
export interface Shown {
  session: string;
  nodeId: NodeId;
  parentId: NodeId | null;
  san: string;
  /** Suite du moteur en aperçu. */
  preview: { line: string; index: number; san: string } | null;
}

/** Son à jouer en passant d'un affichage au suivant : seulement quand un coup est joué. */
export function soundBetween(before: Shown | null, now: Shown): MoveSound | null {
  if (!before || before.session !== now.session) return null;
  if (now.preview) {
    const { line, index, san } = now.preview;
    const isForward = before.preview?.line !== line || index > before.preview.index;
    return isForward ? soundOf(san) : null;
  }
  if (before.preview || now.parentId !== before.nodeId) return null;
  return soundOf(now.san);
}
