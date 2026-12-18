import type { MoveNode, NodeId } from '../../domain/tree/types';
import { moveLabel } from '../format';

/** Coup cliquable : affiche sa position sur l'échiquier. */
export function MoveLink({ node, onSelect }: { node: MoveNode; onSelect(id: NodeId): void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(node.id)}
      className="rounded px-1 font-semibold text-variation hover:bg-raised"
    >
      {moveLabel(node)}
    </button>
  );
}
