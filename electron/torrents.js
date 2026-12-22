const fs = require('fs');
const http = require('http');
const path = require('path');
const { randomUUID } = require('crypto');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const gateway = require('./gateway');

// qBittorrent accepts only requests that are addressed to this address.
const HOST = '127.0.0.1:8090';
const TIMEOUT_MS = 20000;
const MAX_TORRENT = 10 * 1024 * 1024;

let service = null;
let manager = null;
let cookie = '';

function usable(details) {
  return details?.reachable && details.port ? details : null;
}

// The storage manager is a separate service, older installations do not have it.
function connect(details, managerDetails) {
  service = usable(details);
  manager = usable(managerDetails);
  cookie = '';
  return service
    ? { ok: true }
    : { ok: false, installed: Boolean(details) };
}

function disconnect() {
  service = null;
  manager = null;
  cookie = '';
}

function request(port, options, body) {
  return new Promise((resolve, reject) => {
    const sent = http.request({
      host: '127.0.0.1',
      port,
      timeout: TIMEOUT_MS,
      ...options,
      headers: { ...options.headers, ...(body && { 'Content-Length': body.length }) },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        text: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    sent.on('timeout', () => sent.destroy(new Error('A torrent kliens nem válaszolt.')));
    sent.on('error', (error) => reject(
      error.code ? new Error('A torrent kliens most nem érhető el.') : error,
    ));
    sent.end(body);
  });
}

async function send(method, route, body, type) {
  if (!service) throw new Error('Nincs kapcsolat a torrent klienssel.');
  return request(service.port, {
    method,
    path: `/api/v2/${route}`,
    headers: {
      Host: HOST,
      Referer: `http://${HOST}`,
      ...(cookie && { Cookie: cookie }),
      ...(body && { 'Content-Type': type }),
    },
  }, body);
}

function encodeForm(values) {
  return Buffer.from(new URLSearchParams(values).toString());
}

const FORM = 'application/x-www-form-urlencoded';

async function login() {
  cookie = '';
  const reply = await send('POST', 'auth/login', encodeForm({
    username: service.user,
    password: service.password,
  }), FORM);
  const received = reply.headers['set-cookie']?.[0]?.split(';')[0];
  if (reply.status >= 300 || !received) throw new Error('A torrent kliens elutasította a belépést.');
  cookie = received;
}

async function call(method, route, body, type) {
  if (!cookie) await login();
  let reply = await send(method, route, body, type);
  // The session can expire, for example when the client restarts.
  if (reply.status === 401 || reply.status === 403) {
    await login();
    reply = await send(method, route, body, type);
  }
  return reply;
}

async function get(route) {
  const reply = await call('GET', route);
  if (reply.status !== 200) throw new Error('A torrent kliens elutasította a kérést.');
  return JSON.parse(reply.text);
}

async function post(route, values) {
  const reply = await call('POST', route, encodeForm(values), FORM);
  if (reply.status >= 300) throw new Error('A torrent kliens elutasította a kérést.');
}

const SPACE_ERRORS = {
  busy: 'Már folyamatban van egy átméretezés.',
  size: 'Ekkora hely most nem foglalható le. Frissült a lehetséges legkisebb és legnagyobb méret.',
  space: 'A kisebbítéshez most nincs elég szabad hely a Pi-n, mert közben a réginek és az újnak is el kell férnie.',
};

async function askManager(method, content) {
  if (!manager) throw new Error('A tárhely átméretezéséhez frissíteni kell a Pi-n futó szolgáltatást.');
  const body = content && Buffer.from(JSON.stringify(content));
  const reply = await request(manager.port, {
    method,
    path: '/',
    headers: { Authorization: `Bearer ${manager.password}` },
  }, body);
  const answer = JSON.parse(reply.text);
  if (reply.status !== 200) {
    throw new Error(SPACE_ERRORS[answer.error] || 'A Pi elutasította a kérést.');
  }
  return answer;
}

// An error of the storage manager must not hide the list of torrents.
async function space() {
  if (!manager) return null;
  try {
    return await askManager('GET');
  } catch {
    return null;
  }
}

const resize = (size) => askManager('POST', { size });

async function settings() {
  const values = await get('app/preferences');
  return { activeDownloads: values.max_active_downloads };
}

async function saveSettings({ uploadLimit, downloadLimit, activeDownloads }) {
  await post('transfer/setUploadLimit', { limit: String(uploadLimit) });
  await post('transfer/setDownloadLimit', { limit: String(downloadLimit) });
  await post('app/setPreferences', { json: JSON.stringify({ max_active_downloads: activeDownloads }) });
}

async function list() {
  // The client is stopped during a resize, but the state of the storage is needed then too.
  const reserved = await space();
  if (reserved?.target) return { space: reserved };
  const data = await get('sync/maindata?rid=0');
  const torrents = Object.entries(data.torrents || {}).map(([hash, torrent]) => ({
    hash,
    name: torrent.name,
    size: torrent.size,
    state: torrent.state,
    progress: torrent.progress,
    downloadSpeed: torrent.dlspeed,
    uploadSpeed: torrent.upspeed,
    uploaded: torrent.uploaded,
    ratio: torrent.ratio,
    seedingTime: torrent.seeding_time,
    addedOn: torrent.added_on,
  }));
  torrents.sort((a, b) => b.addedOn - a.addedOn);
  return {
    torrents,
    downloadSpeed: data.server_state.dl_info_speed,
    uploadSpeed: data.server_state.up_info_speed,
    uploadLimit: data.server_state.up_rate_limit,
    downloadLimit: data.server_state.dl_rate_limit,
    free: data.server_state.free_space_on_disk,
    uploadedTotal: data.server_state.alltime_ul,
    downloadedTotal: data.server_state.alltime_dl,
    ratio: Number(data.server_state.global_ratio),
    space: reserved,
  };
}

async function add({ name, data }) {
  const content = Buffer.from(data);
  // Every .torrent file is a bencode dictionary, so it starts with the letter "d".
  if (!content.length || content.length > MAX_TORRENT || content[0] !== 0x64) {
    throw new Error('Ez nem .torrent fájl.');
  }
  const boundary = `home-server-${randomUUID()}`;
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="torrents"; filename="${encodeURIComponent(name)}"\r\n`
      + 'Content-Type: application/x-bittorrent\r\n\r\n',
    ),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const reply = await call('POST', 'torrents/add', body, `multipart/form-data; boundary=${boundary}`);
  if (reply.status === 409 || reply.text.trim() === 'Fails.') {
    throw new Error('A torrent kliens nem vette fel. Lehet, hogy már szerepel a listán.');
  }
  if (reply.status >= 300) throw new Error('A torrent kliens nem fogadta el ezt a fájlt.');
}

async function addFile(filePath) {
  const { size } = await fs.promises.stat(filePath);
  if (size > MAX_TORRENT) throw new Error('Ez nem .torrent fájl.');
  await add({ name: path.basename(filePath), data: await fs.promises.readFile(filePath) });
}

const start = (hash) => post('torrents/start', { hashes: hash });
const stop = (hash) => post('torrents/stop', { hashes: hash });
const remove = (hash) => post('torrents/delete', { hashes: hash, deleteFiles: 'true' });

async function files(hash) {
  const result = await get(`torrents/files?hash=${encodeURIComponent(hash)}`);
  return result
    .filter((file) => file.priority > 0 && file.progress === 1)
    .map((file) => ({ name: file.name, size: file.size }));
}

// The name in the torrent comes from a stranger: the parts that Windows forbids are replaced.
function safeSegments(name) {
  return name.split(/[\\/]+/).filter(Boolean).map((segment) => {
    const clean = segment.replace(/[<>:"|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') || '_';
    return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean;
  });
}

async function freePath(filePath) {
  const { dir, name, ext } = path.parse(filePath);
  for (let count = 1; ; count += 1) {
    const candidate = count === 1 ? filePath : path.join(dir, `${name} (${count})${ext}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
}

async function downloadFile(target, name, filePath, { signal, onBytes }) {
  const { socket, reply } = await gateway.open(target, 'torrent-file', { path: name });
  const partial = `${filePath}.letoltes`;
  let received = 0;
  const counter = new Transform({
    transform(chunk, _encoding, done) {
      received += chunk.length;
      onBytes(chunk.length);
      done(null, chunk);
    },
  });
  try {
    await pipeline(socket, counter, fs.createWriteStream(partial), { signal });
    if (received !== reply.size) throw new Error('Megszakadt a letöltés.');
    await fs.promises.rename(partial, filePath);
  } catch (error) {
    socket.destroy();
    await fs.promises.rm(partial, { force: true });
    throw error;
  }
}

// Saves every finished file into the given folder, without overwriting existing ones.
async function download(target, hash, folder, { signal, onProgress }) {
  const list = await files(hash);
  if (!list.length) throw new Error('Még nincs kész fájl ebben a torrentben.');
  const total = list.reduce((sum, file) => sum + file.size, 0);

  // The top folder or file of the torrent gets a new name if there is one like it already.
  const roots = new Map();
  let done = 0;
  for (const file of list) {
    const [first, ...rest] = safeSegments(file.name);
    if (!roots.has(first)) roots.set(first, await freePath(path.join(folder, first)));
    const filePath = path.join(roots.get(first), ...rest);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await downloadFile(target, file.name, filePath, {
      signal,
      onBytes: (count) => {
        done += count;
        onProgress({ done, total });
      },
    });
  }
  return [...roots.values()][0];
}

module.exports = {
  connect,
  disconnect,
  list,
  add,
  addFile,
  start,
  stop,
  remove,
  settings,
  saveSettings,
  resize,
  files,
  download,
  safeSegments,
};
