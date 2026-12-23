import assert from 'node:assert/strict';
import test from 'node:test';
import { isReading } from '../lib/sql.ts';

test('only statements that read are let through', () => {
  for (const sql of ['SELECT 1', ' ( select 1)', '-- note\nWITH a AS (SELECT 1) TABLE a', '/* a /* b */ */ show all', 'EXPLAIN SELECT 1']) assert.ok(isReading(sql), sql);
  for (const sql of ['DROP TABLE a', '/* select */ delete from a', '-- select\nDO $$ $$', "COPY a TO PROGRAM 'x'", '/* select', '', 'selects 1']) assert.ok(!isReading(sql), sql);
});
