// Formules publiées par Lichess (précision d'un coup et d'une partie).

export function moveAccuracy(winLoss: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function deviation(values: readonly number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
}

/**
 * Précision d'un camp. `wins` : probabilité de gain des Blancs dans chaque
 * position, départ compris. `moves` : indice et perte de ses coups. Les moments
 * mouvementés pèsent plus lourd.
 */
export function gameAccuracy(
  wins: readonly number[],
  moves: readonly { index: number; winLoss: number }[],
): number | null {
  if (moves.length === 0) return null;
  const size = Math.max(2, Math.min(8, Math.floor((wins.length - 1) / 10)));
  const weightOf = (index: number) => {
    // Fenêtre glissante qui se termine après le coup, calée sur le début de partie.
    const start = Math.max(0, index + 2 - size);
    const spread = deviation(wins.slice(start, start + size));
    return Math.max(0.5, Math.min(12, spread));
  };
  let weighted = 0;
  let weights = 0;
  let inverse = 0;
  for (const { index, winLoss } of moves) {
    const accuracy = moveAccuracy(winLoss);
    const weight = weightOf(index);
    weighted += accuracy * weight;
    weights += weight;
    inverse += 1 / Math.max(1, accuracy);
  }
  return (weighted / weights + moves.length / inverse) / 2;
}
