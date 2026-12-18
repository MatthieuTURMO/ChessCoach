import type { EngineTransport } from './UciEngine';

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

export function createWorkerTransport(): EngineTransport {
  const worker = new Worker(ENGINE_URL);
  const transport: EngineTransport = {
    send: (command) => worker.postMessage(command),
    terminate: () => worker.terminate(),
    onLine: () => {},
    onError: () => {},
  };
  worker.onmessage = (event: MessageEvent<unknown>) => {
    for (const line of String(event.data).split('\n')) transport.onLine(line.trim());
  };
  worker.onerror = (event) => {
    transport.onError(new Error(event.message || 'Le moteur n’a pas pu démarrer'));
  };
  return transport;
}
