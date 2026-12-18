import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { OPENINGS } from '../../config/openings';
import { db } from '../../db/database';
import { turnOf } from '../../domain/chess/position';
import { localizeSan } from '../../domain/chess/san';
import { isOnMainline, lineNodes } from '../../domain/tree/tree';
import type { GameTree, MoveNode, NodeId } from '../../domain/tree/types';
import { locale, t } from '../../i18n';
import { continuations } from '../../openings/book';
import { startsNormally, ucisOf } from '../../openings/game';
import type { LineOpening } from '../../openings/game';
import { fetchMasters } from '../../openings/masters';
import type { MastersStats } from '../../openings/masters';
import { parseInline, sheetFor } from '../../openings/sheets';
import type { OpeningSheet } from '../../openings/sheets';
import { useBoardStore } from '../../stores/boardStore';
import { useOpeningStore } from '../../stores/openingStore';
import { MoveLink } from '../components/MoveLink';
import { openingDetail, openingName } from '../useOpening';

interface Props {
  tree: GameTree;
  node: MoveNode;
  found: LineOpening | null;
  /** Vrai si un coup peut être joué depuis la position affichée. */
  canPlay: boolean;
  onPlay(uci: string): void;
  onSelect(id: NodeId): void;
}

/** Nom, théorie connue et idées de l'ouverture affichée. */
export function OpeningPanel({ tree, node, found, canPlay, onPlay, onSelect }: Props) {
  const sheets = useOpeningStore((s) => s.sheets);
  if (!found) return <p className="p-4 text-sm text-muted">{t('openingLoading')}</p>;
  const { opening, known, left } = found;
  const sheet = opening && sheetFor(sheets, opening.name);
  return (
    <div
      data-testid="opening-panel"
      className="max-h-[32rem] min-h-24 flex-1 space-y-4 overflow-y-auto p-4 text-sm lg:max-h-none"
    >
      {opening ? (
        <header className="space-y-1">
          <h3 className="text-base font-semibold">
            <span className="text-accent">{opening.eco}</span> {openingName(opening.name)}
          </h3>
          <p className="text-muted">
            {t('openingReference')} <span className="text-ink">{localizeSan(opening.line, locale)}</span>
          </p>
        </header>
      ) : (
        <p className="text-muted">{t(known ? 'openingStart' : 'openingUnknown')}</p>
      )}
      {known && (
        <Theory
          key={known.id}
          known={known}
          left={left}
          currentName={opening?.name}
          onPlay={canPlay && !left ? onPlay : null}
          onSelect={onSelect}
        />
      )}
      {opening && !sheet && <p className="text-muted">{t('openingNoSheet')}</p>}
      {sheet && <Sheet key={sheet.id} sheet={sheet} tree={tree} onSelect={onSelect} />}
      <Masters fen={node.fen} />
    </div>
  );
}

interface TheoryProps {
  known: MoveNode;
  left: MoveNode | null;
  currentName: string | undefined;
  /** null si les coups ne peuvent pas être joués d'ici. */
  onPlay: ((uci: string) => void) | null;
  onSelect(id: NodeId): void;
}

function Theory({ known, left, currentName, onPlay, onSelect }: TheoryProps) {
  const book = useOpeningStore((s) => s.book);
  const [all, setAll] = useState(false);
  const moves = useMemo(() => (book ? continuations(book, known.fen) : []), [book, known.fen]);
  const shown = all ? moves : moves.slice(0, OPENINGS.continuations);
  return (
    <section data-testid="theory" className="space-y-2">
      {left && (
        <p>
          {t(turnOf(known.fen) === 'white' ? 'leftTheoryWhite' : 'leftTheoryBlack')}{' '}
          <MoveLink node={left} onSelect={onSelect} />
        </p>
      )}
      <h4 className="font-semibold">{t(left ? 'theoryInstead' : 'theoryNext')}</h4>
      {moves.length === 0 ? (
        <p className="text-muted">{t('theoryEnd')}</p>
      ) : (
        <ul className="space-y-0.5">
          {shown.map(({ uci, san, opening }) => {
            const name = opening ? openingDetail(opening.name, currentName) : '';
            const label = <strong className="w-14 shrink-0">{localizeSan(san, locale)}</strong>;
            return (
              <li key={uci}>
                {onPlay ? (
                  <button
                    type="button"
                    onClick={() => onPlay(uci)}
                    className="flex w-full gap-2 rounded px-2 py-1 text-left hover:bg-raised"
                  >
                    {label} <span className="text-muted">{name}</span>
                  </button>
                ) : (
                  <span className="flex gap-2 px-2 py-1">
                    {label} <span className="text-muted">{name}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {moves.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="text-variation underline">
          {t('showMore')}
        </button>
      )}
      <p className="text-xs text-muted">{t('theoryHint')}</p>
    </section>
  );
}

const number = new Intl.NumberFormat(locale);

/** Statistiques en ligne, seulement si l'utilisateur les active. */
function Masters({ fen }: { fen: string }) {
  const { masters, setMasters } = useOpeningStore();
  const [result, setResult] = useState<{ fen: string; stats: MastersStats | null } | null>(null);

  useEffect(() => {
    if (!masters) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchMasters(fen, controller.signal)
        .then((stats) => setResult({ fen, stats }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          console.warn('Statistiques Lichess indisponibles', error);
          setResult({ fen, stats: null });
        });
    }, OPENINGS.masters.delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fen, masters]);

  const current = result?.fen === fen ? result : null;
  return (
    <section data-testid="masters" className="space-y-2 border-t border-line pt-4">
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={masters}
          onChange={(e) => setMasters(e.target.checked)}
          className="size-4 accent-accent"
        />
        {t('masters')}
      </label>
      {!masters && <p className="text-xs text-muted">{t('mastersHint')}</p>}
      {masters && !current && <p className="text-muted">{t('mastersLoading')}</p>}
      {masters && current && !current.stats && <p className="text-muted">{t('mastersFailed')}</p>}
      {masters && current?.stats && current.stats.moves.length === 0 && (
        <p className="text-muted">{t('mastersNone')}</p>
      )}
      {masters && current?.stats && current.stats.moves.length > 0 && (
        <table className="w-full text-right tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              <th className="text-left font-medium">{t('mastersMove')}</th>
              <th className="font-medium">{t('mastersGames')}</th>
              <th className="font-medium">{t('white')}</th>
              <th className="font-medium">{t('draw')}</th>
              <th className="font-medium">{t('black')}</th>
            </tr>
          </thead>
          <tbody>
            {current.stats.moves.map((move) => (
              <tr key={move.san}>
                <th className="text-left">{localizeSan(move.san, locale)}</th>
                <td>{number.format(move.games)}</td>
                <td>{Math.round(move.white)} %</td>
                <td>{Math.round(move.draws)} %</td>
                <td>{Math.round(move.black)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

interface SheetProps {
  sheet: OpeningSheet;
  tree: GameTree;
  onSelect(id: NodeId): void;
}

function Sheet({ sheet, tree, onSelect }: SheetProps) {
  return (
    <section data-testid="sheet" aria-label={t('openingIdeas')} className="space-y-3 border-t border-line pt-4">
      <h3 className="text-base font-semibold">
        {t('openingIdeas')} <span className="font-normal text-muted">· {sheet.title}</span>
      </h3>
      {sheet.sections.map(({ title, items }) => (
        <details key={title} open>
          <summary className="cursor-pointer font-semibold">{title}</summary>
          <ul className="mt-1.5 list-disc space-y-1.5 pl-5 marker:text-muted">
            {items.map((item) => (
              <li key={item}>
                {parseInline(item).map(({ kind, text }, index) =>
                  kind === 'strong' ? (
                    <strong key={index}>{text}</strong>
                  ) : kind === 'moves' ? (
                    <ExampleLine key={index} line={text} tree={tree} onSelect={onSelect} />
                  ) : (
                    text
                  ),
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
      <Notes id={sheet.id} />
    </section>
  );
}

interface ExampleProps {
  line: string;
  tree: GameTree;
  onSelect(id: NodeId): void;
}

/** Ligne d'exemple : un clic l'ajoute en variante et se place à l'endroit où elle s'écarte. */
function ExampleLine({ line, tree, onSelect }: ExampleProps) {
  const insertLine = useBoardStore((s) => s.insertLine);
  const ucis = useMemo(() => ucisOf(line), [line]);
  const show = () => {
    const existing = lineNodes(tree, tree.rootId, ucis).length;
    insertLine(tree.rootId, ucis);
    const after = useBoardStore.getState().tree;
    const nodes = lineNodes(after, after.rootId, ucis);
    // Premier coup ajouté ; sinon l'endroit où la ligne quitte la suite principale.
    const target = nodes[existing] ?? nodes.find(({ id }) => !isOnMainline(after, id)) ?? nodes[0];
    if (target) onSelect(target.id);
  };
  return (
    <span className="mt-1 block rounded-md bg-raised/60 px-2 py-1.5">
      <span className="block">{localizeSan(line, locale)}</span>
      {startsNormally(tree) && (
        <button type="button" onClick={show} className="text-xs text-variation underline">
          {t(lineNodes(tree, tree.rootId, ucis).length === ucis.length ? 'exampleShow' : 'exampleAdd')}
        </button>
      )}
    </span>
  );
}

/** Notes personnelles, conservées dans le navigateur. */
function Notes({ id }: { id: string }) {
  const saved = useLiveQuery(async () => (await db.openingNotes.get(id))?.text ?? '', [id]);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{t('openingNotes')}</span>
      <textarea
        rows={3}
        value={draft ?? saved ?? ''}
        disabled={saved === undefined}
        placeholder={t('openingNotesPlaceholder')}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          db.openingNotes.put({ id, text }).catch((error: unknown) => console.error(error));
        }}
        className="w-full rounded-md border border-line bg-page p-2"
      />
    </label>
  );
}
