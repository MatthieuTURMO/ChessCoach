import { describe, expect, it } from 'vitest';
import { INITIAL_FEN } from '../src/domain/chess/position';
import { buildFen, checkFen, possibleCastling } from '../src/domain/chess/setup';
import { exportPgn, lineText, pgnFileName, treeResult } from '../src/domain/pgn/exportPgn';
import { importPgn } from '../src/domain/pgn/importPgn';
import {
  addMove, createTree, deleteAfter, gameLine, getNode, isOnMainline, lineEnd, promoteToMainline,
  setComment, toggleNag,
} from '../src/domain/tree/tree';
import { notationRows } from '../src/domain/tree/notation';
import type { GameTree } from '../src/domain/tree/types';

const ANNOTATED = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.01"]
[White "Alice"]
[Black "Bob \\"le fou\\""]
[Result "1-0"]
[TimeControl "180+2"]
[Link "https://www.chess.com/game/live/1"]

{Début de partie} 1. e4 {[%clk 0:03:00.9]} 1... e5 $1 {Classique [%cal Gg1f3,Rd8h4][%csl Ye5] [%clk 0:02:58]}
(1... c5 $5 {La sicilienne} 2. Nf3 (2. Nc3 Nc6 (2... d6)) 2... d6) 2. Nf3 $14 Nc6 3. Bb5 1-0
`;

const only = (pgn: string): GameTree => {
  const { games, rejected, truncated } = importPgn(pgn);
  expect([games.length, rejected, truncated]).toEqual([1, 0, 0]);
  return games[0]!;
};
const bySan = (tree: GameTree, san: string) =>
  Object.values(tree.nodes).filter((n) => n.san === san);

describe('import PGN', () => {
  const tree = only(ANNOTATED);

  it('lit la partie, les variantes imbriquées et les en-têtes', () => {
    expect(gameLine(tree).slice(1).map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    const c5 = bySan(tree, 'c5')[0]!;
    expect(c5.origin).toBe('user');
    expect(c5.children).toHaveLength(2);
    expect(getNode(tree, bySan(tree, 'Nc3')[0]!.id).children).toHaveLength(2);
    expect(tree.headers).toMatchObject({ Black: 'Bob "le fou"', Link: 'https://www.chess.com/game/live/1' });
  });
  it('sépare commentaires, horloges, dessins et annotations', () => {
    const e5 = bySan(tree, 'e5')[0]!;
    expect(e5).toMatchObject({ nags: [1], comment: 'Classique', clockMs: 178_000 });
    expect(e5.shapes).toEqual([
      { color: 'green', from: 'g1', to: 'f3' },
      { color: 'red', from: 'd8', to: 'h4' },
      { color: 'yellow', from: 'e5', to: 'e5' },
    ]);
    expect(bySan(tree, 'e4')[0]).toMatchObject({ clockMs: 180_900 });
    expect(bySan(tree, 'e4')[0]!.comment).toBeUndefined();
    expect(getNode(tree, 'root').comment).toBe('Début de partie');
  });
  it('lit un fichier de plusieurs parties et écarte les variantes de jeu', () => {
    const result = importPgn(`${ANNOTATED}\n[White "C"]\n[Variant "Chess960"]\n\n1. e4 *\n\n[White "D"]\n\n1. d4 d5 *\n`);
    expect(result.games.map((g) => g.headers['White'])).toEqual(['Alice', 'D']);
    expect(result.rejected).toBe(1);
  });
  it('coupe la ligne à un coup illégal et le signale', () => {
    const { games, truncated } = importPgn('1. e4 e5 2. Ke3 Nc6 *');
    expect(gameLine(games[0]!).slice(1).map((n) => n.san)).toEqual(['e4', 'e5']);
    expect(truncated).toBe(1);
  });
  it('refuse un texte qui n’est pas une partie', () => {
    expect(importPgn('bonjour à tous')).toMatchObject({ games: [], rejected: 1 });
    expect(importPgn('   ').games).toEqual([]);
  });
  it('gère roques, promotions et position de départ', () => {
    const fen = '4k3/P7/8/8/8/8/8/4K2R w K - 0 20';
    const start = only(`[FEN "${fen}"]\n[SetUp "1"]\n\n20. O-O Kd7 21. a8=N *`);
    expect(start.initialFen).toBe(fen);
    expect(gameLine(start).slice(1).map((n) => n.uci)).toEqual(['e1g1', 'e8d7', 'a7a8n']);
  });
});

describe('export PGN', () => {
  it('conserve tout à l’aller-retour', () => {
    const tree = only(ANNOTATED);
    const pgn = exportPgn(tree);
    const again = only(pgn);
    const strip = (t: GameTree) => notationRows(t).length + JSON.stringify(
      Object.values(t.nodes).map(({ san, comment, nags, shapes, clockMs, origin, ply }) =>
        ({ san, comment, nags, clockMs, origin, ply, shapes: shapes.map((s) => s.color + s.from + s.to).sort() })).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1),
    );
    expect(strip(again)).toBe(strip(tree));
    expect(exportPgn(again)).toBe(pgn);
    expect(pgn).toContain('[%clk 0:03:00.9]');
    expect(pgn.trimEnd().endsWith('1-0')).toBe(true);
  });
  it('écrit la position de départ et déduit le résultat d’un mat', () => {
    let { tree, nodeId } = addMove(createTree('7k/8/6K1/8/8/8/8/R7 w - - 0 1'), 'root', 'a1a8', 'game')!;
    expect(treeResult(tree)).toBe('1-0');
    tree = setComment(tree, nodeId, 'Mat } du couloir');
    const again = only(exportPgn(tree));
    expect(again.initialFen).toBe(tree.initialFen);
    expect(gameLine(again)).toHaveLength(2);
  });
  it('ajoute l’ouverture reconnue et garde le lien Chess.com', () => {
    const source = only('[ECO "A00"]\n[Link "https://www.chess.com/game/live/1"]\n\n1. e4 c5 *');
    const pgn = exportPgn(source, { eco: 'B20', name: 'Sicilian Defense' });
    expect(only(pgn).headers).toMatchObject({
      ECO: 'B20', Opening: 'Sicilian Defense', Link: 'https://www.chess.com/game/live/1',
    });
    expect(exportPgn(source, null)).toContain('[ECO "A00"]');
    expect(exportPgn(source)).not.toContain('[Opening');
  });
  it('copie une variante depuis son premier coup', () => {
    const tree = only(ANNOTATED);
    expect(lineText(tree, bySan(tree, 'c5')[0]!.id)).toBe('1... c5 2. Nf3 d6');
    expect(lineText(tree, bySan(tree, 'Nc3')[0]!.id)).toBe('2. Nc3 Nc6');
    expect(lineText(tree, gameLine(tree)[1]!.id)).toBe('1. e4 e5 2. Nf3 Nc6 3. Bb5');
    expect(lineText(tree, 'root')).toBe('');
  });
  it('propose un nom de fichier sûr', () => {
    expect(pgnFileName(only(ANNOTATED))).toBe('Alice-Bob_le_fou_-2026.12.01.pgn');
    expect(pgnFileName(createTree())).toBe('partie.pgn');
  });
});

describe('édition de l’arbre', () => {
  it('n’autorise qu’une annotation de qualité à la fois', () => {
    let { tree, nodeId } = addMove(createTree(), 'root', 'e2e4', 'game')!;
    tree = toggleNag(toggleNag(tree, nodeId, 14), nodeId, 1);
    tree = toggleNag(tree, nodeId, 4);
    expect(getNode(tree, nodeId).nags).toEqual([14, 4]);
    expect(getNode(toggleNag(tree, nodeId, 4), nodeId).nags).toEqual([14]);
  });
  it('supprime la suite d’un coup et repère la ligne principale', () => {
    const tree = only(ANNOTATED);
    const c5 = bySan(tree, 'c5')[0]!.id;
    expect(isOnMainline(tree, c5)).toBe(false);
    expect(isOnMainline(promoteToMainline(tree, c5), c5)).toBe(true);
    const cut = deleteAfter(tree, c5);
    expect(lineEnd(cut, c5)).toBe(c5);
    expect(gameLine(cut)).toHaveLength(6);
  });
});

describe('position construite', () => {
  it('explique pourquoi une FEN est refusée', () => {
    const problem = (fen: string) => {
      const check = checkFen(fen);
      return check.ok ? null : check.problem;
    };
    expect(checkFen(`  ${INITIAL_FEN} `)).toEqual({ ok: true, fen: INITIAL_FEN });
    expect(checkFen('4k3/8/8/8/8/8/8/4K3')).toMatchObject({ ok: true });
    expect(problem('')).toBe('syntax');
    expect(problem('pas une fen')).toBe('syntax');
    expect(problem('8/8/8/8/8/8/8/4K3 w - - 0 1')).toBe('kings');
    expect(problem('4k3/8/8/8/8/8/8/4RK2 w - - 0 1')).toBe('oppositeCheck');
    expect(problem('P3k3/8/8/8/8/8/8/4K3 w - - 0 1')).toBe('pawns');
  });
  it('ne garde que les roques possibles', () => {
    const board = 'r3k3/8/8/8/8/8/8/4K2R';
    expect(possibleCastling(board)).toBe('Kq');
    expect(buildFen({ board, turn: 'black', castling: 'KQkq' })).toBe(`${board} b Kq - 0 1`);
    expect(buildFen({ board, turn: 'white', castling: '' })).toBe(`${board} w - - 0 1`);
  });
});
