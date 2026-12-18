import type { Chess } from 'chessops/chess';
import { INITIAL_FEN, playSanOn, playUci, legalDests, positionFromFen } from '../domain/chess/position';

/** Une ouverture de la base, avec son nom d'origine en anglais. */
export interface Opening {
  eco: string;
  name: string;
  /** Ligne de référence : « 1. e4 c5 2. Nf3 ». */
  line: string;
}

export interface BookPosition {
  opening: Opening | null;
  /** Sans nom propre : ouverture à laquelle la position appartient. */
  within: Opening | null;
  /** Nombre de lignes de la base qui passent par cette position. */
  lines: number;
}

export type OpeningBook = ReadonlyMap<string, BookPosition>;

/**
 * Identité d'une position pour la reconnaissance. La case de prise en passant
 * est ignorée : elle dépend de l'ordre des coups, pas de l'ouverture.
 */
export function bookKey(fen: string): string {
  return fen.split(' ', 3).join(' ');
}

interface TrieNode {
  pos: Chess;
  position: BookPosition;
  next: Map<string, TrieNode>;
}

/** Famille d'un nom : « Queen's Gambit Declined ». */
const familyOf = (name: string) => name.split(/[:,]/, 1)[0]!;

/** Coups d'un PGN sans variantes ni commentaires. */
export const sansOf = (line: string) =>
  line.split(/\s+/).filter((word) => word && !/^\d+\.+$/.test(word));

/** Construit la base à partir des fichiers TSV, en rendant la main avec `pause`. */
export async function buildBook(
  files: readonly string[],
  pause: () => Promise<void> = async () => {},
): Promise<OpeningBook> {
  const book = new Map<string, BookPosition>();
  const positionAt = (fen: string) => {
    const key = bookKey(fen);
    let position = book.get(key);
    if (!position) book.set(key, (position = { opening: null, within: null, lines: 0 }));
    return position;
  };
  const root: TrieNode = {
    pos: positionFromFen(INITIAL_FEN),
    position: positionAt(INITIAL_FEN),
    next: new Map(),
  };
  /** Pour chaque position, nombre de lignes par famille d'ouvertures. */
  const families = new Map<BookPosition, Map<string, number>>();
  const pass = (position: BookPosition, family: string) => {
    position.lines++;
    let counts = families.get(position);
    if (!counts) families.set(position, (counts = new Map()));
    counts.set(family, (counts.get(family) ?? 0) + 1);
  };
  const rows = files.flatMap((text) => text.split(/\r?\n/).slice(1).filter(Boolean));
  for (const [index, row] of rows.entries()) {
    if (index % 100 === 99) await pause();
    const [eco, name, line] = row.split('\t');
    if (!eco || !name || !line) throw new Error(`Ouverture illisible : ${row}`);
    const family = familyOf(name);
    let node = root;
    pass(node.position, family);
    for (const san of sansOf(line)) {
      let next = node.next.get(san);
      if (!next) {
        const pos = node.pos.clone() as Chess;
        const played = playSanOn(pos, san);
        if (!played) throw new Error(`Coup illégal dans la base : ${row}`);
        next = { pos, position: positionAt(played.fen), next: new Map() };
        node.next.set(san, next);
      }
      node = next;
      pass(node.position, family);
    }
    node.position.opening ??= { eco, name, line };
  }
  inheritNames(root, null, (position, { name }) => families.get(position)?.get(familyOf(name)) ?? 0);
  return book;
}

/**
 * Nomme les positions intermédiaires d'après les lignes qui y mènent. Si plusieurs
 * ordres de coups donnent des noms différents, la famille la plus documentée l'emporte.
 */
function inheritNames(
  node: TrieNode,
  above: Opening | null,
  weight: (position: BookPosition, opening: Opening) => number,
): void {
  const { position } = node;
  if (!position.opening && above) {
    const { within } = position;
    const gap = within ? weight(position, above) - weight(position, within) : 1;
    position.within = gap > 0 ? above : gap < 0 ? within : deeper(within, above);
  }
  const name = position.opening ?? above;
  for (const next of node.next.values()) inheritNames(next, name, weight);
}

/** L'ouverture dont la ligne de référence est la plus longue ; `a` en cas d'égalité. */
function deeper(a: Opening | null, b: Opening | null): Opening | null {
  if (!a || !b) return a ?? b;
  return sansOf(b.line).length > sansOf(a.line).length ? b : a;
}

export interface Recognition {
  /** Dernière ouverture nommée rencontrée. */
  opening: Opening | null;
  /** Indice de la dernière position connue, -1 si aucune ne l'est. */
  lastKnown: number;
}

/** `fens` : positions successives d'une ligne. Les transpositions sont reconnues. */
export function recognize(book: OpeningBook, fens: readonly string[]): Recognition {
  const result: Recognition = { opening: null, lastKnown: -1 };
  fens.forEach((fen, index) => {
    const position = book.get(bookKey(fen));
    if (!position) return;
    result.lastKnown = index;
    const { within } = position;
    const isSameFamily =
      within && result.opening && familyOf(within.name) === familyOf(result.opening.name);
    result.opening =
      position.opening ?? (isSameFamily ? deeper(result.opening, within) : (within ?? result.opening));
  });
  return result;
}

export interface Continuation {
  uci: string;
  san: string;
  fen: string;
  opening: Opening | null;
  lines: number;
}

/** Coups menant à une position de la base, du plus au moins documenté. */
export function continuations(book: OpeningBook, fen: string): Continuation[] {
  if (!book.has(bookKey(fen))) return [];
  const found: Continuation[] = [];
  for (const [from, targets] of legalDests(fen)) {
    for (const to of targets) {
      // Le roque apparaît aussi sous la forme « roi prend tour ».
      const played = playUci(fen, from + to);
      const position = played && book.get(bookKey(played.fen));
      if (!position || found.some(({ uci }) => uci === played.uci)) continue;
      found.push({ ...played, opening: position.opening, lines: position.lines });
    }
  }
  return found.sort((a, b) => b.lines - a.lines);
}
