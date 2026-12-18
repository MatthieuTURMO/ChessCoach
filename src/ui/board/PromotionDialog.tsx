import { useEffect, useRef } from 'react';
import type { Color, PromotionRole } from '../../domain/chess/position';
import { t } from '../../i18n';

const ROLES: PromotionRole[] = ['queen', 'knight', 'rook', 'bishop'];

interface Props {
  color: Color;
  onPick(role: PromotionRole): void;
  onCancel(): void;
}

export function PromotionDialog({ color, onPick, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      aria-label={t('promotion')}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto rounded-xl border border-line bg-panel p-5 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <p className="mb-3 text-center text-sm">{t('promotion')}</p>
      {/* La classe cg-wrap réutilise les images de pièces de chessground. */}
      <div className="cg-wrap">
        <div className="flex gap-2">
        {ROLES.map((role) => (
          <button
            key={role}
            type="button"
            aria-label={t(role)}
            title={t(role)}
            onClick={() => onPick(role)}
            className="promotion-choice relative size-16 rounded-lg bg-raised hover:bg-accent/40"
            // React signale <piece> comme balise inconnue ; le contenu est constant.
            dangerouslySetInnerHTML={{ __html: `<piece class="${role} ${color}"></piece>` }}
          />
        ))}
        </div>
      </div>
      <button type="button" onClick={onCancel} className="mt-4 w-full text-sm text-muted hover:text-ink">
        {t('cancel')}
      </button>
    </dialog>
  );
}
