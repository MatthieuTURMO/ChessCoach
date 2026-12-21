import { localizeSan } from '../../domain/chess/san';
import { locale, t } from '../../i18n';
import { usePreviewStore } from '../../stores/previewStore';
import type { Preview } from '../../stores/previewStore';

interface Props {
  preview: Preview;
  reason: NonNullable<Preview['reason']>;
}

/** Raison montrée et coups de sa variante, le coup clé en gras ; chaque coup est cliquable. */
export function ReasonLine({ preview, reason }: Props) {
  const show = usePreviewStore((s) => s.show);
  const key = preview.moves[reason.focus];
  return (
    <div data-testid="reason-line" className="rounded-lg border border-variation/40 bg-variation/5 px-3 py-2">
      <p>{reason.text}</p>
      {key && <p className="text-xs text-muted">{t('keyMove', { san: localizeSan(key.san, locale) })}</p>}
      <p className="mt-1 leading-6">
        {preview.moves.map((move, index) => (
          <button
            key={index}
            type="button"
            title={t('showLine')}
            aria-pressed={index === preview.index}
            onClick={() => show({ ...preview, index })}
            className={`rounded px-1 ${index === preview.index ? 'bg-variation text-on-accent' : 'hover:bg-raised'} ${
              index === reason.focus ? 'font-bold' : ''
            }`}
          >
            {localizeSan(move.san, locale)}
          </button>
        ))}
      </p>
    </div>
  );
}
