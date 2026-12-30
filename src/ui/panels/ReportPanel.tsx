import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { MoveClass } from '../../analysis/classify';
import { db } from '../../db/database';
import { playUci, turnOf } from '../../domain/chess/position';
import type { Color } from '../../domain/chess/position';
import { localizeSan } from '../../domain/chess/san';
import { treeResult } from '../../domain/pgn/exportPgn';
import { gameLine, lastGameAncestor } from '../../domain/tree/tree';
import type { GameTree, NodeId } from '../../domain/tree/types';
import { locale, t } from '../../i18n';
import { outcomeFor, timeSummary, turningPoints } from '../../report/report';
import { parseTimeControl } from '../../report/time';
import { loadReportEvals } from '../../stores/reportStore';
import { Button } from '../components/Button';
import { Choice } from '../components/Choice';
import { MoveLink } from '../components/MoveLink';
import { formatSeconds } from '../format';
import { openingName, useOpening } from '../useOpening';
import { VERDICT_STYLES } from '../verdictStyles';
import { AnalyzeButton } from './AnalyzeButton';
import { EvalChart } from './EvalChart';

const KINDS: readonly MoveClass[] = [
  'brilliant', 'critical', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder',
];

interface Props {
  id: string;
  tree: GameTree;
  /** Camp de l'utilisateur, s'il est connu. */
  side: Color;
  currentId: NodeId;
  onSelect(id: NodeId): void;
  /** Nouvelle partie contre le robot depuis cette position. */
  onReplay(fen: string): void;
  /** Affiche la fiche de l'ouverture à la position donnée. */
  onOpenIdeas(id: NodeId): void;
}

/** Rapport de la partie jouée : précision, moments décisifs et gestion du temps. */
export function ReportPanel({ id, tree, side, currentId, onSelect, onReplay, onOpenIdeas }: Props) {
  const report = useLiveQuery(() => db.reports.get(id), [id]);
  const [color, setColor] = useState(side);
  useEffect(() => setColor(side), [id, side]);
  const line = useMemo(() => gameLine(tree), [tree]);
  const opening = useOpening(line);
  const outcome = outcomeFor(treeResult(tree), color);
  const turning = useMemo(
    () => report && turningPoints(report, color, outcome),
    [report, color, outcome],
  );
  const baseMs = parseTimeControl(tree.headers['TimeControl'])?.baseMs ?? null;
  const time = useMemo(() => report && timeSummary(report, color, baseMs), [report, color, baseMs]);

  if (line.length < 2) return <p className="p-4 text-sm text-muted">{t('noMoves')}</p>;
  if (!report || !turning) {
    return (
      <div className="space-y-3 p-4 text-sm">
        <p className="text-muted">{t('reportHint')}</p>
        <AnalyzeButton id={id} load={async () => tree} />
      </div>
    );
  }

  const moveLink = (index: number) => (
    <MoveLink key={index} node={line[index + 1]!} onSelect={onSelect} />
  );
  const other = color === 'white' ? 'black' : 'white';

  return (
    <div
      data-testid="report"
      className="max-h-96 min-h-24 flex-1 space-y-4 overflow-y-auto p-4 text-sm lg:max-h-none"
    >
      <Choice
        legend={t('reportSide')}
        value={color}
        onChange={setColor}
        options={[
          { value: 'white', label: t('white') },
          { value: 'black', label: t('black') },
        ]}
      />
      <table className="w-full tabular-nums">
        <thead>
          <tr className="text-muted">
            <td />
            <th className="w-20 text-right font-medium">{t('sideMe')}</th>
            <th className="w-20 text-right font-medium">{t('sideOpponent')}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="text-base font-semibold">
            <th className="text-left">{t('accuracy')}</th>
            <td data-testid="accuracy" className="text-right">{percent(report[color].accuracy)}</td>
            <td className="text-right">{percent(report[other].accuracy)}</td>
          </tr>
          {KINDS.filter((kind) => report.white.counts[kind] || report.black.counts[kind]).map(
            (kind) => (
              <tr key={kind}>
                <th className={`text-left font-normal ${VERDICT_STYLES[kind].text}`}>{t(kind)}</th>
                <td className="text-right">{report[color].counts[kind] ?? 0}</td>
                <td className="text-right text-muted">{report[other].counts[kind] ?? 0}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>

      <Section title={t('evalChart')}>
        <EvalChart
          report={report}
          line={line}
          currentId={lastGameAncestor(tree, currentId)}
          onSelect={onSelect}
        />
      </Section>

      <Section title={t(outcome === 'loss' ? 'whereLost' : 'keyMoments')}>
        {turning.lostWhileFine && <p className="mb-2">{t('lostWhileFine')}</p>}
        {turning.moments.length === 0 && <p className="text-muted">{t('noMoments')}</p>}
        <ol data-testid="moments" className="space-y-2">
          {turning.moments.map(({ index, kind }) => {
            const move = report.moves[index]!;
            const best = playUci(line[index]!.fen, move.bestUci);
            return (
              <li
                key={index}
                className={`rounded-lg border p-2.5 ${kind === 'decisive' ? 'border-danger' : 'border-line'}`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  {moveLink(index)}
                  <span className={VERDICT_STYLES[move.kind].text}>
                    {t(
                      kind === 'decisive'
                        ? 'momentDecisive'
                        : kind === 'missedWin'
                          ? 'momentMissedWin'
                          : move.kind,
                    )}
                  </span>
                  <span className="ml-auto text-muted tabular-nums">
                    {Math.round(move.winBefore)} % → {Math.round(move.winAfter)} %
                  </span>
                </div>
                {move.text && <p className="mt-1">{move.text}</p>}
                {best && best.uci !== line[index + 1]!.uci && (
                  <p className="mt-1 text-muted">
                    {t('bestWas')}{' '}
                    <strong className="text-ink">{localizeSan(best.san, locale)}</strong>
                  </p>
                )}
                <Button className="mt-2 py-1" onClick={() => onReplay(line[index]!.fen)}>
                  {t('replayFromHere')}
                </Button>
              </li>
            );
          })}
        </ol>
      </Section>

      {opening?.opening && opening.known && (
        <Section title={t('opening')}>
          <div data-testid="report-opening" className="space-y-2">
            <p>
              <span className="font-semibold text-accent">{opening.opening.eco}</span>{' '}
              {openingName(opening.opening.name)}
            </p>
            <p>
              {opening.left ? (
                <>
                  {t(turnOf(opening.known.fen) === 'white' ? 'leftTheoryWhite' : 'leftTheoryBlack')}{' '}
                  <MoveLink node={opening.left} onSelect={onSelect} />
                </>
              ) : (
                t('stillTheory')
              )}
            </p>
            <Button onClick={() => onOpenIdeas((opening.left ?? opening.known!).id)}>
              {t('openingIdeasOpen')}
            </Button>
          </div>
        </Section>
      )}

      {time && (
        <Section title={t('theme_time')}>
          <ul data-testid="time" className="space-y-1">
            <li>
              {t('timeAverage', { time: formatSeconds(time.averageMs) })}
              {time.opponentAverageMs !== null &&
                ` ${t('timeOpponent', { time: formatSeconds(time.opponentAverageMs) })}`}
            </li>
            <li>{t('timeLeft', { time: formatSeconds(time.leftMs) })}</li>
            {time.rushedErrors.length > 0 && (
              <li>
                {t('timeRushed', { count: time.rushedErrors.length, total: time.errors })}{' '}
                {time.rushedErrors.map(moveLink)}
              </li>
            )}
            {time.troubleFrom !== null && (
              <li>
                {t('timeTrouble')} {moveLink(time.troubleFrom)}{' '}
                {t('timeTroubleErrors', { count: time.troubleErrors.length })}
              </li>
            )}
            {time.longOnSimple.length > 0 && (
              <li>
                {t('timeLong')} {time.longOnSimple.map(moveLink)}
              </li>
            )}
          </ul>
        </Section>
      )}
    </div>
  );
}

const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value)} %`);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Une partie déjà analysée affiche tout de suite ses verdicts dans la liste des coups. */
export function useStoredReport(id: string, tree: GameTree, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void db.reports.get(id).then((report) => {
      if (report && active) return loadReportEvals(tree);
    });
    return () => {
      active = false;
    };
    // La partie jouée ne change pas : inutile de recharger à chaque variante.
  }, [id, enabled]);
}
