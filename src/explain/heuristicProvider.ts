import { EXPLANATION } from '../config/explanation';
import { describeFact } from '../i18n/explain.fr';
import { positionFromFen } from '../domain/chess/position';
import { demoFor } from './demo';
import { balanceOf, other, outcome, walkLine } from './line';
import type { Step } from './line';
import { assets, drawbacks, mateThreat, phaseOf } from './positional';
import { findTactic, hangingCause, matePattern } from './tactics';
import type {
  About, Explanation, ExplanationInput, ExplanationProvider, Fact, Motif, Reason, Theme,
} from './types';
import type { Score } from '../engine/score';

const POSITIONAL: ReadonlySet<Motif> = new Set<Motif>([
  'castles', 'develops', 'center', 'openFile', 'seventhRank', 'bishopPairWon', 'activates',
  'losesCastling', 'kingShield', 'earlyQueen', 'samePieceTwice', 'knightOnRim', 'bishopPairLost',
  'doubledPawns', 'isolatedPawn', 'backwardPawn', 'passedPawnAllowed', 'passedPawn', 'simplifies',
  'unclear',
]);
const ENDGAME: ReadonlySet<Motif> = new Set<Motif>([
  'kingActive', 'opposition', 'promotionAllowed', 'promotes',
]);

function themeOf(motif: Motif, fenBefore: string): Theme {
  if (motif === 'rushed' || motif === 'timeTrouble') return 'time';
  if (ENDGAME.has(motif)) return 'endgame';
  if (!POSITIONAL.has(motif)) return 'tactics';
  const phase = phaseOf(positionFromFen(fenBefore));
  return phase === 'middlegame' ? 'positional' : phase;
}

const isMateFor = (score: Score | undefined) => score?.kind === 'mate' && score.value > 0;

/** Pièce gagnée, promotion ou mat : ce qu'une ligne apporte de certain à `color`. */
function gains(line: readonly Step[], color: 'white' | 'black', baseline: number) {
  const { gain, length } = outcome(line, color);
  const steps = line.slice(0, length);
  return { gain, steps, decisive: gain >= 1 && gain - baseline >= 1 };
}

function materialFact(
  motif: 'materialLost' | 'materialWon',
  steps: readonly Step[],
  color: 'white' | 'black',
  gain: number,
): Fact | null {
  const start = steps.find((step) => step.color === color);
  if (!start) return null;
  const promotion = steps.find((step) => step.color === color && step.promotion);
  if (promotion) {
    return { motif: motif === 'materialLost' ? 'promotionAllowed' : 'promotes', san: promotion.san };
  }
  const balance = balanceOf(steps, color);
  if (balance.won.length === 0) return null;
  return { motif, balance, san: start.san, ...findTactic(steps, color, gain) };
}

interface Lines {
  played: Step[];
  best: Step[];
}

function linesOf({ fenBefore, uci, before, after }: ExplanationInput): Lines {
  const max = EXPLANATION.linePlies;
  return {
    played: walkLine(fenBefore, [uci, ...(after.lines[0]?.pv ?? [])], max),
    best: walkLine(fenBefore, before.lines[0]?.pv ?? [], max),
  };
}

/** Le coup reprend la pièce que l'adversaire vient de prendre. */
function recapture(step: Step, previous: ExplanationInput['previous']): Fact | null {
  if (!previous || !step.captured) return null;
  const [taken] = walkLine(previous.fen, [previous.uci], 1);
  if (!taken?.captured || taken.to !== step.to) return null;
  return { motif: 'recaptures', role: step.captured };
}

/** Ce que le meilleur coup apporte, par rapport au coup joué s'il y en a un. */
export function improvementFacts(
  best: readonly Step[],
  score: Score,
  played: readonly Step[],
  previous: ExplanationInput['previous'],
): Fact[] {
  const first = best[0];
  if (!first) return [];
  if (score.kind === 'mate' && score.value > 0) {
    const last = best.at(-1)!;
    return [{ motif: 'mateMissed', moves: score.value, san: first.san, pattern: matePattern(last.after) }];
  }
  const { color } = first;
  const baseline = played.length > 0 ? outcome(played, color).gain : 0;
  const { gain, steps, decisive } = gains(best, color, baseline);
  const back = recapture(first, previous);
  if (back) return [back];
  if (decisive) {
    const fact = materialFact('materialWon', steps, color, gain);
    if (fact) return [fact];
  }
  const already = new Set(played[0] ? assets(played[0]).map(keyOf) : []);
  return assets(first).filter((fact) => !already.has(keyOf(fact)));
}

/** Deux coups peuvent partager une qualité ou un défaut, qui n'explique alors rien. */
const keyOf = (fact: Fact) =>
  fact.motif + ('piece' in fact && fact.motif === 'saves' ? fact.piece.square : '');

function mistakeFacts(input: ExplanationInput, { played, best }: Lines): Fact[] {
  const move = played[0];
  if (!move) return [];
  const { color } = move;
  const enemy = other(color);
  const { score } = input.after;

  if (move.after.isStalemate()) return [{ motif: 'stalemate' }];
  if (isMateFor(score)) {
    const doomed = input.before.score.kind === 'mate' && input.before.score.value < 0;
    const reply = played[1];
    if (doomed) return [{ motif: 'mateUnavoidable' }];
    if (!reply) return [];
    const threat = mateThreat(move.before, enemy);
    return [{
      motif: 'mateAllowed',
      moves: score.value,
      san: reply.san,
      pattern: matePattern(played.at(-1)!.after),
      ignored: threat?.from === reply.from && threat.to === reply.to,
    }];
  }

  const baseline = outcome(best, enemy).gain;
  const { gain, steps, decisive } = gains(played, enemy, baseline);
  if (decisive) {
    const fact = materialFact('materialLost', steps, enemy, gain);
    if (fact?.motif === 'materialLost') {
      const { tactic } = fact;
      const reply = played[1]!;
      if (tactic?.kind === 'hanging' || tactic?.kind === 'pinnedDefender') {
        return [{ ...fact, tactic: { ...tactic, cause: hangingCause(move, reply.to) } }];
      }
    }
    if (fact) return [fact];
  }
  const shared = new Set(drawbacks(best).map(keyOf));
  return drawbacks(played).filter((fact) => !shared.has(keyOf(fact)));
}

function strengthFacts(input: ExplanationInput, { played }: Lines): Fact[] {
  const move = played[0];
  if (!move) return [];
  if (move.after.isCheckmate()) return [{ motif: 'checkmate' }];
  const facts: Fact[] = [];
  if (input.verdict.kind === 'brilliant') facts.push({ motif: 'sacrifice' });
  if (input.verdict.kind === 'critical') facts.push({ motif: 'onlyMove' });
  const { gain, steps, decisive } = gains(played, move.color, 0);
  const won = decisive ? materialFact('materialWon', steps, move.color, gain) : null;
  const back = recapture(move, input.previous);
  if (back) facts.push(back);
  else if (won) facts.push(won);
  else facts.push(...assets(move));
  return facts;
}

/** Le temps n'explique pas la faute, mais son contexte : toujours en dernier. */
function timeFacts({ time }: ExplanationInput): Fact[] {
  if (time?.rushed) return [{ motif: 'rushed', seconds: time.spentMs / 1000 }];
  if (time?.trouble) return [{ motif: 'timeTrouble', seconds: (time.leftMs + time.spentMs) / 1000 }];
  return [];
}

export function explainMove(input: ExplanationInput): Explanation {
  const lines = linesOf(input);
  const max = EXPLANATION.maxReasons;
  const groups: [About, Fact[]][] = [];
  if (input.verdict.kind === 'inaccuracy' || input.verdict.kind === 'mistake' || input.verdict.kind === 'blunder') {
    const mistakes = mistakeFacts(input, lines).slice(0, max);
    const score = input.before.lines[0]?.score ?? input.before.score;
    const improvements = improvementFacts(lines.best, score, lines.played, input.previous).slice(0, max);
    const isKnown = mistakes.length + improvements.length > 0;
    groups.push(['mistake', isKnown ? mistakes : [{ motif: 'unclear' }]], ['improvement', improvements]);
    groups.push(['mistake', timeFacts(input)]);
  } else {
    groups.push(['strength', strengthFacts(input, lines).slice(0, max)]);
  }
  const context = {
    color: lines.played[0]?.color ?? 'white',
    played: lines.played[0]?.san ?? '',
    best: lines.best[0]?.san ?? '',
  };
  const reasons = groups.flatMap(([about, facts]) =>
    facts.map((fact): Reason => {
      const demo = demoFor(fact, about, lines);
      return {
        about,
        motif: fact.motif,
        theme: themeOf(fact.motif, input.fenBefore),
        text: describeFact(fact, about, context),
        ...('tactic' in fact && fact.tactic && { tactic: fact.tactic.kind }),
        ...(demo && { demo }),
      };
    }),
  );
  return { theme: reasons[0]?.theme ?? themeOf('unclear', input.fenBefore), reasons };
}

/** Explications locales, gratuites et hors ligne. */
export const heuristicProvider: ExplanationProvider = {
  explain: async (input) => explainMove(input),
};

/** Motif principal du meilleur coup, pour donner un indice sans le révéler. */
export function hintFact(
  fen: string,
  pv: readonly string[],
  score: Score,
  previous: ExplanationInput['previous'],
): Fact {
  const line = walkLine(fen, pv, EXPLANATION.linePlies);
  return improvementFacts(line, score, [], previous)[0] ?? { motif: 'unclear' };
}

