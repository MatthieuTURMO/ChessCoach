import { t } from '../../i18n';
import type { LineOpening } from '../../openings/game';
import { moveLabel } from '../format';
import { openingName } from '../useOpening';

interface Props {
  found: LineOpening | null;
  /** Ouvre la fiche ; null pendant une partie officielle, sans aide. */
  onOpen: (() => void) | null;
}

/** Nom de l'ouverture, affiché en continu sous l'échiquier. */
export function OpeningLine({ found, onOpen }: Props) {
  const opening = found?.opening;
  if (!opening) return <p data-testid="opening" className="min-h-6" />;
  const name = openingName(opening.name);
  const label = (
    <>
      <span className="font-semibold text-accent">{opening.eco}</span> {name}
    </>
  );
  return (
    <p data-testid="opening" className="flex min-h-6 items-baseline gap-2 text-sm">
      {onOpen ? (
        <button type="button" onClick={onOpen} title={name} className="min-w-0 truncate text-left hover:underline">
          {label}
        </button>
      ) : (
        <span title={name} className="min-w-0 truncate">{label}</span>
      )}
      {onOpen && found.left && (
        <span className="shrink-0 text-xs text-muted">
          {t('outOfTheory', { move: moveLabel(found.left) })}
        </span>
      )}
    </p>
  );
}
