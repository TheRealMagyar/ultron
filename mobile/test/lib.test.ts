import assert from 'node:assert/strict';
import test from 'node:test';
import { planetOf } from '../src/lib/planets.ts';
import { cleanAddress, isHomeAddress } from '../src/lib/address.ts';
import { hungarian } from '../src/lib/hu.ts';
import { kindOf, safeName } from '../src/lib/kinds.ts';
import { partsOf } from '../src/lib/parts.ts';

test('an address on the internet is always https', () => {
  assert.equal(cleanAddress('cloud.example.com'), 'https://cloud.example.com');
  assert.equal(cleanAddress(' http://Cloud.example.com/login?x=1 '), 'https://cloud.example.com');
  assert.equal(cleanAddress('8.8.8.8'), null);
  assert.equal(cleanAddress('172.32.0.1'), null);
});

test('an address at home gets the port of the website', () => {
  assert.equal(cleanAddress('192.168.1.20'), 'http://192.168.1.20:8088');
  assert.equal(cleanAddress('http://10.0.0.5:9000/files'), 'http://10.0.0.5:9000');
  assert.equal(cleanAddress('raspberrypi.local'), 'http://raspberrypi.local:8088');
  assert.ok(isHomeAddress('172.16.4.1'));
  assert.ok(!isHomeAddress('192.169.1.1'));
});

test('refuses what is not an address', () => {
  for (const typed of ['', 'server', 'a b.com', 'user@host.com', 'javascript:alert(1)', '192.168.1.999']) {
    assert.equal(cleanAddress(typed), null, typed);
  }
});

test('knows what the phone can play', () => {
  assert.equal(kindOf('Photo.HEIC', 'ios'), 'image');
  assert.equal(kindOf('film.mkv', 'ios'), 'other');
  assert.equal(kindOf('film.mkv', 'android'), 'video');
  assert.equal(kindOf('notes', 'ios'), 'other');
  assert.equal(safeName('folder/a:b?.txt'), 'a_b_.txt');
});

test('cuts a file into the parts that the server expects', () => {
  const size = 16 * 1024 ** 2;
  assert.deepEqual(partsOf(0), [{ start: 0, length: 0 }]);
  assert.deepEqual(partsOf(size), [{ start: 0, length: size }]);
  assert.deepEqual(partsOf(size + 5), [{ start: 0, length: size }, { start: size, length: 5 }]);
});

test('translations keep the placeholders', () => {
  const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [english, translated] of Object.entries(hungarian)) assert.deepEqual(names(translated), names(english), english);
});

test('a bucket always has the same planet, and different buckets do not all look alike', () => {
  const names = ['documents', 'films', 'photos', 'music', 'backup', 'pictures'];
  assert.deepEqual(names.map(planetOf), names.map(planetOf));
  assert.ok(new Set(names.map((name) => planetOf(name).middle)).size >= 3);
});
