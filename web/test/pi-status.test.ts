import assert from 'node:assert/strict';
import test from 'node:test';
import { cpuTimes, memoryOf } from '../lib/pi-numbers.ts';

test('reads the load and the memory of the system', () => {
  assert.deepEqual(cpuTimes('cpu  100 0 50 800 50 0 0 0 7 0\ncpu0 1 2 3'), { total: 1000, idle: 850 });
  assert.deepEqual(memoryOf('MemTotal:  8000 kB\nMemFree: 100 kB\nMemAvailable:  6000 kB\n'), { total: 8_192_000, used: 2_048_000 });
  assert.equal(memoryOf('nothing'), null);
});
