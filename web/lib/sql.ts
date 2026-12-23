// The first word tells what a statement does. Comments and brackets may stand before it.
const READING = ['select', 'with', 'table', 'values', 'show', 'explain'];

export function firstWord(sql: string): string {
  let rest = sql;
  for (;;) {
    rest = rest.replace(/^[\s(]+/, '');
    if (rest.startsWith('--')) {
      rest = rest.replace(/^[^\r\n]*/, '');
    } else if (rest.startsWith('/*')) {
      const end = commentEnd(rest);
      if (!end) return '';
      rest = rest.slice(end);
    } else {
      return (/^[a-z]+/i.exec(rest)?.[0] ?? '').toLowerCase();
    }
  }
}

/** In PostgreSQL a comment can contain others. 0 if it never ends. */
function commentEnd(text: string): number {
  let depth = 0;
  for (let at = 0; at < text.length;) {
    const mark = text.slice(at, at + 2);
    if (mark === '/*') depth += 1;
    if (mark === '*/') depth -= 1;
    at += mark === '/*' || mark === '*/' ? 2 : 1;
    if (!depth) return at;
  }
  return 0;
}

export const isReading = (sql: string) => READING.includes(firstWord(sql));
