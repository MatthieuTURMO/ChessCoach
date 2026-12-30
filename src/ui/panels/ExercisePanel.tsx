import { useEffect, useState } from 'react';
import { toArrow } from '../../analysis/arrows';
import { turnOf } from '../../domain/chess/position';
import { localizeSan } from '../../domain/chess/san';
import { locale, t } from '../../i18n';
import type { Blunder } from '../../progress/progress';
import { useExerciseStore } from '../../stores/exerciseStore';
import { Board } from '../board/Board';
import { Button } from '../components/Button';
import { moveLabel } from '../format';
import { MoveInput } from './MoveInput';

const NO_SHAPES = [] as const;
const san = (move: { san: string }) => localizeSan(move.san, locale);

const shuffled = <T,>(items: readonly T[]) =>
  items.map((item) => ({ item, rank: Math.random() })).sort((a, b) => a.rank - b.rank).map(({ item }) => item);

/** Exercices « trouve le bon coup » à partir des gaffes de l'utilisateur. */
export function ExercisePanel({ blunders, onClose }: { blunders: readonly Blunder[]; onClose(): void }) {
  // Figé au départ : une analyse qui se termine ne change pas la série en cours.
  const [series] = useState(() => shuffled(blunders));
  const { start, stop, play, reveal, next, retry, ...state } = useExerciseStore();
  const { exercises, index, status, position, played, attempt, best } = state;
  useEffect(() => {
    start(series);
    return stop;
  }, [series, start, stop]);

  const message = () => {
    switch (status) {
      case 'loading': return '…';
      case 'ready': return t('exerciseFind');
      case 'checking':
        return attempt ? t('exerciseChecking', { san: san(attempt) }) : t('exerciseSearching');
      case 'wrong':
        return t('exerciseWrong', { san: san(attempt!), loss: Math.round(attempt!.winLoss) });
      case 'solved':
        return attempt!.uci === best!.uci
          ? t('exerciseBest', { san: san(attempt!) })
          : t('exerciseGood', { san: san(attempt!), best: san(best!) });
      case 'revealed': return t('exerciseSolution', { san: san(best!) });
      case 'failed': return t('exerciseFailed');
      case 'done': return t('exerciseDone');
    }
  };
  const waiting = status === 'ready' || status === 'wrong';
  const finished = status === 'solved' || status === 'revealed';
  // Un coup refusé est repris : l'échiquier revient à la position de l'exercice.
  const shown = attempt && (status === 'checking' || status === 'solved') ? attempt : position;
  const color = position && turnOf(position.fen);

  return (
    <section
      data-testid="exercise"
      className="grid items-start gap-5 text-sm md:grid-cols-[minmax(0,min(calc(100dvh-10rem),36rem))_minmax(16rem,1fr)]"
    >
      {shown && color && (
        <Board
          key={index}
          fen={shown.fen}
          lastUci={shown.uci}
          orientation={color}
          movable={waiting ? color : null}
          arrows={status === 'revealed' ? [toArrow(best!.uci)] : NO_SHAPES}
          shapes={NO_SHAPES}
          onDraw={null}
          onMove={play}
        />
      )}
      <div className="space-y-3 rounded-xl border border-line bg-panel p-5">
        {status !== 'done' && (
          <p className="text-muted">{t('exerciseCount', { index: index + 1, total: exercises.length })}</p>
        )}
        {color && <p>{t(color === 'white' ? 'whiteToMove' : 'blackToMove')}</p>}
        <p
          role="status"
          className={`text-base font-semibold ${status === 'wrong' || status === 'failed' ? 'text-danger' : ''}`}
        >
          {message()}
        </p>
        {position && !finished && (
          <MoveInput key={index} fen={position.fen} canPlay={waiting} onPlay={play} />
        )}
        {finished && played && (
          <div className="space-y-1">
            <p>{t('exercisePlayed', { move: moveLabel(played) })}</p>
            {exercises[index]?.text && <p className="text-muted">{exercises[index].text}</p>}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {status === 'failed' && <Button onClick={retry}>{t('retry')}</Button>}
          {waiting && <Button onClick={() => void reveal()}>{t('exerciseReveal')}</Button>}
          {status !== 'done' && (
            <Button variant={finished ? 'primary' : 'plain'} onClick={next}>{t('exerciseNext')}</Button>
          )}
          <Button onClick={onClose}>{t('exerciseBack')}</Button>
        </div>
      </div>
    </section>
  );
}
