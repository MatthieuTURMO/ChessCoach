export interface SheetSection {
  title: string;
  /** Éléments de liste ou paragraphes, avec leur mise en forme d'origine. */
  items: string[];
}

/** Fiche « Idées de l'ouverture », lue dans `src/openings/ideas/*.md`. */
export interface OpeningSheet {
  /** Nom du fichier, sans extension. */
  id: string;
  title: string;
  /** Débuts de noms de la base couverts par la fiche. */
  openings: string[];
  line: string;
  sections: SheetSection[];
}

export function parseSheet(id: string, text: string): OpeningSheet {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`Fiche ${id} : en-tête manquant`);
  const fields = new Map(
    match[1]!.split(/\r?\n/).map((row) => {
      const colon = row.indexOf(':');
      return [row.slice(0, colon).trim(), row.slice(colon + 1).trim()];
    }),
  );
  const field = (name: string) => {
    const value = fields.get(name);
    if (!value) throw new Error(`Fiche ${id} : champ « ${name} » manquant`);
    return value;
  };
  const sections: SheetSection[] = [];
  let isNewItem = true;
  for (const raw of match[2]!.split(/\r?\n/)) {
    const row = raw.trim();
    if (row.startsWith('## ')) {
      sections.push({ title: row.slice(3).trim(), items: [] });
      isNewItem = true;
      continue;
    }
    const items = sections.at(-1)?.items;
    if (!row || !items) {
      isNewItem = true;
      continue;
    }
    const bullet = /^[-*] +(.*)$/.exec(row);
    if (bullet) items.push(bullet[1]!);
    else if (isNewItem) items.push(row);
    else items.push(`${items.pop()} ${row}`);
    isNewItem = false;
  }
  return {
    id,
    title: field('titre'),
    openings: field('ouvertures').split('|').map((name) => name.trim()).filter(Boolean),
    line: field('ligne'),
    sections: sections.filter(({ items }) => items.length > 0),
  };
}

const covers = (prefix: string, name: string) =>
  name === prefix || name.startsWith(`${prefix}:`) || name.startsWith(`${prefix},`);

/** La fiche la plus précise : celle de la Najdorf passe avant celle de la Sicilienne. */
export function sheetFor(sheets: readonly OpeningSheet[], name: string): OpeningSheet | null {
  let best: OpeningSheet | null = null;
  let length = 0;
  for (const sheet of sheets) {
    for (const prefix of sheet.openings) {
      if (prefix.length > length && covers(prefix, name)) {
        best = sheet;
        length = prefix.length;
      }
    }
  }
  return best;
}

export interface Span {
  kind: 'text' | 'strong' | 'moves';
  text: string;
}

/** Découpe `**gras**` et les suites de coups entre accents graves. */
export function parseInline(text: string): Span[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((part): Span => {
      if (part.startsWith('**') && part.length > 4) return { kind: 'strong', text: part.slice(2, -2) };
      if (part.startsWith('`') && part.length > 2) return { kind: 'moves', text: part.slice(1, -1) };
      return { kind: 'text', text: part };
    });
}
