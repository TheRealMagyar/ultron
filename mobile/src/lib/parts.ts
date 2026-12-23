// The server takes a file in parts of this size (PART_SIZE in web/lib/links.ts).
const PART_SIZE = 16 * 1024 ** 2;

export type Part = { start: number; length: number };

export const partsOf = (size: number): Part[] => (
  Array.from({ length: Math.max(1, Math.ceil(size / PART_SIZE)) }, (_, index) => {
    const start = index * PART_SIZE;
    return { start, length: Math.min(PART_SIZE, size - start) };
  })
);
