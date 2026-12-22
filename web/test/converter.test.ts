import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { formatTime, kindOf, outputName, parseTime } from '../lib/converter.ts';

const plan = createRequire(import.meta.url)('../../src/convert-plan.js');
const options = { start: 1, end: 3.5, size: 480, fps: 15, colors: 64, dither: 'fine', quality: 70, sound: true };
const video = { kind: 'video', input: 'in', output: 'out', palette: 'palette.png', options };

test('times are read back as they are shown', () => {
  assert.equal(formatTime(62.5), '1:02.5');
  assert.equal(formatTime(59.97), '1:00.0');
  assert.equal(formatTime(3723), '1:02:03.0');
  for (const time of [0, 9.9, 62.5, 3723.4]) assert.equal(parseTime(formatTime(time)), time);
  assert.equal(parseTime('62,5'), 62.5);
  for (const text of ['', 'a', '1:', '-1', '1:2:3:4']) assert.equal(parseTime(text), null);
});

test('file names decide the kind and the new name', () => {
  assert.equal(kindOf('IMG_1.HEIC'), 'image');
  assert.equal(kindOf('film.v2.MOV'), 'video');
  assert.equal(kindOf('notes.txt'), null);
  assert.equal(outputName('film.v2.mov', 'gif'), 'film.v2.gif');
});

test('a GIF is made in two runs from the selected part', () => {
  const steps: string[][] = plan.steps({ ...video, format: 'gif' });
  assert.equal(steps.length, 2);
  const [choose, draw] = steps as [string[], string[]];
  for (const args of steps) {
    assert.deepEqual(args.slice(0, 4), ['-ss', '1.000', '-t', '2.500']);
    assert.ok(args.includes('-protocol_whitelist'));
  }
  assert.match(choose.join(' '), /max_colors=64/);
  assert.match(draw.join(' '), /dither=sierra2_4a/);
});

test('odd choices cannot get into the command', () => {
  const steps: string[][] = plan.steps({ ...video, format: 'gif', options: { ...options, dither: 'x;y', colors: 'z', size: 'q', fps: '15,x' } });
  assert.doesNotMatch(steps.flat().join(' '), /x;y|max_colors=z|min\(q|15,x/);
  assert.throws(() => plan.steps({ ...video, format: 'exe' }));
  assert.throws(() => plan.steps({ ...video, format: 'constructor' }));
});
