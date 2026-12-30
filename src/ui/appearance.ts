import { BOARD_THEMES, COORDINATES_COLOR, PIECE_SETS } from '../config/appearance';
import type { PieceSet } from '../config/appearance';
import type { Role } from '../domain/chess/position';
import { useSettingsStore } from '../stores/settingsStore';
import type { Settings } from '../stores/settingsStore';

const LETTERS: Record<Role, string> = {
  king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', pawn: 'P',
};

/** Images d'un jeu de pièces ; vide pour celui de Chessground, déjà chargé. */
export function pieceCss(set: PieceSet, base: string): string {
  const { folder } = PIECE_SETS[set];
  if (!folder) return '';
  return (['white', 'black'] as const)
    .flatMap((color) =>
      Object.entries(LETTERS).map(
        ([role, letter]) =>
          `:root .cg-wrap piece.${role}.${color}{background-image:url("${base}pieces/${folder}/${color[0]}${letter}.svg")}`,
      ),
    )
    .join('\n');
}

/** Applique les réglages d'affichage à la page, maintenant et à chaque changement. */
export function startAppearance(): void {
  const root = document.documentElement;
  const pieces = document.head.appendChild(document.createElement('style'));
  root.style.setProperty('--coordinates', COORDINATES_COLOR);
  const apply = (settings: Settings) => {
    root.dataset.theme = settings.theme;
    root.dataset.coordinates = settings.coordinates ? 'on' : 'off';
    root.style.setProperty('--square-light', BOARD_THEMES[settings.board].light);
    root.style.setProperty('--square-dark', BOARD_THEMES[settings.board].dark);
    const css = pieceCss(settings.pieces, import.meta.env.BASE_URL);
    if (pieces.textContent !== css) pieces.textContent = css;
  };
  apply(useSettingsStore.getState());
  useSettingsStore.subscribe(apply);
}
