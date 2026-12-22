// Tries the backup and the restore on throwaway containers: node test/backup.js [PostgreSQL image] [MinIO image]
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { setTimeout: delay } = require('node:timers/promises');
const backup = require('../electron/backup');
const db = require('../electron/db');
const minio = require('../electron/minio');

const POSTGRES = process.argv[2] || 'postgres:17';
const MINIO = process.argv[3] || 'pgsty/silo:RELEASE.2026-12-16T00-00-00Z';
const PASSWORD = 'test-password';
const containers = [];
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'home-server-backup-test-'));

function start(port, ...args) {
  const id = execFileSync('docker', ['run', '-d', '--rm', '-p', `127.0.0.1::${port}`, ...args]).toString().trim();
  containers.push(id);
  return Number(execFileSync('docker', ['port', id, String(port)]).toString().trim().split(':').at(-1));
}

async function retry(work) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= 60) throw error;
      await delay(500);
    }
  }
}

async function startServer() {
  const pgPort = start(5432, '-e', 'POSTGRES_USER=homeserver', '-e', `POSTGRES_PASSWORD=${PASSWORD}`, POSTGRES);
  const minioPort = start(9000, '-e', 'MINIO_ROOT_USER=homeserver', '-e', `MINIO_ROOT_PASSWORD=${PASSWORD}`, MINIO, 'server', '/data');
  await retry(() => db.connect({ host: '127.0.0.1', port: pgPort, database: 'homeserver', user: 'homeserver', password: PASSWORD }));
  await retry(() => minio.connect({ host: '127.0.0.1', port: minioPort, accessKey: 'homeserver', secretKey: PASSWORD }));
  return minio.getClient();
}

async function readObject(client, bucket, key) {
  return Buffer.concat(await (await client.getObject(bucket, key)).toArray()).toString();
}

const sql = (database, text) => db.withDatabase(database, async (client) => (await client.query(text)).rows);
const signal = new AbortController().signal;
const phases = new Set();
const onProgress = ({ phase }) => phases.add(phase);

async function main() {
  let client = await startServer();
  const save = (options = {}) => backup.run({ db, client, root, keepDumps: 2, keepDays: 30, onProgress, signal, ...options });
  const put = (key, text, bucket = 'pictures') => client.putObject(bucket, key, text, undefined, { 'content-type': 'text/x-test' });
  const fileOf = (key, bucket = 'pictures') => path.join(root, backup.readIndex(root).files[bucket][key].path);

  await sql('homeserver', "CREATE ROLE \"o'ne r\"; CREATE TABLE notes (id serial PRIMARY KEY, text text); INSERT INTO notes (text) SELECT repeat('árvíztűrő ' || i, 50) FROM generate_series(1, 3000) i; ALTER TABLE notes OWNER TO \"o'ne r\"");
  await sql('homeserver', "CREATE DATABASE \"we'ird Näme\"");
  await sql("we'ird Näme", 'CREATE TABLE secret AS SELECT 42 AS answer');
  for (const name of ['pictures', 'films']) await client.makeBucket(name);
  const keys = ['a.txt', 'A.txt', 'folder/ő ű.txt', 'folder/what?*: "x".txt', 'con.txt', 'dot./end.', `long/${'x'.repeat(240)}.jpg`, '100%.txt'];
  for (const key of keys) await put(key, `content of ${key}`);
  const big = Buffer.alloc(20 * 1024 * 1024, 'film');
  await client.putObject('films', 'film.mkv', Readable.from([big]), big.length);

  // A folder without backup.json is never written: the drive may simply not be plugged in.
  await assert.rejects(save(), { code: 'ENOENT' });
  backup.writeIndex(root, backup.emptyIndex());
  const first = await save();
  assert.deepStrictEqual([first.copied, first.count, first.failed, first.databases], [9, 9, [], 3]);
  for (const key of keys) assert.strictEqual(fs.readFileSync(fileOf(key), 'utf8'), `content of ${key}`);
  assert.strictEqual(fs.statSync(fileOf('film.mkv', 'films')).size, big.length);
  assert.notStrictEqual(fileOf('a.txt').toLowerCase(), fileOf('A.txt').toLowerCase());

  // Only the changes are copied, and the old versions stay.
  await put('a.txt', 'new');
  await client.removeObject('pictures', 'con.txt');
  const second = await save({ skip: ['films'] });
  assert.deepStrictEqual([second.copied, second.removed, second.count], [1, 1, 8]);
  assert.strictEqual(fs.readFileSync(fileOf('a.txt'), 'utf8'), 'new');
  const { deleted } = backup.readIndex(root);
  assert.deepStrictEqual(deleted.map(({ key }) => key).sort(), ['a.txt', 'con.txt']);

  // A copy damaged here is fetched again, and only the two newest dumps stay.
  await delay(1100);
  fs.truncateSync(fileOf('100%.txt'));
  const third = await save();
  assert.deepStrictEqual([third.copied, third.removed], [1, 0]);
  const dumps = backup.readIndex(root).databases;
  assert.strictEqual(dumps.length, 6);
  assert.strictEqual(fs.readdirSync(path.join(root, 'databases', 'homeserver')).length, 2);

  // Deleted files come back, a replaced one under a new name.
  for (const entry of deleted) await backup.restoreDeleted({ client, root, file: entry.path, onProgress });
  assert.strictEqual(await readObject(client, 'pictures', 'con.txt'), 'content of con.txt');
  assert.strictEqual(await readObject(client, 'pictures', 'a.txt'), 'new');
  assert.strictEqual((await client.statObject('pictures', 'con.txt')).metaData['content-type'], 'text/x-test');
  await client.removeObject('pictures', 'con.txt');

  // Restoring a database next to the present one, then in place of it.
  await sql('homeserver', 'DELETE FROM notes');
  const latest = (name) => backup.readIndex(root).databases.filter((dump) => dump.name === name).sort((a, b) => (a.stamp < b.stamp ? 1 : -1))[0];
  const { stamp } = latest('homeserver');
  const restore = (name, replace) => backup.restoreDatabase({ db, root, name, stamp: latest(name).stamp, replace, onProgress, signal });
  const beside = await restore('homeserver', false);
  const count = async (name) => Number((await sql(name, 'SELECT count(*) FROM notes'))[0].count);
  assert.deepStrictEqual([await count(beside.database), await count('homeserver')], [3000, 0]);
  const swapped = await restore('homeserver', true);
  assert.deepStrictEqual([await count('homeserver'), await count(swapped.old)], [3000, 0]);
  assert.strictEqual((await db.query('SELECT count(*) FROM notes')).rows[0].count, '3000');
  assert.strictEqual((await restore("we'ird Näme", true)).database, "we'ird Näme");

  // A damaged dump is refused, and leaves nothing on the server.
  const dumpFile = path.join(root, latest('homeserver').path);
  const good = fs.readFileSync(dumpFile);
  fs.writeFileSync(dumpFile, good.subarray(0, good.length - 10));
  await assert.rejects(restore('homeserver', false), /megsérült/);
  fs.writeFileSync(dumpFile, good);
  const leftovers = await db.withDatabase('postgres', async (pg) => {
    await pg.query("CREATE TEMP TABLE t (line text); COPY t FROM PROGRAM 'ls /tmp'");
    return (await pg.query("SELECT * FROM t WHERE line LIKE 'home-server%'")).rows;
  });
  assert.deepStrictEqual(leftovers, []);

  // Cancelling keeps what is done, and the next one goes on.
  await client.putObject('films', 'second.mkv', Readable.from([big]), big.length);
  const stop = new AbortController();
  const cancelled = save({ signal: stop.signal, onProgress: ({ phase, done }) => { if (phase === 'files' && done > 5e6) stop.abort(); } });
  await assert.rejects(cancelled, { name: 'AbortError' });
  assert.ok(!fs.existsSync(path.join(root, 'partial.tmp')));
  assert.strictEqual((await save()).copied, 2);

  // A new, empty server: the backup does not follow it by itself, but everything can be put back.
  await db.disconnect();
  client = await startServer();
  await assert.rejects(save(), (error) => error.question?.kind === 'other-server');
  const files = backup.countFiles(backup.readIndex(root)).count;
  const back = await backup.restoreMissing({ client, root, onProgress, signal });
  assert.deepStrictEqual([back.uploaded, back.failed], [files, []]);
  assert.strictEqual((await client.statObject('films', 'film.mkv')).size, big.length);
  assert.strictEqual((await restore("we'ird Näme", false)).database, "we'ird Näme");
  assert.deepStrictEqual(await sql("we'ird Näme", 'SELECT * FROM secret'), [{ answer: 42 }]);
  assert.strictEqual(await count((await restore('homeserver', false)).database), 3000);
  const after = await save({ confirmed: true });
  assert.deepStrictEqual([after.removed, after.failed], [0, []]);

  // Too many deleted files, and the expiry of the old versions.
  for (const item of await client.listObjects('pictures', '', true).toArray()) await client.removeObject('pictures', item.name);
  for (let i = 0; i < 3; i += 1) await put(`new${i}.txt`, 'x');
  await client.removeObject('films', 'film.mkv');
  await client.removeObject('films', 'second.mkv');
  await assert.rejects(save(), (error) => error.question?.kind === 'many-missing');
  await save({ confirmed: true });
  assert.ok(backup.readIndex(root).deleted.length >= 10);
  await save({ keepDays: 0 });
  assert.deepStrictEqual([backup.readIndex(root).deleted, fs.readdirSync(path.join(root, 'deleted'))], [[], []]);
  assert.ok(stamp);
  console.log(`The backup works with ${POSTGRES}. Phases: ${[...phases].join(', ')}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await db.disconnect().catch(() => {});
  if (containers.length) execFileSync('docker', ['rm', '-f', ...containers], { stdio: 'ignore' });
  fs.rmSync(root, { recursive: true, force: true });
});
