// Runs Node.js projects: it lives in the "projektek" container and the Home Server app controls it.
//
// Each project runs as its own user, so it cannot see the files of the others or the secret.
// This program runs as root and therefore never writes into a project folder directly:
// a link placed there could lead somewhere else. The user of the project does the copying.
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { StringDecoder } = require('node:string_decoder');
const { setTimeout: delay } = require('node:timers/promises');

const DATA = process.env.PROJECTS_DATA || '/data';
const SECRET_FILE = process.env.PROJECTS_SECRET || '/run/titok';
const PORT = 8092;
const PROJECTS = path.join(DATA, 'projektek');
const STAGING = path.join(DATA, 'feltoltes');
const STATE = path.join(DATA, 'allapot.json');

const FIRST_UID = 20001;
const MB = 1024 * 1024;
const MAX_BYTES = 1024 * MB;
const MAX_FILES = 20000;
const MAX_HEADER = 8192;
const KEEP_FREE = 5 * 1024 * MB;
const MAX_LINES = 1000;
const MAX_LINE = 2000;
const STOP_MS = 8000;
// The limit of the container works only if the kernel of the Pi has it enabled, so it is watched here too.
const PROJECT_MEMORY = 1024 * MB;
// Below the 2 GB limit of the container, so that the runner steps in first.
const TOTAL_MEMORY = 1792 * MB;
const MEMORY_CHECK_MS = 1000;
// After quick repeated crashes it waits longer and longer, and finally gives up.
const RETRY_SECONDS = [5, 10, 20, 40, 80, 160, 300, 300];
const STABLE_MS = 60000;
const ENTRIES = ['index', 'bot', 'main', 'app', 'server', 'src/index', 'src/bot', 'src/main']
  .flatMap((name) => ['.js', '.mjs', '.cjs', '.ts'].map((extension) => name + extension));

class Refusal extends Error {
  constructor(code, status = 409) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');

// --- Copying from the upload (runs as the user of the project) -------------------

function hashFile(file) {
  try {
    return hash(fs.readFileSync(file));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function listFiles(root) {
  return fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)));
}

// Files that the program changed since the last upload (a data file, for example)
// are neither overwritten nor deleted by an update.
function applyUpload(staging, folder) {
  const target = path.join(folder, 'app');
  const manifestPath = path.join(folder, 'feltoltve.json');
  const old = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
  const next = {};
  const kept = [];
  for (const name of ['app', 'home', 'tmp']) fs.mkdirSync(path.join(folder, name), { recursive: true });

  for (const name of listFiles(staging)) {
    const file = path.join(target, name);
    const wanted = hashFile(path.join(staging, name));
    const current = hashFile(file);
    const own = name === 'package.json' || name === 'package-lock.json';
    if (!own && current && current !== wanted && current !== old[name]) {
      kept.push(name);
      if (old[name]) next[name] = old[name];
      continue;
    }
    next[name] = wanted;
    if (current === wanted) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(path.join(staging, name), `${file}.new`);
    fs.renameSync(`${file}.new`, file);
  }
  for (const [name, value] of Object.entries(old)) {
    const file = path.join(target, name);
    if (!(name in next) && hashFile(file) === value) fs.rmSync(file);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(next));
  process.stdout.write(JSON.stringify(kept));
}

if (process.argv[2] === 'copy') {
  applyUpload(process.argv[3], process.argv[4]);
  process.exit(0);
}

// --- State ----------------------------------------------------------------------

function writeState() {
  const saved = Object.fromEntries([...projects].map(([id, project]) => [id, project.saved]));
  fs.writeFileSync(`${STATE}.new`, JSON.stringify({ nextUid, projects: saved }), { mode: 0o600 });
  fs.renameSync(`${STATE}.new`, STATE);
}

const projects = new Map();
let nextUid = FIRST_UID;

function environment(folder) {
  return {
    PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: path.join(folder, 'home'),
    TMPDIR: path.join(folder, 'tmp'),
    LANG: 'C.UTF-8',
    TZ: process.env.TZ || 'Europe/Budapest',
    npm_config_update_notifier: 'false',
    npm_config_audit: 'false',
    npm_config_fund: 'false',
  };
}

// --- One project ----------------------------------------------------------------

class Project {
  constructor(id, saved) {
    this.id = id;
    this.saved = saved;
    this.folder = path.join(PROJECTS, id);
    this.phase = 'stopped';
    this.reason = null;
    this.startedAt = null;
    this.restarts = 0;
    this.active = null;
    this.busy = false;
    this.lines = [];
    this.nextLine = 1;
  }

  log(kind, text) {
    this.lines.push({ n: this.nextLine, time: Date.now(), kind, text });
    this.nextLine += 1;
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
  }

  capture(stream, kind) {
    const decoder = new StringDecoder('utf8');
    let rest = '';
    const write = (text) => {
      // Color codes would only be unreadable characters in the log.
      const clean = text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r$/, '');
      this.log(kind, clean.length > MAX_LINE ? `${clean.slice(0, MAX_LINE)}…` : clean);
    };
    stream.on('data', (chunk) => {
      const parts = (rest + decoder.write(chunk)).split('\n');
      rest = parts.pop();
      parts.forEach(write);
      if (rest.length > MAX_LINE) {
        write(rest);
        rest = '';
      }
    });
    stream.on('end', () => {
      if (rest) write(rest);
    });
  }

  spawn(command, extra = {}) {
    return spawn(command[0], command.slice(1), {
      cwd: extra.cwd || path.join(this.folder, 'app'),
      uid: this.saved.uid,
      gid: this.saved.uid,
      env: { ...environment(this.folder), ...extra.env },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
  }

  // Also stops the processes that a stopped or exited program left behind.
  sweep() {
    return new Promise((resolve) => {
      this.spawn(['/bin/sh', '-c', 'kill -9 -1'], { cwd: '/' }).on('error', resolve).on('close', resolve);
    });
  }

  async run(command, signal, env) {
    signal.throwIfAborted();
    const child = this.spawn(command, { env });
    this.capture(child.stdout, 'out');
    this.capture(child.stderr, 'err');
    let timer = null;
    const kill = (name) => {
      try {
        process.kill(-child.pid, name);
      } catch {
        // It has exited in the meantime.
      }
    };
    const onAbort = () => {
      kill('SIGTERM');
      timer = setTimeout(() => kill('SIGKILL'), STOP_MS);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (value, killedBy) => resolve(value ?? killedBy));
      });
      signal.throwIfAborted();
      return code;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      await this.sweep();
    }
  }

  fail(reason) {
    this.phase = 'failed';
    this.reason = reason;
    this.log('info', `failed:${reason}`);
  }

  async prepare(signal) {
    const { saved } = this;
    if (saved.dependencies && saved.installed !== saved.dependencies) {
      this.phase = 'installing';
      this.log('info', 'install');
      const plain = ['npm', 'install', '--no-package-lock'];
      let code = await this.run(saved.locked ? ['npm', 'ci'] : plain, signal);
      // npm ci refuses to install if package-lock.json does not match package.json.
      if (code !== 0 && saved.locked) code = await this.run(plain, signal);
      if (code !== 0) return 'install';
      saved.installed = saved.dependencies;
      writeState();
    }
    if (saved.build && saved.built !== saved.updated) {
      this.phase = 'installing';
      this.log('info', 'build');
      if (await this.run(['npm', 'run', 'build'], signal) !== 0) return 'build';
      saved.built = saved.updated;
      writeState();
    }
    return null;
  }

  async loop(signal) {
    const problem = await this.prepare(signal);
    if (problem) {
      this.fail(problem);
      return;
    }
    for (let crashes = 0; ;) {
      this.phase = 'running';
      this.startedAt = Date.now();
      this.log('info', 'start');
      const code = await this.run(this.saved.command, signal, { NODE_ENV: 'production' });
      const ran = Date.now() - this.startedAt;
      this.log('info', `exit:${code}`);
      if (code === 0) {
        this.phase = 'finished';
        this.saved.wanted = false;
        writeState();
        return;
      }
      crashes = ran > STABLE_MS ? 1 : crashes + 1;
      if (crashes > RETRY_SECONDS.length) {
        this.fail('crash');
        return;
      }
      this.phase = 'waiting';
      this.restarts += 1;
      this.log('info', `retry:${RETRY_SECONDS[crashes - 1]}`);
      await delay(RETRY_SECONDS[crashes - 1] * 1000, null, { signal });
    }
  }

  start() {
    if (this.active) return;
    const controller = new AbortController();
    this.reason = null;
    this.restarts = 0;
    this.phase = 'installing';
    const done = this.loop(controller.signal).catch((error) => {
      if (controller.signal.aborted) {
        this.phase = 'stopped';
        this.log('info', 'stopped');
        return;
      }
      console.error(`${this.id}: ${error.message}`);
      this.fail('crash');
    }).finally(() => {
      this.active = null;
      this.startedAt = null;
    });
    this.active = { controller, done };
  }

  async halt() {
    const { active } = this;
    active?.controller.abort();
    await active?.done;
  }

  setWanted(wanted) {
    this.saved.wanted = wanted;
    writeState();
  }

  // Only one operation at a time may run on a project.
  async exclusive(action) {
    if (this.busy) throw new Refusal('busy');
    this.busy = true;
    try {
      return await action();
    } finally {
      this.busy = false;
    }
  }

  async apply(staging) {
    const child = this.spawn([process.execPath, __filename, 'copy', staging, this.folder], { cwd: '/' });
    const chunks = [];
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.pipe(process.stderr);
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    if (code !== 0) throw new Refusal('copy', 500);
    return JSON.parse(Buffer.concat(chunks).toString());
  }

  describe(memory) {
    return {
      id: this.id,
      name: this.saved.name,
      phase: this.phase,
      reason: this.reason,
      seconds: this.phase === 'running' ? Math.floor((Date.now() - this.startedAt) / 1000) : null,
      restarts: this.restarts,
      memory: memory.get(this.saved.uid) || 0,
      updated: this.saved.updated,
    };
  }
}

// Memory added up per user, based on /proc.
function readMemory() {
  const total = new Map();
  for (const name of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const status = fs.readFileSync(`/proc/${name}/status`, 'utf8');
      const uid = Number(/^Uid:\s+(\d+)/m.exec(status)[1]);
      const size = Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1] || 0) * 1024;
      total.set(uid, (total.get(uid) || 0) + size);
    } catch {
      // It has exited in the meantime.
    }
  }
  return total;
}

// A project that uses too much is stopped, and restarts after a wait like after a crash.
function watchMemory() {
  const memory = readMemory();
  const used = [...projects.values()]
    .filter((project) => project.active)
    .map((project) => ({ project, size: memory.get(project.saved.uid) || 0 }))
    .sort((a, b) => b.size - a.size);
  let total = used.reduce((sum, { size }) => sum + size, 0);
  for (const { project, size } of used) {
    if (size <= PROJECT_MEMORY && total <= TOTAL_MEMORY) break;
    project.log('info', 'memory');
    project.sweep();
    total -= size;
  }
}

// --- Upload ---------------------------------------------------------------------

function safePath(root, name) {
  const parts = typeof name === 'string' ? name.split('/') : [];
  if (!parts.length || /[\\\0]/.test(name) || parts.some((part) => !part || part === '.' || part === '..')) {
    throw new Refusal('upload', 400);
  }
  return path.join(root, ...parts);
}

// The body has a {"path","size"} line and the bytes for each file, and an {"end":true} line at the end.
async function receive(request, root, expected) {
  let buffer = Buffer.alloc(0);
  let file = null;
  let left = 0;
  let total = 0;
  let count = 0;
  let ended = false;
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
      while (buffer.length) {
        if (ended) throw new Refusal('upload', 400);
        if (file) {
          const part = buffer.subarray(0, left);
          await file.writeFile(part);
          left -= part.length;
          buffer = buffer.subarray(part.length);
        } else {
          const end = buffer.indexOf(0x0a);
          if (end < 0) {
            if (buffer.length > MAX_HEADER) throw new Refusal('upload', 400);
            break;
          }
          const header = JSON.parse(buffer.toString('utf8', 0, end));
          buffer = buffer.subarray(end + 1);
          if (header.end === true) {
            ended = true;
            continue;
          }
          const target = safePath(root, header.path);
          if (!Number.isSafeInteger(header.size) || header.size < 0) throw new Refusal('upload', 400);
          total += header.size;
          count += 1;
          if (total > expected || count > MAX_FILES) throw new Refusal('size', 413);
          await fs.promises.mkdir(path.dirname(target), { recursive: true });
          file = await fs.promises.open(target, 'wx', 0o644);
          left = header.size;
        }
        if (file && left === 0) {
          await file.close();
          file = null;
        }
      }
    }
  } catch (error) {
    if (error instanceof Refusal) throw error;
    console.error(`Upload: ${error.message}`);
    throw new Refusal('upload', 400);
  } finally {
    await file?.close();
  }
  if (!ended || !count) throw new Refusal('upload', 400);
}

// What to install and how to start it, read from the uploaded, still untouched files.
function inspect(root) {
  const read = (name) => {
    const file = path.join(root, name);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  };
  const text = read('package.json');
  const lock = read('package-lock.json');
  let manifest = {};
  if (text) {
    try {
      manifest = JSON.parse(text.toString('utf8').replace(/^\ufeff/, ''));
      if (!manifest || typeof manifest !== 'object') throw new Error();
    } catch {
      throw new Refusal('package', 400);
    }
  }
  const entry = ENTRIES.find((name) => fs.existsSync(path.join(root, name)));
  let command = null;
  if (manifest.scripts?.start) command = ['npm', 'start'];
  else if (typeof manifest.main === 'string') command = ['node', path.posix.join('.', manifest.main)];
  else if (entry) command = ['node', entry];
  if (!command) throw new Refusal('nostart', 400);
  return {
    command,
    build: Boolean(manifest.scripts?.build),
    locked: Boolean(lock),
    dependencies: text ? hash(Buffer.concat([text, Buffer.from('\0'), lock || Buffer.alloc(0)])) : null,
  };
}

async function upload(request, url, existing) {
  const size = Number(url.searchParams.get('size'));
  if (!Number.isSafeInteger(size) || size < 0) throw new Refusal('upload', 400);
  const disk = await fs.promises.statfs(DATA);
  if (size > MAX_BYTES) throw new Refusal('size', 413);
  if (disk.bavail * disk.bsize < size * 2 + KEEP_FREE) throw new Refusal('space', 507);

  const name = (url.searchParams.get('name') || '').trim();
  const taken = () => [...projects.values()].some((project) => project.saved.name.toLowerCase() === name.toLowerCase());
  if (!existing) {
    if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name)) throw new Refusal('name', 400);
    if (taken()) throw new Refusal('exists');
  }

  const staging = path.join(STAGING, crypto.randomBytes(16).toString('hex'));
  await fs.promises.mkdir(staging, { mode: 0o755 });
  try {
    await receive(request, staging, size);
    const details = { ...inspect(staging), updated: Date.now() };

    let project = existing;
    if (!project) {
      if (taken()) throw new Refusal('exists');
      const id = crypto.randomBytes(6).toString('hex');
      project = new Project(id, { name, uid: nextUid, wanted: false });
      nextUid += 1;
      projects.set(id, project);
      writeState();
      await fs.promises.mkdir(project.folder, { mode: 0o700 });
      await fs.promises.chown(project.folder, project.saved.uid, project.saved.uid);
    }
    return await project.exclusive(async () => {
      await project.halt();
      try {
        const kept = await project.apply(staging);
        Object.assign(project.saved, details, { wanted: true });
        writeState();
        project.start();
        return { id: project.id, kept };
      } catch (error) {
        if (!existing) await erase(project);
        else project.fail('copy');
        throw error;
      }
    });
  } finally {
    await fs.promises.rm(staging, { recursive: true, force: true });
  }
}

async function erase(project) {
  projects.delete(project.id);
  writeState();
  await fs.promises.rm(project.folder, { recursive: true, force: true });
}

// --- Requests -------------------------------------------------------------------

const secretHash = Buffer.from(hash(fs.readFileSync(SECRET_FILE, 'utf8').trim()));

function allowed(request) {
  const given = Buffer.from(hash((request.headers.authorization || '').replace(/^Bearer /, '')));
  return crypto.timingSafeEqual(given, secretHash);
}

const ACTIONS = {
  start: async (project) => {
    project.setWanted(true);
    project.start();
  },
  stop: async (project) => {
    project.setWanted(false);
    await project.halt();
    project.phase = 'stopped';
  },
  restart: async (project) => {
    project.setWanted(true);
    await project.halt();
    project.start();
  },
};

async function answer(request) {
  const url = new URL(request.url, 'http://localhost');
  const [collection, id, action, ...rest] = url.pathname.slice(1).split('/');
  if (collection !== 'projects' || rest.length) throw new Refusal('unknown', 404);

  if (!id) {
    if (request.method === 'POST') return upload(request, url, null);
    const memory = readMemory();
    return { projects: [...projects.values()].map((project) => project.describe(memory)) };
  }

  const project = projects.get(id);
  if (!project) throw new Refusal('missing', 404);
  if (request.method === 'GET' && action === 'log') {
    const after = Number(url.searchParams.get('after')) || 0;
    // After a restart the line numbers begin again.
    const from = after >= project.nextLine ? 0 : after;
    return { lines: project.lines.filter((line) => line.n > from), reset: from !== after };
  }
  if (request.method === 'POST' && action === 'upload') return upload(request, url, project);
  if (request.method === 'POST' && Object.hasOwn(ACTIONS, action)) {
    await project.exclusive(() => ACTIONS[action](project));
    return {};
  }
  if (request.method === 'DELETE' && !action) {
    await project.exclusive(async () => {
      await project.halt();
      await project.sweep();
      await erase(project);
    });
    return {};
  }
  throw new Refusal('unknown', 404);
}

const server = http.createServer(async (request, response) => {
  let status = 200;
  let content;
  try {
    if (!allowed(request)) throw new Refusal('token', 403);
    content = await answer(request);
  } catch (error) {
    if (!(error instanceof Refusal)) console.error(error);
    status = error.status || 500;
    content = { error: error instanceof Refusal ? error.code : 'internal' };
  }
  const body = JSON.stringify(content);
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(body);
  // After a refused upload the rest is read too, otherwise the answer could get lost.
  request.resume();
});
// A big upload can take longer than the default five minutes.
server.requestTimeout = 60 * 60 * 1000;

function load() {
  process.umask(0o022);
  fs.mkdirSync(PROJECTS, { recursive: true, mode: 0o711 });
  fs.rmSync(STAGING, { recursive: true, force: true });
  fs.mkdirSync(STAGING, { mode: 0o711 });
  if (!fs.existsSync(STATE)) return;
  const saved = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  nextUid = saved.nextUid;
  for (const [id, details] of Object.entries(saved.projects)) projects.set(id, new Project(id, details));
}

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close();
  await Promise.all([...projects.values()].map((project) => project.halt()));
  process.exit(0);
}

load();
setInterval(watchMemory, MEMORY_CHECK_MS);
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
server.listen(PORT, () => {
  console.log(`The runner has started, projects: ${projects.size}.`);
  for (const project of projects.values()) {
    if (project.saved.wanted && project.saved.command) project.start();
  }
});
