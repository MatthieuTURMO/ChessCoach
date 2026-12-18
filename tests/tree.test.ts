import { describe, expect, it } from 'vitest';
import { notationRows } from '../src/domain/tree/notation';
import type { LineToken } from '../src/domain/tree/notation';
import {
  addMove, createTree, deleteFrom, gameLine, getNode, lastGameAncestor, lineEnd, pathTo,
  promoteToMainline, promoteVariation, setComment, siblingOf,
} from '../src/domain/tree/tree';
import type { GameTree, MoveOrigin, NodeId } from '../src/domain/tree/types';

function play(tree: GameTree, from: NodeId, ucis: string, origin: MoveOrigin) {
  let id = from;
  for (const uci of ucis.split(' ')) {
    const result = addMove(tree, id, uci, origin);
    if (!result) throw new Error(`coup illégal ${uci}`);
    tree = result.tree;
    id = result.nodeId;
  }
  return { tree, id };
}
const sans = (tree: GameTree, id: NodeId) => pathTo(tree, id).slice(1).map((n) => n.san).join(' ');

/** Partie 1.e4 e5 2.Nf3 Nc6, variante 1…c5 2.Nf3 d6, sous-variante 2.Nc3. */
function sample() {
  const game = play(createTree(), 'root', 'e2e4 e7e5 g1f3 b8c6', 'game');
  const e4 = getNode(game.tree, 'root').children[0]!;
  const sicilian = play(game.tree, e4, 'c7c5 g1f3 d7d6', 'user');
  const c5 = getNode(sicilian.tree, e4).children[1]!;
  const closed = play(sicilian.tree, c5, 'b1c3', 'user');
  return { tree: closed.tree, e4, c5, gameEnd: game.id, sicilianEnd: sicilian.id, nc3: closed.id };
}

describe('arbre de coups', () => {
  it('crée des variantes imbriquées sans toucher à la partie', () => {
    const s = sample();
    expect(sans(s.tree, s.gameEnd)).toBe('e4 e5 Nf3 Nc6');
    expect(sans(s.tree, s.sicilianEnd)).toBe('e4 c5 Nf3 d6');
    expect(sans(s.tree, s.nc3)).toBe('e4 c5 Nc3');
    expect(gameLine(s.tree).at(-1)!.id).toBe(s.gameEnd);
    expect(lastGameAncestor(s.tree, s.nc3)).toBe(s.e4);
  });
  it('réutilise un coup existant et refuse un coup illégal', () => {
    const s = sample();
    expect(addMove(s.tree, s.e4, 'c7c5', 'user')).toEqual({
      tree: s.tree, nodeId: s.c5, created: false,
    });
    expect(addMove(s.tree, s.e4, 'e2e4', 'user')).toBeNull();
  });
  it('ne modifie pas l\'arbre d\'origine (base de l\'annulation)', () => {
    const { tree, id } = play(createTree(), 'root', 'e2e4', 'game');
    const before = structuredClone(tree);
    addMove(tree, id, 'e7e5', 'game');
    deleteFrom(tree, id);
    promoteToMainline(tree, id);
    expect(tree).toEqual(before);
  });
  it('promeut en ligne principale en gardant la partie originale', () => {
    const s = sample();
    const tree = promoteToMainline(s.tree, s.nc3);
    expect(lineEnd(tree, 'root')).toBe(s.nc3);
    expect(gameLine(tree).at(-1)!.id).toBe(s.gameEnd);
  });
  it('promeut d\'un seul cran, en commençant par la variante la plus profonde', () => {
    const s = sample();
    const once = promoteVariation(s.tree, s.nc3);
    expect(lineEnd(once, 'root')).toBe(s.gameEnd);
    expect(lineEnd(once, s.c5)).toBe(s.nc3);
    expect(lineEnd(promoteVariation(once, s.nc3), 'root')).toBe(s.nc3);
  });
  it('supprime une variante et toute sa descendance', () => {
    const s = sample();
    const tree = deleteFrom(s.tree, s.c5);
    expect(Object.keys(tree.nodes)).toHaveLength(5);
    expect(getNode(tree, s.e4).children).toHaveLength(1);
    expect(deleteFrom(tree, 'root')).toBe(tree);
  });
  it('ne réutilise jamais un identifiant supprimé', () => {
    const s = sample();
    const again = addMove(deleteFrom(s.tree, s.nc3), s.c5, 'b1c3', 'user')!;
    expect(again.nodeId).not.toBe(s.nc3);
  });
  it('passe d\'une variante à l\'autre en boucle', () => {
    const s = sample();
    const e5 = getNode(s.tree, s.e4).children[0]!;
    expect(siblingOf(s.tree, e5, 1)).toBe(s.c5);
    expect(siblingOf(s.tree, s.c5, 1)).toBe(e5);
    expect(siblingOf(s.tree, 'root', 1)).toBe('root');
  });
});

describe('notation', () => {
  const text = (tree: GameTree, tokens: LineToken[]): string =>
    tokens
      .map((t) => t.kind === 'move'
        ? `${t.label}${getNode(tree, t.id).san}`
        : `(${text(tree, t.tokens)})`)
      .join(' ');
  const render = (tree: GameTree) => notationRows(tree).map((r) => r.kind === 'moves'
    ? `${r.number} ${r.white ? getNode(tree, r.white).san : '…'} ${r.black ? getNode(tree, r.black).san : '…'}`
    : r.kind === 'comment'
      ? `{${getNode(tree, r.id).comment}}`
      : r.lines.map((l) => text(tree, l)).join(' | '));

  it('intercale les variantes imbriquées', () => {
    expect(render(sample().tree)).toEqual([
      '1 e4 e5', '1…c5 2.Nf3 (2.Nc3) 2…d6', '2 Nf3 Nc6',
    ]);
  });
  it('coupe la ligne quand la variante suit un coup blanc', () => {
    const { tree } = play(createTree(), 'root', 'e2e4 e7e5', 'game');
    expect(render(addMove(tree, 'root', 'd2d4', 'user')!.tree)).toEqual([
      '1 e4 …', '1.d4', '1 … e5',
    ]);
  });
  it('coupe la ligne après un commentaire', () => {
    const { tree, id } = play(createTree(), 'root', 'e2e4', 'game');
    const commented = setComment(play(tree, id, 'e7e5', 'game').tree, id, 'Au centre');
    expect(render(setComment(commented, 'root', 'Début'))).toEqual(['{Début}', '1 e4 …', '{Au centre}', '1 … e5']);
  });
  it('gère un départ aux Noirs', () => {
    const start = createTree('4k3/8/8/8/8/8/8/R3K3 b - - 0 30');
    expect(render(play(start, 'root', 'e8e7 a1a7', 'game').tree)).toEqual(['30 … Ke7', '31 Ra7+ …']);
  });
});
