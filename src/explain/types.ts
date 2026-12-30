import type { MoveVerdict } from '../analysis/classify';
import type { PositionEval } from '../analysis/evaluation';
import type { Role, SquareName } from '../domain/chess/position';
import type { Shape } from '../domain/tree/types';
import type { MoveTime } from '../report/time';

export type Theme = 'tactics' | 'positional' | 'opening' | 'endgame' | 'time';

export interface Piece {
  role: Role;
  square: SquareName;
}

/** Pièces perdues et gagnées en échange, celles de même valeur étant annulées. */
export interface Balance {
  lost: Role[];
  won: Role[];
}

export type MatePattern = 'backRank' | 'smothered';

/** Motif exploité par la ligne du moteur. `by` est le camp qui en profite. */
export type Tactic =
  | { kind: 'hanging'; target: Piece; defended: boolean; cause?: HangingCause }
  | { kind: 'pinnedDefender'; target: Piece; defender: Piece; cause?: HangingCause }
  | { kind: 'fork'; piece: Piece; targets: Piece[] }
  | { kind: 'skewer'; front: Piece; behind: Piece }
  | { kind: 'pin'; pinned: Piece; behind: Piece }
  | { kind: 'discovered'; attacker: Piece; target: Piece }
  | { kind: 'trapped'; target: Piece }
  | { kind: 'removedDefender'; defender: Piece; target: Piece }
  | { kind: 'deflection'; defender: Piece; target: Piece }
  | { kind: 'overload'; defender: Piece; target: Piece };

/** Pourquoi la pièce peut être prise : elle vient d'arriver là, l'était déjà, ou n'est plus défendue. */
export type HangingCause = 'moved' | 'exchanged' | 'ignored' | 'abandoned' | 'other';

/** `via` : coup qui déclenche le motif, s'il n'arrive pas dès le premier coup. */
interface Material {
  balance: Balance;
  san: string;
  tactic: Tactic | null;
  via: string | null;
}

export type Fact =
  | { motif: 'checkmate' }
  | { motif: 'mateAllowed'; moves: number; san: string; pattern: MatePattern | null; ignored: boolean }
  | { motif: 'mateMissed'; moves: number; san: string; pattern: MatePattern | null }
  | { motif: 'mateUnavoidable' }
  | { motif: 'stalemate' }
  | ({ motif: 'materialLost' } & Material)
  | ({ motif: 'materialWon' } & Material)
  | { motif: 'recaptures'; role: Role }
  | { motif: 'promotionAllowed'; san: string }
  | { motif: 'promotes'; san: string }
  | { motif: 'sacrifice' }
  | { motif: 'onlyMove' }
  | { motif: 'threatensMate' }
  | { motif: 'saves'; piece: Piece; moved: boolean }
  | { motif: 'attacks'; piece: Piece }
  | { motif: 'castles' }
  | { motif: 'develops'; piece: Piece }
  | { motif: 'center'; square: SquareName }
  | { motif: 'openFile'; file: string; semi: boolean }
  | { motif: 'seventhRank' }
  | { motif: 'passedPawn'; square: SquareName }
  | { motif: 'kingActive' }
  | { motif: 'opposition' }
  | { motif: 'bishopPairWon' }
  | { motif: 'simplifies' }
  | { motif: 'activates'; piece: Piece }
  | { motif: 'losesCastling' }
  | { motif: 'kingShield'; square: SquareName }
  | { motif: 'earlyQueen' }
  | { motif: 'samePieceTwice'; piece: Piece }
  | { motif: 'knightOnRim'; square: SquareName }
  | { motif: 'bishopPairLost' }
  | { motif: 'doubledPawns'; file: string }
  | { motif: 'isolatedPawn'; square: SquareName }
  | { motif: 'backwardPawn'; square: SquareName }
  | { motif: 'passedPawnAllowed'; square: SquareName }
  | { motif: 'rushed'; seconds: number }
  | { motif: 'timeTrouble'; seconds: number }
  | { motif: 'unclear' };

export type Motif = Fact['motif'];

/** Défaut du coup joué, apport du meilleur coup, ou qualité du coup joué. */
export type About = 'mistake' | 'improvement' | 'strength';

/** Variante du moteur qui montre une raison sur l'échiquier. */
export interface Demo {
  /** Ligne du coup joué (qui commence par lui) ou du meilleur coup. */
  line: 'played' | 'best';
  /** Coups UCI depuis la position qui précède le coup commenté. */
  moves: string[];
  /** Indice dans `moves` de la position où le motif se voit. */
  focus: number;
  /** Cases et flèches à dessiner sur cette position. */
  marks: Shape[];
}

export interface Reason {
  about: About;
  theme: Theme;
  motif: Motif;
  /** Motif tactique d'un gain ou d'une perte de matériel. */
  tactic?: Tactic['kind'];
  text: string;
  demo?: Demo;
}

export interface Explanation {
  /** Thème principal, pour les statistiques. */
  theme: Theme;
  reasons: Reason[];
}

export interface ExplanationInput {
  fenBefore: string;
  fenAfter: string;
  uci: string;
  before: PositionEval;
  after: PositionEval;
  /** Coup précédent, pour ne pas prendre une reprise pour un gain. */
  previous: { fen: string; uci: string } | null;
  /** Temps du coup, si la partie a des horloges. */
  time?: MoveTime | null;
  verdict: MoveVerdict;
}

/**
 * Point d'extension : l'implémentation locale est heuristique ; une autre peut
 * reformuler ses raisons, par exemple avec un modèle de langage.
 */
export interface ExplanationProvider {
  explain(input: ExplanationInput, signal: AbortSignal): Promise<Explanation>;
}
