import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, actionsOf, GROUPS, type Group } from '../lib/activity-names.ts';
import { deviceOf, isOpening } from '../lib/device.ts';

test('names the browser and the system', () => {
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0'), 'Edge, Windows');
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1 Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari, iOS');
  assert.equal(deviceOf('Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'), 'Discord');
  assert.equal(deviceOf('UltronApp/1.0 (iPhone)'), 'Ultron app, iOS');
  assert.equal(deviceOf('UltronApp/1.0 (Android)'), 'Ultron app, Android');
  assert.equal(deviceOf('<script>'), '');
});

test('counts a file once, not every piece of it', () => {
  assert.ok(isOpening('GET', null));
  assert.ok(isOpening('GET', 'bytes=0-'));
  assert.ok(!isOpening('GET', 'bytes=1048576-'));
  assert.ok(!isOpening('HEAD', null));
});

test('every action is in exactly one group', () => {
  const all = (Object.keys(GROUPS) as Group[]).flatMap(actionsOf);
  assert.deepEqual([...all].sort(), Object.keys(ACTIONS).sort());
});
