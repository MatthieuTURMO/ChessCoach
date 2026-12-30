import { useState } from 'react';
import { locale, t } from '../../i18n';
import type { AccuracyHistory, AccuracyPoint } from '../../progress/progress';

const WIDTH = 600;
const HEIGHT = 180;
const PAD = { left: 40, right: 16, top: 12, bottom: 24 };

const dayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });

/** Courbe de la précision moyenne, avec les mêmes chiffres en tableau. */
export function AccuracyChart({ history: { unit, points } }: { history: AccuracyHistory }) {
  const [active, setActive] = useState<number | null>(null);
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return <p className="text-muted">{t('accuracyNone')}</p>;

  const period = ({ start }: AccuracyPoint) =>
    unit === 'month' ? monthFormat.format(start) : t('weekOf', { date: dayFormat.format(start) });
  const describe = (point: AccuracyPoint) =>
    t('accuracyPoint', {
      period: period(point), accuracy: Math.round(point.accuracy), count: point.games,
    });

  // L'échelle part de la dizaine sous le minimum : les écarts réels sont faibles.
  const low = Math.min(90, Math.floor(Math.min(...points.map((p) => p.accuracy)) / 10) * 10);
  const x = ({ start }: AccuracyPoint) =>
    first === last
      ? (PAD.left + WIDTH - PAD.right) / 2
      : PAD.left + ((start - first.start) / (last.start - first.start)) * (WIDTH - PAD.left - PAD.right);
  const y = (value: number) =>
    HEIGHT - PAD.bottom - ((value - low) / (100 - low)) * (HEIGHT - PAD.top - PAD.bottom);
  const shown = points[active ?? points.length - 1] ?? last;

  const follow = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    const gaps = points.map((point) => Math.abs(x(point) - at));
    setActive(gaps.indexOf(Math.min(...gaps)));
  };

  return (
    <div data-testid="accuracy-chart">
      <p className="tabular-nums">{describe(shown)}</p>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full"
        aria-hidden
        onPointerMove={follow}
        onPointerDown={follow}
        onPointerLeave={() => setActive(null)}
      >
        {[low, (low + 100) / 2, 100].map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-line" />
            <text x={PAD.left - 6} y={y(tick) + 4} textAnchor="end" className="fill-muted text-xs">
              {tick} %
            </text>
          </g>
        ))}
        <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-muted" />
        <polyline
          points={points.map((point) => `${x(point)},${y(point.accuracy)}`).join(' ')}
          className="fill-none stroke-accent"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {points.map((point) => (
          <circle
            key={point.start}
            cx={x(point)}
            cy={y(point.accuracy)}
            r={point === shown ? 6 : 4}
            className="fill-accent stroke-panel"
            strokeWidth={2}
          />
        ))}
        {[first, last].slice(0, first === last ? 1 : 2).map((point, index) => (
          <text
            key={point.start}
            x={x(point)}
            y={HEIGHT - 6}
            textAnchor={first === last ? 'middle' : index === 0 ? 'start' : 'end'}
            className="fill-muted text-xs"
          >
            {unit === 'month' ? monthFormat.format(point.start) : dayFormat.format(point.start)}
          </text>
        ))}
      </svg>
      <details className="mt-1">
        <summary className="cursor-pointer text-muted">{t('showTable')}</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead>
            <tr className="text-muted">
              <th className="text-left font-medium">{t('period')}</th>
              <th className="text-right font-medium">{t('accuracy')}</th>
              <th className="text-right font-medium">{t('games')}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.start}>
                <th className="text-left font-normal">{period(point)}</th>
                <td className="text-right">{Math.round(point.accuracy)} %</td>
                <td className="text-right">{point.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
