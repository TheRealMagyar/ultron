import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canSee, isSafePath, numberedPath, parseRange, rightsFor, torrentRights,
  type Access, type FileShare, type Rank,
} from '../lib/access.ts';

const FULL: Rank = { id: 2, name: 'Test', admin: false, download: true, upload: true, delete: true, torrents: true };
const ALL = { download: true, upload: true, delete: true };
const NONE = { download: false, upload: false, delete: false };

const access = (files: FileShare[], rank: Partial<Rank> = {}): Access => ({ rank: { ...FULL, ...rank }, files, torrents: [] });
const share = (path: string, rights: Partial<typeof ALL> = ALL, bucket = 'photos'): FileShare => ({ ...NONE, ...rights, bucket, path });

test('nothing is visible without a share', () => {
  assert.deepEqual(rightsFor(access([]), 'photos', 'a.jpg'), NONE);
  assert.equal(canSee(access([]), 'photos', ''), false);
});

test('the admin can reach everything', () => {
  const admin = access([], { admin: true, download: false });
  assert.deepEqual(rightsFor(admin, 'photos', 'a.jpg'), ALL);
  assert.equal(canSee(admin, 'photos', ''), true);
  assert.deepEqual(torrentRights(admin, 'x'), { see: true, download: true });
});

test('sharing a folder does not extend to a similar name', () => {
  const user = access([share('a/')]);
  assert.deepEqual(rightsFor(user, 'photos', 'a/b/c.jpg'), ALL);
  for (const path of ['ab/c.jpg', 'a', 'a.jpg', 'A/c.jpg', '']) assert.deepEqual(rightsFor(user, 'photos', path), NONE, path);
  assert.equal(canSee(user, 'photos', 'ab/'), false);
});

test('sharing a file covers only that file', () => {
  const user = access([share('a/photo.jpg')]);
  assert.deepEqual(rightsFor(user, 'photos', 'a/photo.jpg'), ALL);
  for (const path of ['a/photo.jpg2', 'a/photo.jpg/x', 'a/', 'a/other.jpg']) assert.deepEqual(rightsFor(user, 'photos', path), NONE, path);
});

test('a share does not apply to another bucket', () => {
  const user = access([share('')]);
  assert.deepEqual(rightsFor(user, 'photos', 'x'), ALL);
  assert.deepEqual(rightsFor(user, 'photos2', 'x'), NONE);
  assert.equal(canSee(user, 'photos2', ''), false);
});

test('the folder leading to a share is visible, the one next to it is not', () => {
  const user = access([share('a/b/photo.jpg')]);
  for (const path of ['', 'a/', 'a/b/', 'a/b/photo.jpg']) assert.equal(canSee(user, 'photos', path), true, path);
  for (const path of ['a/c/', 'a/b/other.jpg', 'a', 'a/b', 'a/b/k']) assert.equal(canSee(user, 'photos', path), false, path);
  assert.deepEqual(rightsFor(user, 'photos', 'a/b/'), NONE);
});

test('the rank limits the share, and the share limits the rank', () => {
  assert.deepEqual(rightsFor(access([share('')], { upload: false, delete: false }), 'photos', 'x'), { ...NONE, download: true });
  assert.deepEqual(rightsFor(access([share('', { upload: true })]), 'photos', 'x'), { ...NONE, upload: true });
});

test('the rights of several shares add up', () => {
  const user = access([share('', { download: true }), share('a/', { upload: true })]);
  assert.deepEqual(rightsFor(user, 'photos', 'a/x'), { download: true, upload: true, delete: false });
  assert.deepEqual(rightsFor(user, 'photos', 'b/x'), { ...NONE, download: true });
});

test('torrents', () => {
  const user: Access = { ...access([]), torrents: [{ hash: 'x', download: true }, { hash: 'y', download: false }] };
  assert.deepEqual(torrentRights(user, 'x'), { see: true, download: true });
  assert.deepEqual(torrentRights(user, 'y'), { see: true, download: false });
  assert.deepEqual(torrentRights(user, 'z'), { see: false, download: false });
  assert.deepEqual(torrentRights({ ...user, rank: { ...FULL, torrents: false } }, 'x'), { see: false, download: false });
  assert.deepEqual(torrentRights({ ...user, rank: { ...FULL, download: false } }, 'x'), { see: true, download: false });
});

test('upload path', () => {
  for (const path of ['kép.jpg', 'a/b (2).txt', '.hidden', 'a..b']) assert.equal(isSafePath(path), true, path);
  for (const path of ['', '/a', 'a/', 'a//b', '../a', 'a/../b', './a', 'a\\b', 'a\0b', 'a\nb', ' a', 'x'.repeat(901)]) {
    assert.equal(isSafePath(path), false, path);
  }
});

test('numbered name', () => {
  assert.equal(numberedPath('a.b/photo.jpg', 2), 'a.b/photo (2).jpg');
  assert.equal(numberedPath('a.b/photo', 3), 'a.b/photo (3)');
  assert.equal(numberedPath('.env', 2), '.env (2)');
});

test('byte range', () => {
  assert.deepEqual(parseRange('bytes=0-', 10), { start: 0, end: 9 });
  assert.deepEqual(parseRange('bytes=2-100', 10), { start: 2, end: 9 });
  assert.deepEqual(parseRange('bytes=-3', 10), { start: 7, end: 9 });
  for (const header of [null, 'bytes=-', 'bytes=0-1,3-4', 'x']) assert.equal(parseRange(header, 10), null);
  for (const header of ['bytes=10-', 'bytes=5-4', 'bytes=-0']) assert.equal(parseRange(header, 10), 'invalid');
  assert.equal(parseRange('bytes=0-', 0), 'invalid');
});
