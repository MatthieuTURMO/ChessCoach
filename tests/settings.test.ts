import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOARD_THEMES, COORDINATES_COLOR, PIECE_SETS } from '../src/config/appearance';
import type { PieceSet } from '../src/config/appearance';
import { DEFAULT_SETTINGS, parseSettings } from '../src/stores/settingsStore';
import { pieceCss } from '../src/ui/appearance';

describe('réglages mémorisés', () => {
  it('relit des réglages enregistrés', () => {
    const saved = {
      theme: 'light', board: 'blue', pieces: 'merida', coordinates: false, showBar: false, bestMoves: 3,
    };
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved);
  });

  it('remplace seulement les valeurs inconnues', () => {
    expect(parseSettings('{"theme":"light","board":"toString","bestMoves":9,"autre":1}')).toEqual({
      ...DEFAULT_SETTINGS, theme: 'light',
    });
  });

  it.each([null, '', '{', 'null', '3', '[]'])('revient aux valeurs par défaut pour %j', (text) => {
    expect(parseSettings(text)).toEqual(DEFAULT_SETTINGS);
  });
});

it.each(Object.keys(PIECE_SETS) as PieceSet[])('a les douze images du jeu %s', (set) => {
  const files = [...pieceCss(set, 'public/').matchAll(/url\("(.+?)"\)/g)].map((match) => match[1]!);
  expect(files).toHaveLength(PIECE_SETS[set].folder ? 12 : 0);
  expect(files.filter((file) => !existsSync(file))).toEqual([]);
});

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe('contrastes (WCAG AA, 4,5:1)', () => {
  const css = readFileSync('src/index.css', 'utf8');
  it.each([':root {', ":root[data-theme='light'] {"])('textes lisibles avec %s', (selector) => {
    const block = css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)));
    const colors = Object.fromEntries([...block.matchAll(/--([\w-]+): (#\w{6});/g)].map((m) => [m[1], m[2]!]));
    const texts = [
      'ink', 'muted', 'accent', 'variation', 'danger', 'brilliant', 'critical', 'inaccuracy', 'mistake',
    ];
    const pairs = texts.flatMap((text) => ['page', 'panel', 'raised'].map((back) => [text, back]));
    pairs.push(...texts.slice(2).map((back) => ['on-accent', back]));
    const weak = pairs.filter(([a, b]) => contrast(colors[a!]!, colors[b!]!) < 4.5);
    expect(weak).toEqual([]);
  });

  it.each(Object.entries(BOARD_THEMES))('coordonnées lisibles sur l’échiquier %s', (_, { light, dark }) => {
    expect(contrast(COORDINATES_COLOR, light)).toBeGreaterThan(4.5);
    expect(contrast(COORDINATES_COLOR, dark)).toBeGreaterThan(4.5);
  });
});
