// Backup of the databases and files of the server into a folder of this computer, and the way back.
//
// The folder:
//   backup.json              what is in the backup, and which file belongs to which name on the server
//   files/<bucket>/...       the files as they were at the last backup, readable without the app
//   deleted/<time>/...       files that were deleted or replaced on the server since then
//   databases/<name>/...     dumps in the custom format of pg_dump
//
// Nothing has to be installed on the server for this: the dump is made by the pg_dump next to PostgreSQL,
// started through COPY ... PROGRAM, so its version always fits.
const { createHash, randomBytes } = require('crypto');
const fs = require('fs');
const path = require('path');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

const INDEX = 'backup.json';
const FILES = 'files';
const DELETED = 'deleted';
const DATABASES = 'databases';
const PARTIAL = 'partial.tmp';
const DAY = 24 * 3600 * 1000;
// The power supply of a small server may be weak, so the copy is slower than what the network allows.
const BYTES_PER_SECOND = 10 * 1024 * 1024;
const KEEP_FREE = 2 * 1024 ** 3;
const SAVE_INDEX_MS = 15000;
const MAX_FAILURES_IN_A_ROW = 5;
// Divisible by three, so that the base64 lines can simply follow each other.
const RESTORE_CHUNK = 3 * 256 * 1024;
const READ_CHUNK = 1024 * 1024;

class Question extends Error {
  /** The backup goes on only if the person confirms it. */
  constructor(kind, details = {}) {
    super(kind);
    this.question = { kind, ...details };
  }
}

// --- The backup folder ------------------------------------------------------------

function emptyIndex() {
  return { version: 1, server: null, files: {}, deleted: [], databases: [] };
}

function hasBackup(root) {
  return fs.existsSync(path.join(root, INDEX));
}

function readIndex(root) {
  const text = fs.readFileSync(path.join(root, INDEX), 'utf8');
  let index;
  try {
    index = JSON.parse(text);
  } catch {
    index = null;
  }
  if (index?.version !== 1) throw new Error('A mentés leírófájlja (backup.json) hibás, ezért nem nyúltam a mentéshez.');
  return { ...emptyIndex(), ...index };
}

function writeIndex(root, index) {
  const target = path.join(root, INDEX);
  const descriptor = fs.openSync(`${target}.tmp`, 'w', 0o600);
  try {
    fs.writeFileSync(descriptor, JSON.stringify(index));
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  fs.renameSync(`${target}.tmp`, target);
}

/** The place of a stored file. The index can come from another computer, so it must not lead out of the folder. */
function locate(root, relative) {
  const target = path.resolve(root, ...String(relative).split('/'));
  if (!target.startsWith(path.resolve(root) + path.sep)) throw new Error('A mentés leírófájlja hibás.');
  return target;
}

function timeStamp(date = new Date()) {
  const two = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
    + `_${two(date.getHours())}-${two(date.getMinutes())}-${two(date.getSeconds())}`;
}

const encodeChar = (char) => [...Buffer.from(char)].map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');

/** A name on the server can have characters that Windows does not allow in a file name. */
function safeSegment(segment) {
  let name = segment.replace(/[<>:"\\|?*%\u0000-\u001f]/g, encodeChar).replace(/[. ]$/, encodeChar);
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = encodeChar(name[0]) + name.slice(1);
  if (Buffer.byteLength(name) > 200) {
    const extension = path.extname(name).slice(0, 12);
    name = `${[...name].slice(0, 45).join('')}~${shortHash(segment)}${extension}`;
  }
  return name || '%';
}

const shortHash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/** On Windows A.txt and a.txt are the same file, so the second one gets a different name. */
function choosePath(bucket, key, used) {
  const plain = [FILES, bucket, ...key.split('/')].map((part, i) => (i ? safeSegment(part) : part)).join('/');
  if (!used.has(plain.toLowerCase())) return plain;
  const { dir, name, ext } = path.posix.parse(plain);
  return `${dir}/${name}~${shortHash(key)}${ext}`;
}

function removeEmptyFolders(folder, root) {
  let current = folder;
  while (current !== root && current.startsWith(root + path.sep)) {
    try {
      fs.rmdirSync(current);
    } catch {
      return;
    }
    current = path.dirname(current);
  }
}

// --- Commands beside PostgreSQL -----------------------------------------------------

const shellQuote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;

async function serverFacts(client) {
  const { rows: [facts] } = await client.query(`
    SELECT (SELECT system_identifier::text FROM pg_control_system()) AS id,
           current_user AS "user", current_setting('port') AS port,
           split_part(current_setting('unix_socket_directories'), ',', 1) AS socket`);
  return facts;
}

const login = (facts) => `-w -U ${shellQuote(facts.user)} -h ${shellQuote(facts.socket)} -p ${facts.port}`;

function explainProgramError(error) {
  if (error.code === '42501') return new Error('A mentéshez az adatbázis rendszergazdai felhasználójával kell kapcsolódni.');
  if (error.code === '38000' || /program/i.test(error.message)) {
    return new Error(`Az adatbázis-szerveren hibával állt le a művelet: ${error.detail || error.message}`);
  }
  return error;
}

/** Runs a command beside PostgreSQL and gives back the first line of its output. */
async function runProgram(client, command) {
  try {
    await client.query('CREATE TEMP TABLE IF NOT EXISTS backup_output (line text)');
    await client.query('TRUNCATE backup_output');
    await client.query(`COPY backup_output FROM PROGRAM ${client.escapeLiteral(command)}`);
    return (await client.query('SELECT line FROM backup_output LIMIT 1')).rows[0]?.line ?? '';
  } catch (error) {
    throw explainProgramError(error);
  }
}

const temporaryName = () => `/tmp/home-server-backup-${randomBytes(12).toString('hex')}`;

async function listDatabases(client) {
  const { rows } = await client.query(`
    SELECT datname AS name, pg_database_size(oid)::float8 AS size FROM pg_database
    WHERE NOT datistemplate AND datallowconn ORDER BY datname`);
  return rows;
}

/** Closes the connection when the work is cancelled, so a long command stops too. */
function onAbort(signal, action) {
  signal.throwIfAborted();
  signal.addEventListener('abort', action, { once: true });
  return () => signal.removeEventListener('abort', action);
}

async function dumpDatabase(db, root, name, stamp, signal) {
  return db.withDatabase(name, async (client) => {
    const release = onAbort(signal, () => client.connection.stream.destroy());
    const remote = temporaryName();
    const partial = path.join(root, PARTIAL);
    let made = false;
    try {
      const facts = await serverFacts(client);
      const { rows: roles } = await client.query("SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY 1");
      made = true;
      const output = await runProgram(client, `umask 077; nice -n 19 pg_dump ${login(facts)} -Fc -f ${remote} ${shellQuote(name)} && sha256sum ${remote}`);
      const expected = output.split(' ')[0];

      const hash = createHash('sha256');
      let size = 0;
      const file = await fs.promises.open(partial, 'w', 0o600);
      try {
        for (;;) {
          signal.throwIfAborted();
          const { rows: [{ data }] } = await client.query('SELECT pg_read_binary_file($1, $2, $3) AS data', [remote, size, READ_CHUNK]);
          if (!data.length) break;
          hash.update(data);
          size += data.length;
          await file.write(data);
        }
        await file.sync();
      } finally {
        await file.close();
      }
      if (!size || hash.digest('hex') !== expected) throw new Error(`Hibásan érkezett meg az adatbázis mentése: ${name}`);

      const relative = `${DATABASES}/${safeSegment(name)}/${stamp}.dump`;
      const target = locate(root, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.renameSync(partial, target);
      return { name, stamp, path: relative, size, sha256: expected, roles: roles.map((role) => role.rolname) };
    } finally {
      release();
      if (made) await runProgram(client, `rm -f ${remote}`).catch(() => {});
    }
  });
}

/** The newest ones stay from each database. One that is no longer on the server keeps all of its dumps. */
function pruneDumps(root, index, present, keep) {
  const kept = [];
  const counts = new Map();
  for (const dump of [...index.databases].sort((a, b) => (a.stamp < b.stamp ? 1 : -1))) {
    const count = (counts.get(dump.name) || 0) + 1;
    counts.set(dump.name, count);
    if (count <= keep || !present.has(dump.name)) kept.push(dump);
    else fs.rmSync(locate(root, dump.path), { force: true });
  }
  index.databases = kept;
}

// --- Files -------------------------------------------------------------------------

function listObjects(client, bucket, signal) {
  return new Promise((resolve, reject) => {
    const objects = [];
    const stream = client.listObjectsV2(bucket, '', true);
    const release = onAbort(signal, () => stream.destroy(signal.reason));
    stream.on('data', (item) => objects.push({
      key: item.name,
      size: item.size || 0,
      etag: String(item.etag || '').replaceAll('"', ''),
      modified: item.lastModified ? item.lastModified.toISOString() : null,
    }));
    stream.on('error', (error) => { release(); reject(error); });
    stream.on('end', () => { release(); resolve(objects); });
  });
}

/** Lets through at most the given number of bytes in a second. */
function createThrottle(onBytes, bytesPerSecond) {
  const started = Date.now();
  let passed = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      passed += chunk.length;
      onBytes(chunk.length);
      const wait = (passed / bytesPerSecond) * 1000 - (Date.now() - started);
      if (wait > 5) setTimeout(callback, wait, null, chunk);
      else callback(null, chunk);
    },
  });
}

async function downloadFile(client, root, bucket, item, onBytes, signal) {
  const partial = path.join(root, PARTIAL);
  const source = await client.getObject(bucket, item.key);
  // The file may have changed since the listing.
  const etag = String(source.headers?.etag || item.etag).replaceAll('"', '');
  const expected = Number(source.headers?.['content-length'] ?? item.size);
  const hash = createHash('md5');
  let size = 0;
  const throttle = createThrottle((count) => { size += count; onBytes(count); }, BYTES_PER_SECOND);
  throttle.on('data', (chunk) => hash.update(chunk));
  await pipeline(source, throttle, fs.createWriteStream(partial, { mode: 0o600, flush: true }), { signal });

  if (size !== expected) throw new Error('Nem érkezett meg az egész fájl.');
  // The etag of a file that was uploaded in one part is its MD5 sum.
  if (/^[0-9a-f]{32}$/.test(etag) && hash.digest('hex') !== etag) throw new Error('Hibásan érkezett meg a fájl.');
  return { size, etag, modified: item.modified, type: source.headers?.['content-type'] || 'application/octet-stream' };
}

/** The old copy is kept for a while when the file was replaced or deleted on the server. */
function setAside(root, index, bucket, key, stamp, now) {
  const entry = index.files[bucket][key];
  const from = locate(root, entry.path);
  if (fs.existsSync(from)) {
    const relative = `${DELETED}/${stamp}/${entry.path.slice(FILES.length + 1)}`;
    const target = locate(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(from, target);
    index.deleted.push({ ...entry, path: relative, bucket, key, at: now });
    removeEmptyFolders(path.dirname(from), path.join(root, FILES));
  }
  delete index.files[bucket][key];
}

function pruneDeleted(root, index, keepDays, now) {
  index.deleted = index.deleted.filter((entry) => {
    if (now - entry.at < keepDays * DAY) return true;
    const file = locate(root, entry.path);
    fs.rmSync(file, { force: true });
    removeEmptyFolders(path.dirname(file), path.join(root, DELETED));
    return false;
  });
}

function countFiles(index) {
  let count = 0;
  let size = 0;
  for (const files of Object.values(index.files)) {
    for (const entry of Object.values(files)) {
      count += 1;
      size += entry.size;
    }
  }
  return { count, size };
}

// --- Backup ------------------------------------------------------------------------

/** What is on the server now, for choosing what to save. */
async function estimate({ db, client }, signal) {
  const databases = await db.withDatabase('postgres', listDatabases);
  const buckets = [];
  for (const { name } of await client.listBuckets()) {
    const objects = await listObjects(client, name, signal);
    buckets.push({ name, count: objects.length, size: objects.reduce((sum, item) => sum + item.size, 0) });
  }
  return { databases, buckets };
}

async function freeSpace(folder) {
  const stats = await fs.promises.statfs(folder);
  return stats.bavail * stats.bsize;
}

async function run({ db, client, root, skip = [], keepDumps, keepDays, confirmed = false, onProgress, signal }) {
  const index = readIndex(root);
  const now = Date.now();
  const stamp = timeStamp(new Date(now));
  fs.rmSync(path.join(root, PARTIAL), { force: true });

  onProgress({ phase: 'compare' });
  const { facts, databases } = await db.withDatabase('postgres', async (connection) => {
    // What an interrupted backup may have left there.
    await runProgram(connection, "find /tmp -maxdepth 1 -name 'home-server-backup-*' -mmin +720 -exec rm -f {} + 2>/dev/null || true");
    return { facts: await serverFacts(connection), databases: await listDatabases(connection) };
  });

  // An error in any listing stops the backup, so a missing answer never looks like deleted files.
  const wanted = [];
  const present = {};
  for (const { name } of await client.listBuckets()) {
    if (skip.includes(name)) continue;
    present[name] = await listObjects(client, name, signal);
  }
  const missing = [];
  for (const [bucket, files] of Object.entries(index.files)) {
    if (skip.includes(bucket)) continue;
    const keys = new Set((present[bucket] || []).map((item) => item.key));
    for (const key of Object.keys(files)) if (!keys.has(key)) missing.push({ bucket, key });
  }

  // After a reinstallation or a fault the server can be empty. Then the backup is worth more than what is there.
  if (!confirmed) {
    const saved = Object.entries(index.files)
      .filter(([bucket]) => !skip.includes(bucket))
      .reduce((sum, [, files]) => sum + Object.keys(files).length, 0);
    if (index.server && index.server !== facts.id) throw new Question('other-server');
    if (saved && (missing.length === saved || (missing.length >= 10 && missing.length > saved / 2))) {
      throw new Question('many-missing', { missing: missing.length, saved });
    }
  }

  for (const [bucket, items] of Object.entries(present)) {
    for (const item of items) {
      const entry = index.files[bucket]?.[item.key];
      const same = entry && entry.etag === item.etag && entry.size === item.size
        && fs.statSync(locate(root, entry.path), { throwIfNoEntry: false })?.size === entry.size;
      if (!same) wanted.push({ bucket, item });
    }
  }
  const total = wanted.reduce((sum, { item }) => sum + item.size, 0);
  const free = await freeSpace(root);
  if (total + KEEP_FREE > free) {
    throw Object.assign(new Error('Nincs elég szabad hely a mentéshez.'), { space: { needed: total + KEEP_FREE, free } });
  }

  index.server = facts.id;
  for (const [position, { name }] of databases.entries()) {
    onProgress({ phase: 'databases', name, done: position, total: databases.length });
    index.databases.push(await dumpDatabase(db, root, name, stamp, signal));
    writeIndex(root, index);
  }
  pruneDumps(root, index, new Set(databases.map(({ name }) => name)), keepDumps);
  writeIndex(root, index);

  for (const { bucket, key } of missing) setAside(root, index, bucket, key, stamp, now);
  writeIndex(root, index);

  const used = new Set(Object.values(index.files).flatMap((files) => Object.values(files).map((entry) => entry.path.toLowerCase())));
  const failed = [];
  let inARow = 0;
  let copied = 0;
  let copiedBytes = 0;
  let saved = Date.now();
  try {
    for (const [position, { bucket, item }] of wanted.entries()) {
      signal.throwIfAborted();
      const before = copiedBytes;
      const report = () => onProgress({
        phase: 'files', name: `${bucket}/${item.key}`, done: copiedBytes, total, position: position + 1, count: wanted.length,
      });
      report();
      try {
        const entry = await downloadFile(client, root, bucket, item, (count) => { copiedBytes += count; report(); }, signal);
        index.files[bucket] ??= {};
        const old = index.files[bucket][item.key];
        const target = old?.path || choosePath(bucket, item.key, used);
        // A copy that only got lost here has no older version to keep.
        if (old && old.etag !== entry.etag) setAside(root, index, bucket, item.key, stamp, now);
        fs.mkdirSync(path.dirname(locate(root, target)), { recursive: true });
        fs.renameSync(path.join(root, PARTIAL), locate(root, target));
        if (entry.modified) fs.utimesSync(locate(root, target), new Date(), new Date(entry.modified));
        index.files[bucket][item.key] = { path: target, ...entry };
        used.add(target.toLowerCase());
        copied += 1;
        inARow = 0;
      } catch (error) {
        signal.throwIfAborted();
        copiedBytes = before + item.size;
        // Deleted on the server since the listing: the next backup will handle it.
        if (error.code === 'NoSuchKey' || error.code === 'NotFound') continue;
        if (error.code === 'ENOSPC') throw new Error('Megtelt a lemez, ahova a mentés készül.');
        failed.push({ name: `${bucket}/${item.key}`, message: error.message });
        inARow += 1;
        if (inARow >= MAX_FAILURES_IN_A_ROW) throw new Error(`Egymás után több fájlt sem sikerült menteni: ${error.message}`);
      }
      if (Date.now() - saved > SAVE_INDEX_MS) {
        writeIndex(root, index);
        saved = Date.now();
      }
    }
    pruneDeleted(root, index, keepDays, now);
  } finally {
    fs.rmSync(path.join(root, PARTIAL), { force: true });
    writeIndex(root, index);
  }
  return { databases: databases.length, copied, copiedBytes, removed: missing.length, failed, ...countFiles(index) };
}

// --- Restore -----------------------------------------------------------------------

const quoteName = (name) => `"${name.replaceAll('"', '""')}"`;

function newName(name, ending) {
  let base = name;
  while (Buffer.byteLength(base + ending) > 63) base = [...base].slice(0, -1).join('');
  return base + ending;
}

/**
 * Restores a dump into a new database. With replace it then takes the name of the present one, which is
 * kept under another name, so nothing gets lost either way.
 */
async function restoreDatabase({ db, root, name, stamp, replace, onProgress, signal }) {
  const dump = readIndex(root).databases.find((item) => item.name === name && item.stamp === stamp);
  if (!dump) throw new Error('Ez a mentés már nincs meg.');
  const data = await fs.promises.readFile(locate(root, dump.path));
  if (createHash('sha256').update(data).digest('hex') !== dump.sha256) {
    throw new Error('Ez a mentés megsérült, ezért nem állítom vissza. Válassz egy másik időpontot.');
  }

  const suffix = timeStamp().replaceAll('-', '').replace(/_(\d{6}).*/, '_$1');
  return db.withDatabase(name === 'postgres' ? 'template1' : 'postgres', async (client) => {
    const release = onAbort(signal, () => client.connection.stream.destroy());
    const remote = temporaryName();
    const facts = await serverFacts(client);
    const exists = async (database) => (
      (await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount > 0
    );
    const present = await exists(name);
    const target = present ? newName(name, `_backup_${suffix}`) : name;
    let created = false;
    let sent = false;
    try {
      await client.query('CREATE TEMP TABLE backup_input (n int, data bytea)');
      for (let start = 0, n = 0; start < data.length; start += RESTORE_CHUNK, n += 1) {
        onProgress({ phase: 'send', name, done: start, total: data.length });
        await client.query('INSERT INTO backup_input VALUES ($1, $2)', [n, data.subarray(start, start + RESTORE_CHUNK)]);
      }
      sent = true;
      await client.query(`COPY (SELECT replace(encode(data, 'base64'), chr(10), '') FROM backup_input ORDER BY n)
        TO PROGRAM ${client.escapeLiteral(`umask 077; base64 -d > ${remote}`)}`);
      const [arrived] = (await runProgram(client, `sha256sum ${remote}`)).split(' ');
      if (arrived !== dump.sha256) throw new Error('A mentés hibásan ért át a szerverre.');

      onProgress({ phase: 'restore', name });
      // On a new server the owners may not exist yet. They cannot sign in until someone gives them a password.
      for (const role of dump.roles) {
        const { rowCount } = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
        if (!rowCount) await client.query(`CREATE ROLE ${quoteName(role)} NOLOGIN`);
      }
      await client.query(`CREATE DATABASE ${quoteName(target)} TEMPLATE template0`);
      created = true;
      await runProgram(client, `nice -n 19 pg_restore ${login(facts)} --exit-on-error -d ${shellQuote(target)} ${remote}`);
      if (!present || !replace) return { database: target };

      const old = newName(name, `_old_${suffix}`);
      await swapDatabases(client, name, old, target);
      created = false;
      return { database: name, old };
    } catch (error) {
      if (created && !signal.aborted) await client.query(`DROP DATABASE ${quoteName(target)} WITH (FORCE)`).catch(() => {});
      signal.throwIfAborted();
      throw explainProgramError(error);
    } finally {
      release();
      if (sent) await runProgram(client, `rm -f ${remote}`).catch(() => {});
    }
  });
}

async function swapDatabases(client, name, old, target) {
  const rename = (from, to) => client.query(`ALTER DATABASE ${quoteName(from)} RENAME TO ${quoteName(to)}`);
  const allow = (database, value) => client.query(`ALTER DATABASE ${quoteName(database)} ALLOW_CONNECTIONS ${value}`);
  await allow(name, false);
  let current = name;
  try {
    await client.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1', [name]);
    // The connections need a moment to close.
    for (let attempt = 0; ; attempt += 1) {
      try {
        await rename(name, old);
        break;
      } catch (error) {
        if (error.code !== '55006' || attempt >= 20) throw error;
        await new Promise((resolve) => { setTimeout(resolve, 250); });
      }
    }
    current = old;
    try {
      await rename(target, name);
    } catch (error) {
      await rename(old, name);
      current = name;
      throw error;
    }
  } finally {
    await allow(current, true);
  }
}

async function findMissing({ client, root, signal }) {
  const index = readIndex(root);
  const buckets = new Set((await client.listBuckets()).map(({ name }) => name));
  const missing = [];
  for (const [bucket, files] of Object.entries(index.files)) {
    const present = new Set(buckets.has(bucket) ? (await listObjects(client, bucket, signal)).map((item) => item.key) : []);
    for (const [key, entry] of Object.entries(files)) if (!present.has(key)) missing.push({ bucket, key, ...entry });
  }
  return missing;
}

async function uploadFile(client, root, { bucket, key, path: relative, size, type }) {
  const file = locate(root, relative);
  if (fs.statSync(file, { throwIfNoEntry: false })?.size !== size) throw new Error('Ez a fájl hiányzik a mentésből, vagy megváltozott.');
  if (!await client.bucketExists(bucket)) await client.makeBucket(bucket, 'us-east-1');
  await client.fPutObject(bucket, key, file, { 'content-type': type });
}

/** Puts back the files that are not on the server. What is there is never overwritten. */
async function restoreMissing({ client, root, onProgress, signal }) {
  const missing = await findMissing({ client, root, signal });
  const total = missing.reduce((sum, item) => sum + item.size, 0);
  const failed = [];
  let done = 0;
  for (const [position, item] of missing.entries()) {
    signal.throwIfAborted();
    onProgress({ phase: 'upload', name: `${item.bucket}/${item.key}`, done, total, position: position + 1, count: missing.length });
    try {
      await uploadFile(client, root, item);
    } catch (error) {
      failed.push({ name: `${item.bucket}/${item.key}`, message: error.message });
      if (failed.length >= MAX_FAILURES_IN_A_ROW && failed.length === position + 1) throw error;
    }
    done += item.size;
  }
  return { uploaded: missing.length - failed.length, failed };
}

/** Puts back a deleted or replaced file. If the name is taken, it gets a new one next to it. */
async function restoreDeleted({ client, root, file, onProgress }) {
  const entry = readIndex(root).deleted.find((item) => item.path === file);
  if (!entry) throw new Error('Ez a mentés már nincs meg.');
  onProgress({ phase: 'upload', name: `${entry.bucket}/${entry.key}`, done: 0, total: entry.size, position: 1, count: 1 });
  const taken = async (key) => {
    try {
      await client.statObject(entry.bucket, key);
      return true;
    } catch (error) {
      if (['NotFound', 'NoSuchKey', 'NoSuchBucket'].includes(error.code)) return false;
      throw error;
    }
  };
  let { key } = entry;
  if (await taken(key)) {
    const { dir, name, ext } = path.posix.parse(key);
    key = `${dir ? `${dir}/` : ''}${name} (${timeStamp(new Date(entry.at))})${ext}`;
    if (await taken(key)) throw new Error('Ez a változat már vissza van állítva.');
  }
  await uploadFile(client, root, { ...entry, key });
  return { bucket: entry.bucket, key };
}

module.exports = {
  Question, hasBackup, emptyIndex, readIndex, writeIndex, countFiles, estimate, freeSpace, run,
  restoreDatabase, findMissing, restoreMissing, restoreDeleted, safeSegment, choosePath,
};
