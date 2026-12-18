import { useEffect, useState } from 'react';
import type { Color } from '../../domain/chess/position';
import { formatClock, remainingMs } from '../../domain/clock/clock';
import type { Clock } from '../../domain/clock/clock';
import { t } from '../../i18n';

interface Props {
  name: string;
  color: Color;
  clock: Clock | null;
  /** Temps restant enregistré dans une partie importée. */
  leftMs?: number;
  thinking: boolean;
}

export function PlayerBar({ name, color, clock, leftMs, thinking }: Props) {
  return (
    <div className="flex h-11 items-center gap-2 text-sm">
      <span
        aria-label={t(color)}
        role="img"
        className={`size-3.5 rounded-full border border-muted ${color === 'white' ? 'bg-white' : 'bg-black'}`}
      />
      <span className="truncate font-medium">{name}</span>
      {thinking && <span className="text-muted">{t('thinking')}</span>}
      {leftMs !== undefined && (
        <time
          data-testid={`clock-${color}`}
          className="ml-auto rounded-md bg-raised px-3 py-1 text-base font-semibold tabular-nums"
        >
          {formatClock(leftMs)}
        </time>
      )}
      {clock && <ClockFace clock={clock} color={color} />}
    </div>
  );
}

function ClockFace({ clock, color }: { clock: Clock; color: Color }) {
  const running = clock.running === color;
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [running, clock]);

  // `now` peut dater d'avant le dernier coup : le temps écoulé ne doit pas être négatif.
  const ms = remainingMs(clock, color, Math.max(now, clock.since));
  return (
    <time
      data-testid={`clock-${color}`}
      className={`ml-auto rounded-md px-3 py-1 text-lg font-semibold tabular-nums ${
        running ? 'bg-accent text-on-accent' : 'bg-raised'
      } ${ms < 20_000 ? 'ring-2 ring-danger' : ''}`}
    >
      {formatClock(ms)}
    </time>
  );
}
