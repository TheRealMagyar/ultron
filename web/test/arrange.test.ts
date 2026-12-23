import assert from 'node:assert/strict';
import test from 'node:test';
import { arrange } from '../lib/arrange.ts';

const file = (name: string, modified: string) => ({ type: 'file' as const, name, modified });
const entries = [
  { type: 'folder' as const, name: 'Régi képek', modified: null },
  file('a.jpg', '2026-01-01T00:00:00.000Z'),
  file('KÉP.jpg', '2026-03-01T00:00:00.000Z'),
  file('z.txt', '2026-02-01T00:00:00.000Z'),
];
const names = (search: string, newest: boolean) => arrange(entries, search, newest).map(({ name }) => name);

test('finds a name without its accents and in any case', () => {
  assert.deepEqual(names('kep', false), ['Régi képek', 'KÉP.jpg']);
  assert.deepEqual(names('  ', false), ['Régi képek', 'a.jpg', 'KÉP.jpg', 'z.txt']);
  assert.deepEqual(names('nothing', false), []);
});

test('puts the newest file first, after the folders', () => {
  assert.deepEqual(names('', true), ['Régi képek', 'KÉP.jpg', 'z.txt', 'a.jpg']);
  assert.equal(entries[1]!.name, 'a.jpg');
});
