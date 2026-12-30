import { useEffect, useState } from 'react';
import type { Color, Role } from '../../domain/chess/position';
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
  /** Pièces adverses prises. */
  captured: readonly Role[];
  /** Avance matérielle en points ; rien n'est affiché si elle est nulle ou négative. */
  advantage: number;
}

export function PlayerBar({ name, color, clock, leftMs, thinking, captured, advantage }: Props) {
  return (
    <div className="flex h-11 items-center gap-2 text-sm">
      <span
        aria-label={t(color)}
        role="img"
        className={`size-3.5 rounded-full border border-muted ${color === 'white' ? 'bg-white' : 'bg-black'}`}
      />
      {/* À côté du nom, ou dessous quand la place manque : la hauteur ne change pas. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
        <span className="max-w-full truncate font-medium">{name}</span>
        {thinking && <span className="text-muted">{t('thinking')}</span>}
        <Captured color={color} roles={captured} advantage={advantage} />
      </div>
      {leftMs !== undefined && (
        <time
          data-testid={`clock-${color}`}
          className="rounded-md bg-raised px-3 py-1 text-base font-semibold tabular-nums"
        >
          {formatClock(leftMs)}
        </time>
      )}
      {clock && <ClockFace clock={clock} color={color} />}
    </div>
  );
}

function Captured({ color, roles, advantage }: { color: Color; roles: readonly Role[]; advantage: number }) {
  if (roles.length === 0 && advantage <= 0) return null;
  const victim = color === 'white' ? 'black' : 'white';
  const counts = [...new Set(roles)].map((role) => {
    const count = roles.filter((r) => r === role).length;
    return count > 1 ? `${t(role)} × ${count}` : t(role);
  });
  const label = [
    counts.length > 0 && t('capturedPieces', { list: counts.join(', ') }),
    advantage > 0 && t('materialLead', { points: advantage }),
  ].filter(Boolean).join(' · ');
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-testid={`captured-${color}`}
      className="flex items-center gap-1.5"
    >
      {roles.length > 0 && (
        // La classe cg-wrap réutilise les images de pièces de chessground ; le contenu est constant.
        <span
          className="cg-wrap captured"
          dangerouslySetInnerHTML={{ __html: roles.map((role) => `<piece class="${role} ${victim}"></piece>`).join('') }}
        />
      )}
      {advantage > 0 && <span className="text-xs font-semibold tabular-nums">+{advantage}</span>}
    </span>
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
      className={`rounded-md px-3 py-1 text-lg font-semibold tabular-nums ${
        running ? 'bg-accent text-on-accent' : 'bg-raised'
      } ${ms < 20_000 ? 'ring-2 ring-danger' : ''}`}
    >
      {formatClock(ms)}
    </time>
  );
}
