/** Réponses de l'API publique Chess.com : structure réelle, joueurs fictifs. */

interface Options {
  id: number;
  white?: string;
  black?: string;
  results?: [string, string];
  endTime?: number;
  timeClass?: string;
  timeControl?: string;
  rules?: string;
  eco?: string | null;
  moves?: string;
}

export function rawGame({
  id, white = 'MoiJoueur', black = 'adversaire', results = ['win', 'resigned'],
  endTime = 1_790_000_000, timeClass = 'blitz', timeControl = '180', rules = 'chess',
  eco = 'https://www.chess.com/openings/Sicilian-Defense-Open-2...Nc6-3.d4',
  moves = '1. e4 {[%clk 0:02:58.5]} 1... c5 {[%clk 0:02:59]}',
}: Options) {
  const score = results[0] === 'win' ? '1-0' : results[1] === 'win' ? '0-1' : '1/2-1/2';
  return {
    url: `https://www.chess.com/game/live/${id}`,
    pgn: [
      '[Event "Live Chess"]', '[Site "Chess.com"]', '[Date "2026.09.21"]', '[Round "-"]',
      `[White "${white}"]`, `[Black "${black}"]`, `[Result "${score}"]`,
      '[ECO "B20"]', '[WhiteElo "1200"]', '[BlackElo "1250"]',
      `[TimeControl "${timeControl}"]`, `[Link "https://www.chess.com/game/live/${id}"]`,
      '', `${moves} ${score}`,
    ].join('\n'),
    time_control: timeControl,
    end_time: endTime,
    rated: true,
    uuid: `uuid-${id}`,
    time_class: timeClass,
    rules,
    white: { rating: 1200, result: results[0], username: white },
    black: { rating: 1250, result: results[1], username: black },
    ...(eco && { eco }),
  };
}

export const archives = (...months: string[]) => ({
  archives: months.map((m) => `https://api.chess.com/pub/player/moijoueur/games/${m}`),
});
