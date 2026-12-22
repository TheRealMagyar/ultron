import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canSee, isSafePath, numberedPath, parseRange, rightsFor, torrentRights,
  type Access, type FileShare, type Rank,
} from '../lib/access.ts';

const FULL: Rank = { id: 2, name: 'Teszt', admin: false, download: true, upload: true, delete: true, torrents: true };
const ALL = { download: true, upload: true, delete: true };
const NONE = { download: false, upload: false, delete: false };

const access = (files: FileShare[], rank: Partial<Rank> = {}): Access => ({ rank: { ...FULL, ...rank }, files, torrents: [] });
const share = (path: string, rights: Partial<typeof ALL> = ALL, bucket = 'kepek'): FileShare => ({ ...NONE, ...rights, bucket, path });

test('megosztás nélkül semmi sem látszik', () => {
  assert.deepEqual(rightsFor(access([]), 'kepek', 'a.jpg'), NONE);
  assert.equal(canSee(access([]), 'kepek', ''), false);
});

test('az admin mindent elér', () => {
  const admin = access([], { admin: true, download: false });
  assert.deepEqual(rightsFor(admin, 'kepek', 'a.jpg'), ALL);
  assert.equal(canSee(admin, 'kepek', ''), true);
  assert.deepEqual(torrentRights(admin, 'x'), { see: true, download: true });
});

test('a mappa megosztása nem terjed át a hasonló nevűre', () => {
  const user = access([share('a/')]);
  assert.deepEqual(rightsFor(user, 'kepek', 'a/b/c.jpg'), ALL);
  for (const path of ['ab/c.jpg', 'a', 'a.jpg', 'A/c.jpg', '']) assert.deepEqual(rightsFor(user, 'kepek', path), NONE, path);
  assert.equal(canSee(user, 'kepek', 'ab/'), false);
});

test('egy fájl megosztása csak arra az egy fájlra szól', () => {
  const user = access([share('a/kep.jpg')]);
  assert.deepEqual(rightsFor(user, 'kepek', 'a/kep.jpg'), ALL);
  for (const path of ['a/kep.jpg2', 'a/kep.jpg/x', 'a/', 'a/masik.jpg']) assert.deepEqual(rightsFor(user, 'kepek', path), NONE, path);
});

test('a megosztás a másik tárolóra nem érvényes', () => {
  const user = access([share('')]);
  assert.deepEqual(rightsFor(user, 'kepek', 'x'), ALL);
  assert.deepEqual(rightsFor(user, 'kepek2', 'x'), NONE);
  assert.equal(canSee(user, 'kepek2', ''), false);
});

test('a megosztotthoz vezető mappa látszik, a mellette lévő nem', () => {
  const user = access([share('a/b/kep.jpg')]);
  for (const path of ['', 'a/', 'a/b/', 'a/b/kep.jpg']) assert.equal(canSee(user, 'kepek', path), true, path);
  for (const path of ['a/c/', 'a/b/mas.jpg', 'a', 'a/b', 'a/b/k']) assert.equal(canSee(user, 'kepek', path), false, path);
  assert.deepEqual(rightsFor(user, 'kepek', 'a/b/'), NONE);
});

test('a rang korlátozza a megosztást, a megosztás pedig a rangot', () => {
  assert.deepEqual(rightsFor(access([share('')], { upload: false, delete: false }), 'kepek', 'x'), { ...NONE, download: true });
  assert.deepEqual(rightsFor(access([share('', { upload: true })]), 'kepek', 'x'), { ...NONE, upload: true });
});

test('több megosztás joga összeadódik', () => {
  const user = access([share('', { download: true }), share('a/', { upload: true })]);
  assert.deepEqual(rightsFor(user, 'kepek', 'a/x'), { download: true, upload: true, delete: false });
  assert.deepEqual(rightsFor(user, 'kepek', 'b/x'), { ...NONE, download: true });
});

test('torrentek', () => {
  const user: Access = { ...access([]), torrents: [{ hash: 'x', download: true }, { hash: 'y', download: false }] };
  assert.deepEqual(torrentRights(user, 'x'), { see: true, download: true });
  assert.deepEqual(torrentRights(user, 'y'), { see: true, download: false });
  assert.deepEqual(torrentRights(user, 'z'), { see: false, download: false });
  assert.deepEqual(torrentRights({ ...user, rank: { ...FULL, torrents: false } }, 'x'), { see: false, download: false });
  assert.deepEqual(torrentRights({ ...user, rank: { ...FULL, download: false } }, 'x'), { see: true, download: false });
});

test('feltöltési útvonal', () => {
  for (const path of ['kép.jpg', 'a/b (2).txt', '.rejtett', 'a..b']) assert.equal(isSafePath(path), true, path);
  for (const path of ['', '/a', 'a/', 'a//b', '../a', 'a/../b', './a', 'a\\b', 'a\0b', 'a\nb', ' a', 'x'.repeat(901)]) {
    assert.equal(isSafePath(path), false, path);
  }
});

test('sorszámozott név', () => {
  assert.equal(numberedPath('a.b/kep.jpg', 2), 'a.b/kep (2).jpg');
  assert.equal(numberedPath('a.b/kep', 3), 'a.b/kep (3)');
  assert.equal(numberedPath('.env', 2), '.env (2)');
});

test('bájttartomány', () => {
  assert.deepEqual(parseRange('bytes=0-', 10), { start: 0, end: 9 });
  assert.deepEqual(parseRange('bytes=2-100', 10), { start: 2, end: 9 });
  assert.deepEqual(parseRange('bytes=-3', 10), { start: 7, end: 9 });
  for (const header of [null, 'bytes=-', 'bytes=0-1,3-4', 'x']) assert.equal(parseRange(header, 10), null);
  for (const header of ['bytes=10-', 'bytes=5-4', 'bytes=-0']) assert.equal(parseRange(header, 10), 'invalid');
  assert.equal(parseRange('bytes=0-', 0), 'invalid');
});
