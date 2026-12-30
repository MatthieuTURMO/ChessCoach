import type { ChesscomGame } from '../chesscom/types';
import { db } from '../db/database';
import type { SavedGame } from '../db/database';
import { gameLine } from '../domain/tree/tree';
import type { OpeningBook } from '../openings/book';
import { openingOfLine, startsNormally } from '../openings/game';
import { paceOf } from '../progress/progress';
import type { AnalyzedGame } from '../progress/progress';
import { buildReport } from '../report/report';
import type { GameReport, MoveReport } from '../report/report';
import { chesscomTree } from './chesscomStore';
import { detectChesscomOpenings } from './openingStore';
import { cachedEvals } from './reportStore';

const CHESSCOM_PREFIX = 'chesscom:';

function fromBot(saved: SavedGame, report: GameReport, book: OpeningBook | null): AnalyzedGame | null {
  const { id, createdAt, tree, game } = saved;
  if (!game?.result) return null;
  const { winner } = game.result;
  const opening = book && startsNormally(tree) ? openingOfLine(book, gameLine(tree)).opening : null;
  return {
    id,
    playedAt: createdAt,
    color: game.playerColor,
    outcome: winner === null ? 'draw' : winner === game.playerColor ? 'win' : 'loss',
    pace: paceOf(game.clock?.control ?? null),
    opening: opening?.name ?? null,
    report,
  };
}

const fromChesscom = (game: ChesscomGame, report: GameReport, opening: string | null): AnalyzedGame => ({
  id: game.id,
  playedAt: game.endTime,
  color: game.color,
  outcome: game.outcome,
  pace: game.timeClass,
  opening,
  report,
});

/**
 * Parties analysées de l'utilisateur : contre le robot, et celles du joueur
 * Chess.com `player`. Un PGN importé à la main ne dit pas quel camp est le sien.
 */
export async function loadAnalyzedGames(
  player: string | null,
  book: OpeningBook | null,
): Promise<AnalyzedGame[]> {
  const reports = await db.reports.toArray();
  const online = player ? reports.filter(({ id }) => id.startsWith(CHESSCOM_PREFIX)) : [];
  const local = reports.filter(({ id }) => !id.startsWith(CHESSCOM_PREFIX));
  const [games, openings, saved] = await Promise.all([
    db.chesscomGames.bulkGet(online.map(({ id }) => `${player}|${id.slice(CHESSCOM_PREFIX.length)}`)),
    db.chesscomOpenings.bulkGet(online.map(({ id }) => id)),
    db.games.bulkGet(local.map(({ id }) => id)),
  ]);
  return [
    ...online.map((report, i) => games[i] && fromChesscom(games[i], report, openings[i]?.name ?? null)),
    ...local.map((report, i) => saved[i] && fromBot(saved[i], report, book)),
  ].filter((game) => game != null);
}

const lacksTactic = ({ motif, tactic }: MoveReport) =>
  motif === 'materialLost' && tactic === undefined;

/** Ajoute aux anciens rapports le motif tactique des pertes, d'après les évaluations en cache. */
async function completeReports(): Promise<void> {
  const old = await db.reports.filter(({ moves }) => moves.some(lacksTactic)).primaryKeys();
  for (const id of old) {
    try {
      const tree = await chesscomTree(id);
      const evals = await cachedEvals(tree);
      const report = await db.reports.get(id);
      const rebuilt = report && buildReport(id, tree, evals, report.createdAt);
      // Évaluations perdues : la faute reste comptée comme une perte de matériel.
      if (!rebuilt) continue;
      await db.reports.update(id, {
        moves: report.moves.map((move, i) =>
          lacksTactic(move) ? { ...move, tactic: rebuilt.moves[i]?.tactic ?? null } : move,
        ),
      });
    } catch (error) {
      // Une partie illisible ne doit pas priver des autres.
      console.error('Rapport non complété', error);
    }
  }
}

/** Complète en arrière-plan ce qui manque aux parties analysées. */
export async function prepareProgress(player: string | null): Promise<void> {
  if (player) await detectChesscomOpenings(player);
  await completeReports();
}
