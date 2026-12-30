// @ts-expect-error jsdom est fourni sans types.
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LICHESS } from '../src/config/lichess';
import { importGame } from '../src/lichess/importGame';
import { sendGame } from '../src/lichess/sendGame';

const PGN = '[White "Moi"]\n\n1. e4 {l’été & co} e5 *\n';
const answer = (body: unknown, status = 200) =>
  vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

afterEach(() => vi.restoreAllMocks());

describe('import par l’API', () => {
  it('envoie le PGN seul, sans identifiants, et renvoie l’adresse', async () => {
    const fetchFn = answer({ id: 'abcd1234', url: 'https://lichess.org/abcd1234' });
    expect(await importGame(PGN, fetchFn)).toBe('https://lichess.org/abcd1234');
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://lichess.org/api/import');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect([...(init!.body as URLSearchParams)]).toEqual([['pgn', PGN]]);
  });
  it('refuse une erreur du serveur ou une adresse étrangère à Lichess', async () => {
    await expect(importGame(PGN, answer({ error: 'Too many requests' }, 429))).rejects.toThrow('429');
    await expect(importGame(PGN, answer({}))).rejects.toThrow('illisible');
    await expect(importGame(PGN, answer({ url: 'https://lichess.org.example.com/x' }))).rejects.toThrow('illisible');
    await expect(importGame(PGN, answer({ url: 'javascript:alert(1)' }))).rejects.toThrow('illisible');
  });
});

describe('envoi avec repli', () => {
  /** Onglet vide, comme celui ouvert au clic. */
  function openTab(closed = false) {
    const { document, HTMLFormElement } = new JSDOM('').window;
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const replace = vi.fn();
    const tab = { opener: 'ChessCoach', closed, document, location: { replace } };
    return { tab: tab as unknown as Window, document, submit, replace };
  }
  const refuse = async () => { throw new TypeError('Failed to fetch'); };

  it('ouvre la partie importée dans l’onglet, coupé de ChessCoach', async () => {
    const { tab, replace, submit } = openTab();
    const url = 'https://lichess.org/abcd1234';
    expect(await sendGame(PGN, tab, async () => url)).toEqual({ kind: 'done', url });
    expect(replace).toHaveBeenCalledWith(url);
    expect(submit).not.toHaveBeenCalled();
    expect(tab.opener).toBeNull();
  });
  it('passe au formulaire si l’API refuse', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { tab, document, submit } = openTab();
    expect(await sendGame(PGN, tab, refuse)).toEqual({ kind: 'form' });
    const form = document.querySelector('form')!;
    expect([form.method, form.action]).toEqual(['post', LICHESS.importForm]);
    expect(form.querySelector<HTMLTextAreaElement>('[name=pgn]')!.value).toBe(PGN);
    expect(submit).toHaveBeenCalledOnce();
  });
  it('laisse la copie du PGN en dernier recours si l’onglet est bloqué ou fermé', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await sendGame(PGN, null, refuse)).toEqual({ kind: 'failed' });
    const { tab, submit } = openTab(true);
    expect(await sendGame(PGN, tab, refuse)).toEqual({ kind: 'failed' });
    expect(submit).not.toHaveBeenCalled();
    const url = 'https://lichess.org/abcd1234';
    expect(await sendGame(PGN, null, async () => url)).toEqual({ kind: 'done', url });
  });
});
