import { Fragment, useEffect, useMemo, useRef } from 'react';
import { localizeSan } from '../../domain/chess/san';
import { notationRows } from '../../domain/tree/notation';
import type { LineToken } from '../../domain/tree/notation';
import { getNode } from '../../domain/tree/tree';
import type { GameTree, NodeId } from '../../domain/tree/types';
import type { MoveVerdict } from '../../analysis/classify';
import { locale, t } from '../../i18n';
import { NAG_STYLES, VERDICT_STYLES } from '../verdictStyles';

interface Props {
  tree: GameTree;
  currentId: NodeId;
  verdicts: Readonly<Record<NodeId, MoveVerdict>>;
  onSelect(id: NodeId): void;
}

export function MoveList({ tree, currentId, verdicts, onSelect }: Props) {
  const rows = useMemo(() => notationRows(tree), [tree]);
  const list = useRef<HTMLDivElement>(null);

  // Défile la liste seule : scrollIntoView ferait aussi défiler la page, ce qui
  // décale l'échiquier à chaque coup sur téléphone.
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>('[aria-current]');
    if (!box || !item) return;
    const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    const bottom = top + item.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }, [currentId]);

  const move = (id: NodeId, label = '') => {
    const node = getNode(tree, id);
    const current = id === currentId;
    // Une annotation manuelle prime sur le verdict du moteur.
    const nag = node.nags.find((n) => NAG_STYLES[n]);
    const verdict = verdicts[id];
    const mark = nag ? NAG_STYLES[nag] : verdict && VERDICT_STYLES[verdict.kind];
    const color = current
      ? 'bg-accent text-on-accent'
      : node.origin === 'user'
        ? 'text-variation hover:bg-raised'
        : 'text-ink hover:bg-raised';
    return (
      <button
        key={id}
        type="button"
        data-origin={node.origin}
        aria-current={current || undefined}
        onClick={() => onSelect(id)}
        className={`rounded px-1.5 py-0.5 text-left ${color}`}
      >
        {label && <span className="mr-0.5 opacity-70">{label}</span>}
        {localizeSan(node.san, locale)}
        {mark?.glyph && (
          <span className={`ml-0.5 font-bold ${current ? '' : mark.text}`}>{mark.glyph}</span>
        )}
      </button>
    );
  };

  const comment = (id: NodeId) => (
    <span className="px-1.5 text-sm break-words text-muted italic">
      {getNode(tree, id).comment}
    </span>
  );

  const line = (tokens: LineToken[]) =>
    tokens.map((token) =>
      token.kind === 'move' ? (
        <Fragment key={token.id}>
          {move(token.id, token.label)}
          {getNode(tree, token.id).comment && comment(token.id)}
        </Fragment>
      ) : (
        <span key={`v${firstId(token.tokens)}`} className="text-muted">
          ({line(token.tokens)})
        </span>
      ),
    );

  if (rows.length === 0) return <p className="p-4 text-sm text-muted">{t('noMoves')}</p>;

  return (
    <div ref={list} className="max-h-64 min-h-24 flex-1 overflow-y-auto p-2 lg:max-h-none" data-testid="moves">
      {rows.map((row) =>
        row.kind === 'moves' ? (
          <div
            key={row.white ?? row.black}
            className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1 font-medium"
          >
            <span className="text-right text-sm text-muted">{row.number}.</span>
            {row.white ? move(row.white) : <span className="px-1.5 text-muted">…</span>}
            {row.black ? move(row.black) : <span />}
          </div>
        ) : row.kind === 'comment' ? (
          <p key={`c${row.id}`} className="ml-10">{comment(row.id)}</p>
        ) : (
          <div
            key={`v${firstId(row.lines[0]!)}`}
            className="my-1 ml-10 space-y-1 border-l-2 border-variation/50 pl-2 text-sm"
          >
            {row.lines.map((tokens) => (
              <div key={firstId(tokens)}>{line(tokens)}</div>
            ))}
          </div>
        ),
      )}
    </div>
  );
}

/** Une ligne commence toujours par un coup : son identifiant sert de clé stable. */
function firstId(tokens: LineToken[]): NodeId {
  const first = tokens[0];
  return first?.kind === 'move' ? first.id : '';
}
