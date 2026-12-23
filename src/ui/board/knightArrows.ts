export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Tracé en angle droit d'une flèche de cavalier, ou null pour tout autre trajet.
 * Unité : une case. Chessground arrête la flèche un peu avant le centre de la
 * case d'arrivée : on garde cette marge, mais dans l'axe de la dernière branche.
 */
export function knightPath({ x1, y1, x2, y2 }: Segment): string | null {
  const dx = Math.round(x2 - x1);
  const dy = Math.round(y2 - y1);
  if (Math.abs(dx * dy) !== 2) return null;
  const margin = Math.hypot(x1 + dx - x2, y1 + dy - y2);
  // La grande branche d'abord, comme on décrit le saut du cavalier.
  return Math.abs(dx) > Math.abs(dy)
    ? `M${x1},${y1} H${x1 + dx} V${y1 + dy - Math.sign(dy) * margin}`
    : `M${x1},${y1} V${y1 + dy} H${x1 + dx - Math.sign(dx) * margin}`;
}

const COPIED = ['stroke', 'stroke-width', 'stroke-linecap', 'marker-end', 'opacity'];

function bendKnightArrows(host: HTMLElement) {
  for (const line of host.querySelectorAll<SVGLineElement>('.cg-shapes line')) {
    const at = (name: string) => Number(line.getAttribute(name));
    const d = knightPath({ x1: at('x1'), y1: at('y1'), x2: at('x2'), y2: at('y2') });
    if (!d) continue;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const name of COPIED) path.setAttribute(name, line.getAttribute(name) ?? '');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-linejoin', 'round');
    line.replaceWith(path);
  }
}

/**
 * Chessground ne sait tracer que des flèches droites. On remplace celles des
 * cavaliers dès leur ajout, avant l'affichage, y compris pendant le dessin.
 * Renvoie la fonction d'arrêt.
 */
export function watchKnightArrows(host: HTMLElement): () => void {
  const observer = new MutationObserver(() => bendKnightArrows(host));
  observer.observe(host, { childList: true, subtree: true });
  return () => observer.disconnect();
}
