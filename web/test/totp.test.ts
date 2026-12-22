import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeAt, setupAddress, stepOf, toBase32 } from '../lib/totp.ts';

const SECRET = Buffer.from('12345678901234567890');

test('codes match the examples of RFC 6238', () => {
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']] as const) {
    assert.equal(codeAt(SECRET, Math.floor(seconds / 30)), code);
  }
});

test('neighbouring codes are accepted, older ones are not', () => {
  const now = 1_234_567_890_000;
  const step = Math.floor(now / 30_000);
  for (const offset of [-1, 0, 1]) assert.equal(stepOf(SECRET, codeAt(SECRET, step + offset), now), step + offset);
  for (const offset of [-2, 2]) assert.equal(stepOf(SECRET, codeAt(SECRET, step + offset), now), null);
  for (const code of ['', '12345', '1234567', 'abcdef']) assert.equal(stepOf(SECRET, code, now), null);
});

test('setup address', () => {
  assert.equal(toBase32(SECRET), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(
    setupAddress(SECRET, 'Péter'),
    'otpauth://totp/Home%20Server:P%C3%A9ter?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Home%20Server',
  );
});
