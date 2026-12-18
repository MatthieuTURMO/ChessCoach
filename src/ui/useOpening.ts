import { useEffect, useMemo } from 'react';
import type { MoveNode } from '../domain/tree/types';
import { locale } from '../i18n';
import { openingOfLine } from '../openings/game';
import type { LineOpening } from '../openings/game';
import { frenchOpeningName } from '../openings/names.fr';
import { loadOpenings, useOpeningStore } from '../stores/openingStore';

export function useOpeningBook() {
  useEffect(() => {
    loadOpenings().catch((error: unknown) => console.error('Base d’ouvertures indisponible', error));
  }, []);
  return useOpeningStore((s) => s.book);
}

/** Ouverture de la ligne, ou null tant que la base n'est pas chargée. */
export function useOpening(line: readonly MoveNode[]): LineOpening | null {
  const book = useOpeningBook();
  return useMemo(() => book && openingOfLine(book, line), [book, line]);
}

/** Ce que `name` ajoute à `current` : « variante Najdorf » dans une Sicilienne. */
export function openingDetail(name: string, current: string | undefined): string {
  const parts = openingName(name).split(', ');
  const known = current ? openingName(current).split(', ') : [];
  const start = parts.findIndex((part, index) => part !== known[index]);
  return start < 0 ? '' : parts.slice(start).join(', ');
}

export const openingName = (name: string) => (locale === 'fr' ? frenchOpeningName(name) : name);
