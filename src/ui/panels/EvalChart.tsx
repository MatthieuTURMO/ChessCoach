import { useState } from 'react';
import type { MoveNode, NodeId } from '../../domain/tree/types';
import { t } from '../../i18n';
import { whiteWins } from '../../report/report';
import type { GameReport } from '../../report/report';
import { moveLabel } from '../format';

/** Fautes marquées sur la courbe. Couleurs fixes, comme le fond ; la taille double la couleur. */
const DOTS = {
  mistake: { fill: '#f0a04b', size: 7 },
  blunder: { fill: '#f0827a', size: 9 },
} as const;

interface Props {
  report: GameReport;
  /** Partie jouée, départ compris. */
  line: readonly MoveNode[];
  /** Position de la partie affichée, ou celle d'où part la variante affichée. */
  currentId: NodeId;
  onSelect(id: NodeId): void;
}

/** Chances de gain des Blancs au fil de la partie, avec les couleurs de la barre d'évaluation. */
export function EvalChart({ report, line, currentId, onSelect }: Props) {
  const [hovered, setHovered] = useState<number | null>(null);
  const wins = whiteWins(report);
  const last = wins.length - 1;
  const current = Math.max(0, line.findIndex(({ id }) => id === currentId));
  const x = (index: number) => (100 * index) / last;
  const describe = (index: number) => {
    const white = Math.round(wins[index]!);
    const move = index === 0 ? t('gameStart') : moveLabel(line[index]!);
    return t('evalChartValue', { move, white, black: 100 - white });
  };
  const curve = wins.map((win, index) => `${x(index)},${100 - win}`).join(' ');
  const select = (index: number) => onSelect(line[index]!.id);

  return (
    <div data-testid="eval-chart">
      <div className="relative h-28 rounded bg-[#3a3835]">
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full rounded">
          <polygon points={`0,100 ${curve} 100,100`} fill="#f2f0ec" />
          <line x1="0" x2="100" y1="50" y2="50" stroke="#8a857c" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          {[...new Set([current, hovered ?? current])].map((index) => (
            <line
              key={index}
              x1={x(index)} x2={x(index)} y1="0" y2="100"
              stroke={index === current ? '#4f8f3a' : '#8a857c'}
              strokeWidth={index === current ? 2 : 1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {report.moves.map(({ kind }, index) => {
          if (kind !== 'mistake' && kind !== 'blunder') return null;
          const { fill, size } = DOTS[kind];
          return (
            <span
              key={index}
              aria-hidden
              className="absolute -translate-1/2 rounded-full ring-2 ring-[#3a3835]"
              style={{ left: `${x(index + 1)}%`, top: `${100 - wins[index + 1]!}%`, width: size, height: size, background: fill }}
            />
          );
        })}
        {/* Le curseur natif apporte le clic, le glissement, le clavier et l'annonce vocale. */}
        <input
          type="range"
          min={0}
          max={last}
          value={current}
          aria-label={t('evalChart')}
          aria-valuetext={describe(current)}
          onChange={(e) => select(Number(e.target.value))}
          // Depuis une variante, cliquer la position d'où elle part ne change pas la valeur.
          onClick={(e) => select(Number(e.currentTarget.value))}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const index = Math.round((last * (e.clientX - box.left)) / box.width);
            setHovered(Math.max(0, Math.min(last, index)));
          }}
          onPointerLeave={() => setHovered(null)}
          className="eval-chart-range absolute inset-0 size-full cursor-pointer"
        />
      </div>
      <p className="mt-1.5 font-medium tabular-nums">{describe(hovered ?? current)}</p>
      <p className="text-xs text-muted">{t('evalChartHint')}</p>
    </div>
  );
}
