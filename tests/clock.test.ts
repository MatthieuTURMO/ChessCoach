import { expect, it } from 'vitest';
import {
  createClock, flaggedColor, formatClock, pressClock, remainingMs, stopClock,
} from '../src/domain/clock/clock';
import { botAcceptsDraw, timeoutResult } from '../src/domain/game/result';

const control = { initialMs: 10_000, incrementMs: 2000 };

it('démarre après le premier coup, puis décompte et ajoute l’incrément', () => {
  let clock = createClock(control);
  expect(remainingMs(clock, 'white', 99_999)).toBe(10_000);
  clock = pressClock(clock, 'white', 1000);
  expect(clock.white).toBe(10_000);
  expect(remainingMs(clock, 'black', 4000)).toBe(7000);
  clock = pressClock(clock, 'black', 4000);
  expect(clock).toMatchObject({ black: 9000, running: 'white', since: 4000 });
  expect(flaggedColor(clock, 13_999)).toBeNull();
  expect(flaggedColor(clock, 14_000)).toBe('white');
  expect(remainingMs(stopClock(clock, 5000), 'white', 60_000)).toBe(9000);
});

it('formate le temps', () => {
  expect(formatClock(300_000)).toBe('5:00');
  expect(formatClock(59_001)).toBe('1:00');
  expect(formatClock(9_950)).toBe('0:10.0');
  expect(formatClock(0)).toBe('0:00.0');
  expect(formatClock(3_661_000)).toBe('1:01:01');
});

it('règle la chute au temps et la proposition de nulle', () => {
  const rookVsKing = '7k/8/6K1/8/8/8/8/R7 b - - 0 1';
  expect(timeoutResult(rookVsKing, 'black')).toEqual({ winner: 'white', reason: 'timeout' });
  expect(timeoutResult(rookVsKing, 'white')).toEqual({ winner: null, reason: 'timeoutDraw' });
  expect(botAcceptsDraw(0, 40)).toBe(true);
  expect(botAcceptsDraw(0, 10)).toBe(false);
  expect(botAcceptsDraw(150, 40)).toBe(false);
});
