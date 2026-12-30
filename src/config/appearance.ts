/** Couleurs des cases. Les coordonnées y sont écrites en sombre : garder la case foncée assez claire. */
export const BOARD_THEMES = {
  brown: { light: '#f0d9b5', dark: '#b58863' },
  blue: { light: '#dee3e6', dark: '#8ca2ad' },
  green: { light: '#ffffdd', dark: '#86a666' },
  purple: { light: '#e8e0f0', dark: '#a48bc0' },
  grey: { light: '#dcdcdc', dark: '#a0a0a0' },
} as const;

export const COORDINATES_COLOR = '#1b1a18';

/** Dossier de `public/pieces/` ; null pour le jeu fourni avec Chessground. */
export const PIECE_SETS = {
  cburnett: { name: 'Cburnett', folder: null },
  merida: { name: 'Merida', folder: 'merida' },
  chessnut: { name: 'Chessnut', folder: 'chessnut' },
  rhosgfx: { name: 'RhosGFX', folder: 'rhosgfx' },
} as const;

export type BoardTheme = keyof typeof BOARD_THEMES;
export type PieceSet = keyof typeof PIECE_SETS;
