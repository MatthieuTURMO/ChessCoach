import { LICHESS } from '../config/lichess';

/** Importe la partie par l'API et renvoie son adresse. Lève une erreur en cas de refus. */
export async function importGame(
  pgn: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Promise<string> {
  // Requête « simple » au sens de CORS : aucune demande préalable du navigateur.
  const response = await fetchFn(LICHESS.importApi, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({ pgn }),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(LICHESS.timeoutMs),
  });
  if (!response.ok) throw new Error(`Lichess : ${response.status}`);
  const { url } = (await response.json()) as { url?: unknown };
  // L'adresse sera ouverte dans un onglet : elle doit mener à Lichess.
  if (typeof url !== 'string' || new URL(url).origin !== LICHESS.origin) {
    throw new Error('Lichess : réponse illisible');
  }
  return url;
}
