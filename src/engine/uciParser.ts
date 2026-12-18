import type { Score } from './score';

export interface EngineLine {
  depth: number;
  multipv: number;
  score: Score;
  nodes: number;
  pv: string[];
}

/** Renvoie null pour les lignes sans évaluation exploitable (bornes, currmove, texte). */
export function parseInfo(line: string): EngineLine | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info') return null;
  const numberAfter = (key: string): number | null => {
    const index = tokens.indexOf(key);
    const value = index < 0 ? NaN : Number(tokens[index + 1]);
    return Number.isFinite(value) ? value : null;
  };
  const pvIndex = tokens.indexOf('pv');
  const depth = numberAfter('depth');
  if (pvIndex < 0 || depth === null) return null;
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null;
  const cp = numberAfter('cp');
  const mate = numberAfter('mate');
  const score: Score | null =
    mate !== null ? { kind: 'mate', value: mate } : cp !== null ? { kind: 'cp', value: cp } : null;
  if (!score) return null;
  return {
    depth,
    multipv: numberAfter('multipv') ?? 1,
    score,
    nodes: numberAfter('nodes') ?? 0,
    pv: tokens.slice(pvIndex + 1),
  };
}

/** undefined : ce n'est pas une ligne bestmove. null : aucun coup légal. */
export function parseBestMove(line: string): string | null | undefined {
  const match = /^bestmove\s+(\S+)/.exec(line);
  if (!match) return undefined;
  return match[1] === '(none)' ? null : match[1]!;
}
