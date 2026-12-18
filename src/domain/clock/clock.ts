import type { Color } from '../chess/position';

export interface TimeControl {
  initialMs: number;
  incrementMs: number;
}

/** Pendule sans minuterie : le temps restant se calcule à partir de l'heure fournie. */
export interface Clock {
  readonly control: TimeControl;
  readonly white: number;
  readonly black: number;
  readonly running: Color | null;
  readonly since: number;
}

const opposite = (color: Color): Color => (color === 'white' ? 'black' : 'white');

export function createClock(control: TimeControl): Clock {
  return { control, white: control.initialMs, black: control.initialMs, running: null, since: 0 };
}

export function remainingMs(clock: Clock, color: Color, now: number): number {
  const elapsed = clock.running === color ? now - clock.since : 0;
  return Math.max(0, clock[color] - elapsed);
}

/** Après un coup de `mover`. Le tout premier coup de la partie n'est pas décompté. */
export function pressClock(clock: Clock, mover: Color, now: number): Clock {
  const increment = clock.running === null ? 0 : clock.control.incrementMs;
  return {
    ...clock,
    [mover]: remainingMs(clock, mover, now) + increment,
    running: opposite(mover),
    since: now,
  };
}

export function stopClock(clock: Clock, now: number): Clock {
  return {
    ...clock,
    white: remainingMs(clock, 'white', now),
    black: remainingMs(clock, 'black', now),
    running: null,
  };
}

/** Pour la sauvegarde : fige les temps, mais retient quelle pendule tournait. */
export function freezeClock(clock: Clock, now: number): Clock {
  return { ...stopClock(clock, now), running: clock.running };
}

/** Le temps passé application fermée n'est pas décompté. */
export function thawClock(clock: Clock, now: number): Clock {
  return { ...clock, since: now };
}

/** Camp tombé à zéro, s'il y en a un. */
export function flaggedColor(clock: Clock, now: number): Color | null {
  return clock.running && remainingMs(clock, clock.running, now) <= 0 ? clock.running : null;
}

export function formatClock(ms: number): string {
  if (ms < 20_000) {
    const tenths = Math.ceil(ms / 100);
    return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')}.${tenths % 10}`;
  }
  const seconds = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}`
    : `${minutes}:${pad(seconds % 60)}`;
}
