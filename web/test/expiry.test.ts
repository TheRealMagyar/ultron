import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, isLifetime, MAX_LIFETIME } from '../lib/expiry.ts';

test('a link can work from one minute to a year, or without a limit', () => {
  for (const value of [null, 1, 60, 7 * DAY, MAX_LIFETIME]) assert.equal(isLifetime(value), true, String(value));
});

test('other lifetimes are refused, so that none of them turns into a link without a limit', () => {
  for (const value of [undefined, 0, -1, 1.5, NaN, Infinity, MAX_LIFETIME + 1, '60', '', {}, true]) {
    assert.equal(isLifetime(value), false, String(value));
  }
});
