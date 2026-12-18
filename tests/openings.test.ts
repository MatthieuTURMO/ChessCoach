import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { INITIAL_FEN, playSanOn, positionFromFen } from '../src/domain/chess/position';
import { importPgn } from '../src/domain/pgn/importPgn';
import { gameLine } from '../src/domain/tree/tree';
import { buildBook, continuations, recognize, sansOf } from '../src/openings/book';
import type { OpeningBook } from '../src/openings/book';
import { openingOfLine, openingOfPgn, ucisOf } from '../src/openings/game';
import { parseMasters } from '../src/openings/masters';
import { frenchOpeningName } from '../src/openings/names.fr';
import { parseInline, parseSheet, sheetFor } from '../src/openings/sheets';

const DATA = 'src/openings/data';
const IDEAS = 'src/openings/ideas';
const files = [...'abcde'].map((letter) => fs.readFileSync(`${DATA}/${letter}.tsv`, 'utf8'));
const sheets = fs
  .readdirSync(IDEAS)
  .map((file) => parseSheet(file.replace('.md', ''), fs.readFileSync(`${IDEAS}/${file}`, 'utf8')));
let book: OpeningBook;
beforeAll(async () => {
  book = await buildBook(files);
});

function fensOf(line: string): string[] {
  const pos = positionFromFen(INITIAL_FEN);
  return [INITIAL_FEN, ...sansOf(line).map((san) => playSanOn(pos, san)!.fen)];
}
const nameOf = (line: string) => recognize(book, fensOf(line)).opening?.name;

describe('reconnaissance', () => {
  it('donne le nom, la variante et le code ECO', () => {
    const { opening, lastKnown } = recognize(
      book,
      fensOf('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6'),
    );
    expect(opening).toMatchObject({ eco: 'B90', name: 'Sicilian Defense: Najdorf Variation' });
    expect(lastKnown).toBe(10);
  });

  it('reconnaît les transpositions', () => {
    expect(nameOf('1. c4 e6 2. Nc3 d5 3. d4')).toBe(nameOf('1. d4 d5 2. c4 e6 3. Nc3'));
    // La case de prise en passant diffère, pas l'ouverture.
    expect(nameOf('1. d4 e6 2. e4 d5')).toBe('French Defense');
    expect(nameOf('1. Nf3 d5 2. d4 Nf6 3. c4 e6')).toMatch(/^Queen's Gambit Declined/);
  });

  it('garde le dernier nom et signale la sortie de la théorie', () => {
    const line = gameLine(importPgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 h5 4. Nc3 *').games[0]!);
    const found = openingOfLine(book, line);
    expect(found.opening?.name).toBe('Italian Game');
    expect(found.known?.san).toBe('Bc4');
    expect(found.left?.san).toBe('h5');
  });

  it('ne sort pas de la théorie si la partie y revient par transposition', () => {
    const { lastKnown } = recognize(book, fensOf('1. e4 a6 2. d4 e6 3. Nf3 d5 4. e5 c5 5. c3 Nc6'));
    const known = fensOf('1. e4 a6 2. d4 e6 3. Nf3 d5 4. e5 c5 5. c3 Nc6').map(
      (fen) => recognize(book, [fen]).lastKnown === 0,
    );
    expect(lastKnown).toBe(known.lastIndexOf(true));
  });

  it('reste muet hors des positions connues', () => {
    const tree = importPgn('[FEN "8/8/8/4k3/8/4K3/4P3/8 w - - 0 1"]\n\n1. Kd3 *').games[0]!;
    expect(openingOfLine(book, gameLine(tree))).toEqual({ opening: null, known: null, left: null });
  });

  it('propose les suites connues, transpositions comprises', () => {
    const moves = continuations(book, fensOf('1. e4 c5').at(-1)!);
    expect(moves[0]).toMatchObject({ san: 'Nf3' });
    expect(moves.find(({ san }) => san === 'c3')?.opening?.name).toBe('Sicilian Defense: Alapin Variation');
    expect(new Set(moves.map(({ uci }) => uci)).size).toBe(moves.length);
    expect(continuations(book, '8/8/8/4k3/8/4K3/4P3/8 w - - 0 1')).toEqual([]);
  });

  it('propose le roque une seule fois', () => {
    const moves = continuations(book, fensOf('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6').at(-1)!);
    expect(moves.filter(({ san }) => san === 'O-O')).toHaveLength(1);
  });

  it('lit l’ouverture d’un PGN commenté', () => {
    const pgn = '[Event "x"]\n\n1. e4 {[%clk 0:03:00]} 1... c6 {[%clk 0:02:59]} 2. d4 d5 3. e5 1-0';
    expect(openingOfPgn(book, pgn, 40)?.name).toBe('Caro-Kann Defense: Advance Variation');
    expect(openingOfPgn(book, '', 40)).toBeNull();
  });
});

describe('noms français', () => {
  it.each([
    ['Sicilian Defense: Najdorf Variation', 'Défense sicilienne, variante Najdorf'],
    ['Ruy Lopez: Exchange Variation', 'Partie espagnole, variante d’échange'],
    ['Italian Game: Evans Gambit Declined', 'Partie italienne, gambit Evans refusé'],
    ["King's Gambit Accepted", 'Gambit du roi accepté'],
    ['Italian Game: Two Knights Defense, Fried Liver Attack', 'Partie italienne, défense des deux cavaliers, attaque Fegatello (foie frit)'],
    ["Queen's Gambit Declined: Semi-Tarrasch Defense, with e3", 'Gambit dame refusé, défense Semi-Tarrasch, avec e3'],
    ['Sicilian Defense: Accelerated Dragon', 'Défense sicilienne, dragon accéléré'],
  ])('%s', (english, french) => expect(frenchOpeningName(english)).toBe(french));

  it('traduit toutes les familles de la base', () => {
    const names = [...book.values()].flatMap(({ opening }) => opening?.name ?? []);
    const families = new Set(names.map((name) => frenchOpeningName(name).split(', ')[0]!));
    expect([...families].filter((name) => /\b(Opening|Game|Defense|Attack|Queen|King)\b/.test(name))).toEqual([]);
  });
});

describe('fiches', () => {
  it('couvrent une trentaine d’ouvertures avec des noms de la base', () => {
    expect(sheets.length).toBeGreaterThanOrEqual(30);
    const names = [...book.values()].flatMap(({ opening }) => opening?.name ?? []);
    for (const sheet of sheets) {
      for (const prefix of sheet.openings) {
        const used = names.some((name) => sheetFor([{ ...sheet, openings: [prefix] }], name));
        expect(used, `${sheet.id} : ${prefix}`).toBe(true);
      }
    }
  });

  it('sont retrouvées depuis leur ligne de référence', () => {
    for (const sheet of sheets) {
      const name = nameOf(sheet.line);
      expect(name && sheetFor(sheets, name)?.id, sheet.id).toBe(sheet.id);
    }
  });

  it('ne contiennent que des coups légaux et correctement notés', () => {
    for (const sheet of sheets) {
      const lines = sheet.sections
        .flatMap(({ items }) => items.flatMap(parseInline))
        .filter(({ kind }) => kind === 'moves')
        .map(({ text }) => text);
      for (const line of [sheet.line, ...lines]) {
        expect(ucisOf(line), `${sheet.id} : ${line}`).toHaveLength(sansOf(line).length);
        const pos = positionFromFen(INITIAL_FEN);
        for (const san of sansOf(line)) expect(playSanOn(pos, san)?.san, `${sheet.id} : ${line}`).toBe(san);
      }
    }
  });

  it('préfère la fiche la plus précise', () => {
    expect(sheetFor(sheets, 'Sicilian Defense: Najdorf Variation, English Attack')?.id).toBe('najdorf');
    expect(sheetFor(sheets, 'Sicilian Defense: Closed')?.id).toBe('sicilienne');
    expect(sheetFor(sheets, "Queen's Gambit Accepted: Central Variation")?.id).toBe('gambit-dame-accepte');
    expect(sheetFor(sheets, 'Grob Opening')).toBeNull();
  });

  it('lit un fichier écrit à la main', () => {
    const sheet = parseSheet('x', '---\r\ntitre: Test : essai\r\nouvertures: A | B: c\r\nligne: 1. e4\r\n---\r\n## Un\r\n- a\r\n  suite\r\n* b\r\n\r\nparagraphe\r\n\r\n## Vide\r\n');
    expect(sheet).toMatchObject({ title: 'Test : essai', openings: ['A', 'B: c'] });
    expect(sheet.sections).toEqual([{ title: 'Un', items: ['a suite', 'b', 'paragraphe'] }]);
    expect(() => parseSheet('x', 'rien')).toThrow(/en-tête/);
    expect(parseInline('**N** t `1. e4`')).toEqual([
      { kind: 'strong', text: 'N' }, { kind: 'text', text: ' t ' }, { kind: 'moves', text: '1. e4' },
    ]);
  });
});

describe('statistiques des maîtres', () => {
  it('convertit les nombres en pourcentages', () => {
    const stats = parseMasters({ white: 5, draws: 3, black: 2, moves: [{ san: 'c5', white: 5, draws: 3, black: 2 }, { san: 'x', white: 0 }] });
    expect(stats).toEqual({ games: 10, moves: [{ san: 'c5', games: 10, white: 50, draws: 30, black: 20 }] });
    expect(() => parseMasters({ error: 'x' })).toThrow();
  });
});
