import { formatScore, winPercentFor } from '../../analysis/evaluation';
import type { PositionEval } from '../../analysis/evaluation';
import type { Color } from '../../domain/chess/position';
import { t } from '../../i18n';

interface Props {
  fen: string;
  evaluation: PositionEval | null;
  orientation: Color;
}

export function EvalBar({ fen, evaluation, orientation }: Props) {
  const white = evaluation ? winPercentFor('white', fen, evaluation.score) : 50;
  const text = evaluation ? formatScore(evaluation.score, fen) : '…';
  const whiteLeads = white >= 50;
  // Le score s'affiche du côté du camp qui est mieux, sur sa propre couleur.
  const atBottom = whiteLeads === (orientation === 'white');

  return (
    <div
      role="img"
      aria-label={t('evaluation', { score: text })}
      data-testid="eval-bar"
      className={`relative flex w-7 shrink-0 overflow-hidden rounded bg-[#3a3835] ${
        orientation === 'white' ? 'flex-col-reverse' : 'flex-col'
      }`}
    >
      <div
        className="w-full bg-[#f2f0ec] transition-[height] duration-500 motion-reduce:transition-none"
        style={{ height: `${white}%` }}
      />
      <span
        aria-hidden
        className={`absolute inset-x-0 text-center text-[10px] leading-5 font-bold ${
          atBottom ? 'bottom-0' : 'top-0'
        } ${whiteLeads ? 'text-[#24221f]' : 'text-[#f2f0ec]'}`}
      >
        {text}
      </span>
    </div>
  );
}
