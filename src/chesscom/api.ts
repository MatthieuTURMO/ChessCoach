import { CHESSCOM } from '../config/chesscom';

export type ChesscomProblem = 'notFound' | 'rateLimited' | 'network' | 'server';

export class ChesscomError extends Error {
  constructor(readonly problem: ChesscomProblem) {
    super(`Chess.com : ${problem}`);
  }
}

export interface ChesscomApi {
  archives(username: string, signal: AbortSignal): Promise<unknown>;
  month(username: string, month: string, signal: AbortSignal): Promise<unknown>;
}

type Sleep = (ms: number, signal: AbortSignal) => Promise<void>;

export const sleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });

/** Client de l'API publique : une requête à la fois, espacées, avec nouveaux essais. */
export function createChesscomApi(
  fetchFn: typeof fetch = (...args) => fetch(...args),
  wait: Sleep = sleep,
): ChesscomApi {
  let last: Promise<unknown> = Promise.resolve();

  async function request(path: string, signal: AbortSignal): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      const { problem, retryAfterMs, body } = await attemptOnce(path, signal);
      if (!problem) return body;
      const delay = CHESSCOM.retryMs[attempt];
      if (problem === 'notFound' || delay === undefined) throw new ChesscomError(problem);
      await wait(Math.max(delay, retryAfterMs), signal);
    }
  }

  async function attemptOnce(path: string, signal: AbortSignal) {
    const failed = (problem: ChesscomProblem, retryAfterMs = 0) =>
      ({ problem, retryAfterMs, body: null });
    try {
      // « no-cache » revalide auprès du serveur, sans retélécharger ce qui n'a pas changé.
      const response = await fetchFn(`${CHESSCOM.api}${path}`, {
        signal, cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer',
      });
      if (response.ok) return { problem: null, retryAfterMs: 0, body: (await response.json()) as unknown };
      if (response.status === 404 || response.status === 410) return failed('notFound');
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After'));
        return failed('rateLimited', Number.isFinite(seconds) ? Math.min(seconds, 60) * 1000 : 0);
      }
      return failed('server');
    } catch (error) {
      if (signal.aborted) throw error;
      return failed('network');
    }
  }

  /** Attend la fin de la requête précédente, puis la pause. */
  function enqueue(path: string, signal: AbortSignal): Promise<unknown> {
    const run = last.then(() => {
      signal.throwIfAborted();
      return request(path, signal);
    });
    last = run
      .catch(() => {})
      .then(() => wait(CHESSCOM.gapMs, new AbortController().signal));
    return run;
  }

  const playerPath = (username: string) => `/player/${encodeURIComponent(username.toLowerCase())}`;
  return {
    archives: (username, signal) => enqueue(`${playerPath(username)}/games/archives`, signal),
    month: (username, month, signal) => enqueue(`${playerPath(username)}/games/${month}`, signal),
  };
}
