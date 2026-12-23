type Item = { type: 'folder' | 'file'; name: string; modified: string | null };

// "Kép" is also found by typing "kep".
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The items whose name holds the searched text. The folders stay in front, and the files can be put in order of time. */
export function arrange<Entry extends Item>(entries: Entry[], search: string, newestFirst: boolean): Entry[] {
  const wanted = plain(search.trim().slice(0, 200));
  const found = wanted ? entries.filter((entry) => plain(entry.name).includes(wanted)) : entries;
  if (!newestFirst) return found;
  return [
    ...found.filter((entry) => entry.type === 'folder'),
    // The times are ISO texts in UTC, so their order is the order of the letters.
    ...found.filter((entry) => entry.type === 'file').sort((a, b) => ((a.modified ?? '') < (b.modified ?? '') ? 1 : -1)),
  ];
}
