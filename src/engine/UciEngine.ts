import { parseBestMove, parseInfo } from './uciParser';
import type { EngineLine } from './uciParser';

export interface EngineTransport {
  send(command: string): void;
  terminate(): void;
  onLine: (line: string) => void;
  onError: (error: Error) => void;
}

export interface EngineOptions {
  MultiPV?: number;
  'Skill Level'?: number;
  UCI_LimitStrength?: boolean;
  UCI_Elo?: number;
  Hash?: number;
}

export interface SearchLimits {
  depth?: number;
  movetimeMs?: number;
}

export interface SearchRequest {
  initialFen: string;
  /** Coups depuis initialFen : le moteur voit ainsi les répétitions. */
  moves: readonly string[];
  limits: SearchLimits;
  options?: EngineOptions;
  signal?: AbortSignal;
  onInfo?(line: EngineLine): void;
}

export interface SearchResult {
  bestMove: string | null;
  /** Dernière évaluation de chaque ligne, de la meilleure à la moins bonne. */
  lines: EngineLine[];
}

const HANDSHAKE_TIMEOUT_MS = 30_000;

/**
 * Pilote UCI. Les recherches passent une par une : une recherche annulée envoie
 * `stop` et attend son propre `bestmove` avant que la suivante ne démarre, donc
 * une réponse tardive ne peut jamais être attribuée à une autre position.
 */
export class UciEngine {
  readonly #transport: EngineTransport;
  readonly #applied = new Map<string, string>();
  #queue: Promise<unknown>;
  #listener: ((line: string) => void) | null = null;
  #rejectWaiter: ((error: Error) => void) | null = null;
  #failure: Error | null = null;

  constructor(transport: EngineTransport) {
    this.#transport = transport;
    transport.onLine = (line) => this.#listener?.(line);
    transport.onError = (error) => this.#fail(error);
    this.#queue = this.#handshake();
    this.#queue.catch(() => {});
  }

  get failed(): boolean {
    return this.#failure !== null;
  }

  search(request: SearchRequest): Promise<SearchResult> {
    return this.#enqueue(() => this.#search(request));
  }

  newGame(): Promise<void> {
    return this.#enqueue(async () => {
      this.#transport.send('ucinewgame');
      await this.#sync();
    });
  }

  dispose(): void {
    this.#fail(new Error('Moteur arrêté'));
  }

  #enqueue<T>(task: () => Promise<T>): Promise<T> {
    const guarded = () => {
      if (this.#failure) throw this.#failure;
      return task();
    };
    const run = this.#queue.then(guarded, guarded);
    this.#queue = run;
    run.catch(() => {});
    return run;
  }

  async #handshake(): Promise<void> {
    const timer = setTimeout(
      () => this.#fail(new Error('Le moteur ne répond pas')),
      HANDSHAKE_TIMEOUT_MS,
    );
    try {
      await this.#exchange(['uci'], (line) => (line === 'uciok' ? true : undefined));
    } finally {
      clearTimeout(timer);
    }
  }

  #sync(): Promise<true> {
    return this.#exchange(['isready'], (line) => (line === 'readyok' ? true : undefined));
  }

  async #search(request: SearchRequest): Promise<SearchResult> {
    const { signal, limits } = request;
    signal?.throwIfAborted();
    this.#applyOptions(request.options ?? {});
    await this.#sync();
    signal?.throwIfAborted();

    const lines = new Map<number, EngineLine>();
    const moves = request.moves.length > 0 ? ` moves ${request.moves.join(' ')}` : '';
    const depth = limits.depth === undefined ? '' : ` depth ${limits.depth}`;
    const time =
      limits.movetimeMs === undefined ? '' : ` movetime ${Math.round(limits.movetimeMs)}`;
    const stop = () => this.#transport.send('stop');
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const bestMove = await this.#exchange(
        [`position fen ${request.initialFen}${moves}`, `go${depth}${time}`],
        (line) => {
          const info = parseInfo(line);
          if (info) {
            lines.set(info.multipv, info);
            if (!signal?.aborted) request.onInfo?.(info);
          }
          return parseBestMove(line);
        },
      );
      signal?.throwIfAborted();
      return { bestMove, lines: [...lines.values()].sort((a, b) => a.multipv - b.multipv) };
    } finally {
      signal?.removeEventListener('abort', stop);
    }
  }

  #applyOptions(options: EngineOptions): void {
    for (const [name, raw] of Object.entries(options)) {
      const value = String(raw);
      if (this.#applied.get(name) === value) continue;
      this.#transport.send(`setoption name ${name} value ${value}`);
      this.#applied.set(name, value);
    }
  }

  /** Envoie des commandes puis attend la première ligne pour laquelle `read` répond. */
  #exchange<T>(commands: string[], read: (line: string) => T | undefined): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (this.#failure) return reject(this.#failure);
      this.#rejectWaiter = reject;
      this.#listener = (line) => {
        const value = read(line);
        if (value === undefined) return;
        this.#listener = null;
        this.#rejectWaiter = null;
        resolve(value);
      };
      for (const command of commands) this.#transport.send(command);
    });
  }

  #fail(error: Error): void {
    if (this.#failure) return;
    this.#failure = error;
    this.#listener = null;
    this.#rejectWaiter?.(error);
    this.#rejectWaiter = null;
    this.#transport.terminate();
  }
}
