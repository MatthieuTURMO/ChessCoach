export type NodeId = string;

/** 'game' : réellement joué dans la partie. 'user' : variante ajoutée ensuite. */
export type MoveOrigin = 'game' | 'user';

export interface Shape {
  color: 'green' | 'red' | 'yellow' | 'blue';
  from: string;
  /** Identique à `from` pour une case entourée. */
  to: string;
}

export interface MoveNode {
  readonly id: NodeId;
  readonly parentId: NodeId | null;
  /** children[0] est la suite principale, les autres sont des variantes. */
  readonly children: readonly NodeId[];
  /** Vide pour la racine. */
  readonly uci: string;
  readonly san: string;
  readonly fen: string;
  /** Demi-coups depuis le début de la partie : impair après un coup blanc. */
  readonly ply: number;
  readonly origin: MoveOrigin;
  readonly nags: readonly number[];
  readonly comment?: string;
  readonly shapes: readonly Shape[];
  readonly clockMs?: number;
}

export interface GameTree {
  readonly rootId: NodeId;
  readonly initialFen: string;
  readonly nodes: Readonly<Record<NodeId, MoveNode>>;
  readonly headers: Readonly<Record<string, string>>;
  /** Compteur d'identifiants : jamais réutilisés, même après suppression. */
  readonly nextId: number;
}
