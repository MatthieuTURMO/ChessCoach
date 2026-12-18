import type { TimeControl } from '../domain/clock/clock';

const minutes = (n: number) => n * 60_000;

export const TIME_CONTROLS: readonly { label: string; control: TimeControl }[] = [
  { label: '5+0', control: { initialMs: minutes(5), incrementMs: 0 } },
  { label: '10+0', control: { initialMs: minutes(10), incrementMs: 0 } },
  { label: '15+10', control: { initialMs: minutes(15), incrementMs: 10_000 } },
];
