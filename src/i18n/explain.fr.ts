import type { Color, Role } from '../domain/chess/position';
import { localizeSan } from '../domain/chess/san';
import type { About, Balance, Fact, MatePattern, Motif, Piece, Tactic } from '../explain/types';

// Phrases françaises des explications. Le moteur d'explications fournit des faits
// structurés ; toute la langue est ici.

const NAMES: Record<Role, { one: string; many: string; feminine: boolean }> = {
  pawn: { one: 'pion', many: 'pions', feminine: false },
  knight: { one: 'cavalier', many: 'cavaliers', feminine: false },
  bishop: { one: 'fou', many: 'fous', feminine: false },
  rook: { one: 'tour', many: 'tours', feminine: true },
  queen: { one: 'dame', many: 'dames', feminine: true },
  king: { one: 'roi', many: 'rois', feminine: false },
};
const NUMBERS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const feminine = (piece: Piece) => NAMES[piece.role].feminine;
/** « le cavalier d5 » */
const the = (piece: Piece) => `${bare(piece)} ${piece.square}`;
/** « la tour » */
const bare = ({ role }: Pick<Piece, 'role'>) =>
  `${NAMES[role].feminine ? 'la' : 'le'} ${NAMES[role].one}`;
const agree = (piece: Piece, word: string) => (feminine(piece) ? `${word}e` : word);
const seconds = (value: number) =>
  `${value.toLocaleString('fr', { maximumFractionDigits: value < 10 ? 1 : 0 })} s`;
const join = (parts: string[]) =>
  parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;

/** « une tour et deux pions » */
function count(roles: readonly Role[]): string {
  const kinds = [...new Set(roles)];
  return join(
    kinds.map((role) => {
      const n = roles.filter((r) => r === role).length;
      const { one, many, feminine: f } = NAMES[role];
      return n === 1 ? `${f ? 'une' : 'un'} ${one}` : `${NUMBERS[n] ?? n} ${many}`;
    }),
  );
}

/** Ce que gagne un camp : `won` contre `lost`. */
function balanceText({ won, lost }: Balance): string {
  if (lost.length === 0) return count(won);
  const detail = `${count(won)} contre ${count(lost)}`;
  const isExchange =
    won.length === 1 && won[0] === 'rook' && lost.length === 1 &&
    (lost[0] === 'bishop' || lost[0] === 'knight');
  return isExchange ? `la qualité (${detail})` : detail;
}

function tacticText(tactic: Tactic, via: string | null = null): string {
  const text = tacticSentence(tactic);
  return via ? `Vient ensuite ${localizeSan(via, 'fr')}. ${text}` : text;
}

function tacticSentence(tactic: Tactic): string {
  switch (tactic.kind) {
    case 'hanging': {
      const { target, defended } = tactic;
      return defended
        ? `${capitalize(the(target))} n’est pas assez ${agree(target, 'défendu')}.`
        : `${capitalize(the(target))} n’est pas ${agree(target, 'défendu')}.`;
    }
    case 'pinnedDefender': {
      const { defender } = tactic;
      return `${capitalize(the(defender))}, ${agree(defender, 'cloué')}, ne peut pas reprendre.`;
    }
    case 'fork':
      return `Fourchette : ${the(tactic.piece)} attaque à la fois ${join(tactic.targets.map(the))}.`;
    case 'skewer':
      return `Enfilade : ${the(tactic.front)} doit s’écarter et découvre ${the(tactic.behind)}.`;
    case 'pin': {
      const { pinned, behind } = tactic;
      return `Clouage : si ${the(pinned)} bouge, ${the(behind)} est ${agree(behind, 'exposé')}.`;
    }
    case 'discovered':
      return `Attaque à la découverte : la ligne s’ouvre, et ${the(tactic.attacker)} attaque ${the(tactic.target)}.`;
    case 'trapped':
      return `${capitalize(the(tactic.target))} est ${agree(tactic.target, 'attaqué')} et n’a plus de case sûre.`;
    case 'removedDefender':
      return `${capitalize(the(tactic.defender))} défendait ${the(tactic.target)} : une fois ${agree(tactic.defender, 'pris')}, plus rien ne protège cette case.`;
    case 'deflection':
      return `Déviation : ${the(tactic.defender)} est ${agree(tactic.defender, 'attiré')} ailleurs et ne défend plus ${the(tactic.target)}.`;
    case 'overload':
      return `Surcharge : ${the(tactic.defender)} ne peut pas tout défendre, et ${the(tactic.target)} tombe.`;
  }
}

const PATTERNS: Record<MatePattern, string> = {
  backRank: ' C’est un mat du couloir : le roi est enfermé derrière ses pions.',
  smothered: ' C’est un mat à l’étouffée.',
};
const patternText = (pattern: MatePattern | null) => (pattern ? PATTERNS[pattern] : '');

export interface FactContext {
  color: Color;
  /** SAN du coup joué et du meilleur coup. */
  played: string;
  best: string;
}

function lossText(fact: Extract<Fact, { motif: 'materialLost' }>, played: string, us: string): string {
  const { tactic, balance } = fact;
  const reply = localizeSan(fact.san, 'fr');
  const bill = `${us} perdent ${balanceText(balance)}.`;
  if (tactic?.kind !== 'hanging' && tactic?.kind !== 'pinnedDefender') {
    return `${played} permet ${reply}. ${tactic ? `${tacticText(tactic, fact.via)} ` : ''}${bill}`;
  }
  const target = the(tactic.target);
  const extra = tactic.kind === 'pinnedDefender' ? ` ${tacticText(tactic)}` : '';
  switch (tactic.cause) {
    case 'moved':
      return `${played} met ${bare(tactic.target)} en prise : ${reply} est possible.${extra} ${bill}`;
    case 'exchanged':
      return `L’échange engagé par ${played} est défavorable après ${reply}.${extra} ${bill}`;
    case 'ignored':
      return `${played} laisse ${target} en prise : ${reply}.${extra} ${bill}`;
    case 'abandoned':
      return `Après ${played}, ${target} n’est plus assez ${agree(tactic.target, 'défendu')} : ${reply}.${extra} ${bill}`;
    default:
      return `${played} permet ${reply}. ${tacticText(tactic)} ${bill}`;
  }
}

/** Décrit un fait au sujet du coup joué (défaut, qualité) ou du meilleur coup. */
export function describeFact(fact: Fact, about: About, context: FactContext): string {
  const played = localizeSan(context.played, 'fr');
  const move = about === 'improvement' ? localizeSan(context.best, 'fr') : played;
  const [us, them] = context.color === 'white' ? ['les Blancs', 'les Noirs'] : ['les Noirs', 'les Blancs'];
  const Us = capitalize(us!);

  switch (fact.motif) {
    case 'checkmate':
      return `${move} fait échec et mat.`;
    case 'mateAllowed': {
      const reply = localizeSan(fact.san, 'fr');
      const when = fact.moves === 1 ? 'un mat immédiat' : `un mat en ${fact.moves}`;
      const start = fact.ignored
        ? `${played} ne pare pas la menace ${reply}, déjà présente`
        : `${played} permet ${when}${fact.moves === 1 ? ' :' : ', qui commence par'} ${reply}`;
      return `${start}.${patternText(fact.pattern)}`;
    }
    case 'mateMissed':
      return fact.moves === 1
        ? `${move} faisait mat tout de suite.${patternText(fact.pattern)}`
        : `${move} forçait le mat en ${fact.moves}.${patternText(fact.pattern)}`;
    case 'mateUnavoidable':
      return `La position était déjà perdue : le mat ne pouvait plus être évité, seulement retardé.`;
    case 'stalemate':
      return `${played} met le roi adverse pat : la partie est nulle.`;
    case 'materialLost':
      return lossText(fact, played, Us);
    case 'materialWon':
      return `${move} gagne ${balanceText(fact.balance)}.${fact.tactic ? ` ${tacticText(fact.tactic, fact.via)}` : ''}`;
    case 'recaptures':
      return `${move} reprend ${bare(fact)}.`;
    case 'promotionAllowed':
      return `${played} laisse ${them} promouvoir un pion (${localizeSan(fact.san, 'fr')}).`;
    case 'promotes':
      return `${move} conduit un pion à la promotion (${localizeSan(fact.san, 'fr')}).`;
    case 'sacrifice':
      return `${move} sacrifie du matériel, et l’analyse confirme que ${us} y trouvent leur compte.`;
    case 'onlyMove':
      return `C’était le seul bon coup : tous les autres étaient nettement moins bons.`;
    case 'threatensMate':
      return `${move} menace de mater au coup suivant.`;
    case 'saves':
      return fact.moved
        ? `${move} met à l’abri ${the(fact.piece)}, qui était ${agree(fact.piece, 'attaqué')}.`
        : `${move} protège ${the(fact.piece)}, qui était en prise.`;
    case 'attacks':
      return `${move} attaque ${the(fact.piece)} et oblige ${them} à réagir.`;
    case 'castles':
      return `${move} met le roi à l’abri et active la tour.`;
    case 'develops':
      return `${move} développe ${bare(fact.piece)} et rapproche ${us} d’un développement complet.`;
    case 'center':
      return `${move} occupe le centre avec un pion.`;
    case 'openFile':
      return `${move} place la tour sur la colonne ${fact.file}, ${fact.semi ? 'semi-ouverte' : 'ouverte'}, où elle est plus active.`;
    case 'seventhRank':
      return `${move} installe la tour sur l’avant-dernière rangée, où elle gêne le roi et les pions adverses.`;
    case 'passedPawn':
      return `${move} avance un pion passé : aucun pion adverse ne peut plus l’arrêter.`;
    case 'kingActive':
      return `${move} rapproche le roi du centre : en finale, c’est une pièce active.`;
    case 'opposition':
      return `${move} prend l’opposition : le roi adverse doit céder du terrain.`;
    case 'bishopPairWon':
      return `${move} prend un fou et laisse ${us} avec la paire de fous.`;
    case 'simplifies':
      return `${move} échange des pièces, ce qui aide en général le camp qui a déjà l’avantage matériel.`;
    case 'activates':
      return `${move} donne nettement plus de cases ${fact.piece.role === 'knight' || fact.piece.role === 'bishop' ? 'au' : 'à la'} ${NAMES[fact.piece.role].one}.`;
    case 'losesCastling':
      return `${played} fait perdre le droit de roquer : le roi risque de rester au centre.`;
    case 'kingShield':
      return `${played} avance un pion qui protégeait le roi et affaiblit son abri.`;
    case 'earlyQueen':
      return `${played} sort la dame très tôt : elle peut être attaquée pendant que les autres pièces attendent.`;
    case 'samePieceTwice':
      return `${played} rejoue ${bare(fact.piece)} alors que d’autres pièces ne sont pas encore développées.`;
    case 'knightOnRim':
      return `${played} place le cavalier au bord, où il contrôle peu de cases.`;
    case 'bishopPairLost':
      return `${played} abandonne la paire de fous, que ${them} conservent.`;
    case 'doubledPawns':
      return `${played} laisse des pions doublés sur la colonne ${fact.file}.`;
    case 'isolatedPawn':
      return `${played} laisse un pion isolé en ${fact.square} : aucun pion voisin ne peut le défendre.`;
    case 'backwardPawn':
      return `${played} laisse un pion arriéré en ${fact.square}, difficile à avancer et à défendre.`;
    case 'passedPawnAllowed':
      return `${played} donne à l’adversaire un pion passé en ${fact.square}.`;
    case 'rushed':
      return `Coup joué en ${seconds(fact.seconds)} : vérifie d’abord les prises et les menaces adverses.`;
    case 'timeTrouble':
      return `Il ne restait que ${seconds(fact.seconds)} à la pendule : le manque de temps a pu jouer.`;
    case 'unclear':
      return `Aucune raison simple ne ressort de l’analyse : compare la suite après ${played} et celle après ${localizeSan(context.best, 'fr')}.`;
  }
}

const HINTS: Partial<Record<Motif, string>> = {
  mateMissed: 'Cherche le mat : il y a une suite forcée.',
  recaptures: 'L’adversaire vient de prendre : peux-tu reprendre ?',
  promotes: 'Un pion peut aller à promotion.',
  threatensMate: 'Vise le roi adverse : tu peux créer une menace de mat.',
  saves: 'Une de tes pièces est attaquée : occupe-t’en.',
  attacks: 'Tu peux attaquer une pièce adverse et gagner du temps.',
  castles: 'Cherche à mettre ton roi en sécurité.',
  develops: 'Une de tes pièces n’est pas encore sortie : développe-toi.',
  center: 'Pense au contrôle du centre.',
  openFile: 'Une de tes tours serait mieux sur une colonne ouverte.',
  seventhRank: 'Une tour peut pénétrer dans le camp adverse.',
  passedPawn: 'Tu as un pion passé : pense à l’avancer.',
  kingActive: 'En finale, le roi doit participer.',
  opposition: 'Regarde la position des deux rois : pense à l’opposition.',
  bishopPairWon: 'Un échange peut te laisser la paire de fous.',
  simplifies: 'Tu as l’avantage matériel : un échange peut t’arranger.',
  activates: 'Une de tes pièces manque d’activité : trouve-lui une meilleure case.',
};

const TACTIC_HINTS: Record<Tactic['kind'], string> = {
  hanging: 'Une pièce adverse est mal défendue.',
  pinnedDefender: 'Un défenseur adverse est cloué : il ne protège pas vraiment.',
  fork: 'Cherche une fourchette.',
  skewer: 'Deux pièces adverses sont alignées.',
  pin: 'Cherche un clouage.',
  discovered: 'Regarde ce qui se passe si une de tes pièces libère une ligne.',
  trapped: 'Une pièce adverse manque de cases de fuite.',
  removedDefender: 'Cherche à éliminer un défenseur.',
  deflection: 'Cherche à attirer un défenseur ailleurs.',
  overload: 'Un défenseur adverse a trop de choses à protéger.',
};

/** Idée générale, sans révéler le coup. */
export function describeHint(fact: Fact): string {
  if (fact.motif === 'materialWon') {
    return fact.tactic && !fact.via ? TACTIC_HINTS[fact.tactic.kind] : 'Tu peux gagner du matériel.';
  }
  return HINTS[fact.motif] ?? 'Rien de forcé ici : cherche à améliorer ta pièce la moins bien placée.';
}
