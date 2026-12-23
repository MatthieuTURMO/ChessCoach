import type { Shape } from '../domain/tree/types';

/**
 * Dessins au clic droit. Épaisseur en 64es de case (la pointe suit). L'opacité,
 * de 0 à 1, s'ajoute à celle que Chessground applique à tous les dessins (0,6).
 */
export const DRAWING = { lineWidth: 6, opacity: 0.8 };

export const DRAWING_COLORS: Record<Shape['color'], string> = {
  yellow: '#f08c00',
  red: '#882020',
  blue: '#003088',
  green: '#15781B',
};

/** Couleur enregistrée selon les touches : aucune, Maj, Alt, Maj + Alt. */
export const DRAWING_KEYS: readonly Shape['color'][] = ['yellow', 'red', 'blue', 'green'];

/** Flèches des meilleurs coups du moteur, du premier au dernier choix. */
export const ENGINE_ARROWS = [
  { color: '#15781B', opacity: 1, lineWidth: 12 },
  { color: '#003088', opacity: 1, lineWidth: 8 },
  { color: '#e68f00', opacity: 1, lineWidth: 5 },
];
