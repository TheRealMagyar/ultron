// A stand-in for the website with made-up files, for trying the app: node test/server.mjs
// It checks the token and the parts of an upload, like the real one.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const MEDIA = path.join(import.meta.dirname, 'media');
const PART_SIZE = 16 * 1024 ** 2;
const TOKEN = 'a'.repeat(43);
const HASH = 'b'.repeat(40);
const user = { username: 'Dana', rank: 'Admin', admin: true, torrents: true };
const stored = (name) => ({ size: statSync(path.join(MEDIA, name)).size, file: path.join(MEDIA, name) });
const text = Buffer.from('Made-up notes.\n');

const files = new Map([
  ...readdirSync(MEDIA).filter((name) => name.endsWith('.jpg')).map((name) => [`photos/${name}`, stored(name)]),
  ['films/clip.mp4', stored('clip.mp4')],
  ['documents/notes.txt', { size: text.length, data: text }],
  ...Array.from({ length: 450 }, (_, index) => [`documents/archive/scan-${String(index).padStart(4, '0')}.txt`, { size: text.length, data: text }]),
]);
const later = '2027-01-05T10:00:00Z';
const VIEWS = {
  status: { cpu: 12, memory: { total: 8e9, used: 3.1e9 }, storage: { total: 1e12, used: 4.2e11, free: 5.8e11 }, temperature: 52, lowVoltage: false, uptime: 900_000 },
  people: {
    users: [{ id: 1, username: 'Dana', email: 'dana@example.com', rankId: 1, disabled: false, twoFactor: true, lastLogin: '2026-12-01T10:00:00Z' }, { id: 2, username: 'Sam', email: null, rankId: 2, disabled: false, twoFactor: false, lastLogin: null }],
    ranks: [{ id: 1, name: 'Admin', admin: true, download: true, upload: true, delete: true, torrents: true, users: 1, invites: 0 }, { id: 2, name: 'Friend', admin: false, download: true, upload: false, delete: false, torrents: true, users: 1, invites: 1 }],
    invites: [{ id: 1, note: 'Robin', rank: 'Friend', uses: 0, maxUses: 1, expiresAt: later, expired: false }],
  },
  links: { links: [{ id: 1, bucket: 'photos', path: 'blue-hour.jpg', expiresAt: later }], shares: [{ id: 1, kind: 'file', bucket: 'photos', path: '', subject: 'Friend', subjectKind: 'rank', download: true, upload: false, delete: false }] },
  activity: { older: null, rows: [{ id: '1', at: '2026-12-01T10:00:00Z', text: 'Signed in', isWarning: false, username: 'Dana', address: '192.0.2.10', device: 'Ultron app, iOS', target: null, detail: null }] },
};
const projects = [{ id: 'bot', name: 'chat-bot', phase: 'running', reason: null, seconds: 4000, restarts: 0, memory: 6e7 }];
const plants = {
  columns: ['id', 'name'].map((name, index) => ({ name, type: index ? 'text' : 'bigint', required: true, hasDefault: !index, readonly: false, primaryKey: !index, options: null })),
  total: 2, hasMore: false, rows: [{ key: ['1', '(0,1)', '1'], values: ['1', 'Basil'] }, { key: ['1', '(0,2)', '1'], values: ['2', 'Fern'] }],
};
const TYPES = { jpg: 'image/jpeg', mp4: 'video/mp4', txt: 'text/plain', heic: 'image/heic', png: 'image/png' };
const uploads = new Map();
let link = null;

function list(bucket, folder, from, search, newest) {
  const found = new Map();
  for (const [name, { size }] of files) {
    if (!name.startsWith(`${bucket}/${folder}`)) continue;
    const rest = name.slice(bucket.length + 1 + folder.length);
    const [first, ...more] = rest.split('/');
    found.set(first, more.length
      ? { type: 'folder', name: first, path: `${folder}${first}/` }
      : { type: 'file', name: first, path: folder + rest, size, modified: '2026-12-01T10:00:00Z', download: true, delete: true });
  }
  const entries = [...found.values()].filter(({ name }) => name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) * (newest ? -1 : 1) : a.type === 'folder' ? -1 : 1));
  return { upload: true, total: entries.length, entries: entries.slice(from, from + 200) };
}

function sendFile(request, response, file) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1;
  response.writeHead(range ? 206 : 200, {
    'Content-Type': TYPES[file.name.split('.').at(-1).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
    ...(range && { 'Content-Range': `bytes ${start}-${end}/${file.size}` }),
  });
  if (request.method === 'HEAD') response.end();
  else if (file.data) response.end(file.data.subarray(start, end + 1));
  else createReadStream(file.file, { start, end }).pipe(response);
}

async function read(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const get = (name) => url.searchParams.get(name) ?? '';
  const reply = (data, status = 200) => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(data));
  };
  const route = `${request.method} ${url.pathname}`;
  response.on('finish', () => console.log(response.statusCode, request.method, request.url.slice(0, 120), request.headers.range ?? ''));

  if (route === 'GET /api/app') return reply({ name: 'ultron', version: 1 });
  if (route === 'POST /api/app/session') {
    const { username, password } = JSON.parse(await read(request));
    return username.toLowerCase() === 'dana' && password === 'made-up-password' ? reply({ token: TOKEN, user }) : reply({ error: 'wrong' }, 403);
  }
  if (request.headers.authorization !== `Bearer ${TOKEN}`) return reply({ error: 'signed-out' }, 401);

  const place = `${get('bucket')}/${get('path')}`;
  if (route === 'GET /api/app/session') return reply({ user });
  if (route === 'DELETE /api/app/session') return reply({});
  if (route === 'GET /api/app/files') {
    return reply(get('bucket') ? list(get('bucket'), get('folder'), Number(get('from')), get('q'), get('sort') === 'new') : { buckets: ['documents', 'films', 'photos'] });
  }
  if (route === 'DELETE /api/app/files') return files.delete(place) ? reply({}) : reply({ error: 'missing' }, 404);
  if (route === 'GET /api/app/torrents') {
    return reply(get('hash')
      ? { files: [{ index: 0, name: 'Trip/clip.mp4', size: files.get('films/clip.mp4').size, ready: true, download: true }, { index: 1, name: 'Trip/later.mp4', size: 9e8, ready: false, download: false }] }
      : { torrents: [{ hash: HASH, name: 'Trip', size: 9e8, progress: 0.63, ratio: 1 }] });
  }
  if (route === 'GET /api/app/admin' && VIEWS[get('view')]) return reply(VIEWS[get('view')]);
  if (route === 'GET /api/app/projects') return reply(get('id') ? { lines: get('after') === '0' ? [{ n: 1, time: Date.now(), kind: 'out', text: 'Ready.' }] : [], reset: false } : { projects });
  if (route === 'GET /api/app/databases') {
    if (get('table')) return reply(plants);
    return reply(get('database') ? { tables: [{ schema: 'public', name: 'plants', rows: 2, bytes: 16384 }] } : { databases: [{ name: 'home', bytes: 8e6 }] });
  }
  if (url.pathname === '/api/app/link') {
    if (request.method === 'DELETE') link = null;
    if (request.method === 'POST') {
      const { lifetime } = JSON.parse(await read(request));
      link = { url: 'https://cloud.example.com/s/made-up-link', expiresAt: lifetime && new Date(Date.now() + lifetime * 60_000).toISOString() };
    }
    return reply({ url: link?.url ?? null, exists: link !== null, expiresAt: link?.expiresAt ?? null, isPublic: true });
  }
  if (url.pathname === '/api/file' && files.has(place)) return sendFile(request, response, { ...files.get(place), name: place });
  if (route === 'GET /api/app/thumb') {
    return files.get(place)?.file ? sendFile(request, response, { ...files.get(place), name: place }) : reply({ error: 'missing' }, 404);
  }
  if (url.pathname === '/api/torrent') return sendFile(request, response, { ...files.get('films/clip.mp4'), name: 'clip.mp4' });
  if (url.pathname === '/api/upload') {
    if (request.method === 'POST') {
      const id = String(uploads.size + 1);
      uploads.set(id, { place, path: get('path'), size: Number(get('size')), parts: [] });
      return reply({ id, path: get('path') }, 201);
    }
    const upload = uploads.get(get('id'));
    if (!upload) return reply({}, 404);
    if (request.method === 'PUT') {
      const part = Number(get('part'));
      const data = await read(request);
      if (data.length !== Math.min(PART_SIZE, upload.size - (part - 1) * PART_SIZE)) return reply({ error: 'interrupted' }, 400);
      upload.parts[part - 1] = data;
      return reply({});
    }
    if (request.method === 'PATCH') {
      const data = Buffer.concat(upload.parts);
      if (data.length !== upload.size) return reply({ error: 'interrupted' }, 400);
      files.set(upload.place, { size: data.length, data });
      console.log(`UPLOADED ${upload.place} ${data.length}`);
      return reply({ path: upload.path });
    }
    return reply({});
  }
  return reply({ error: 'missing' }, 404);
}).listen(8088, () => console.log('Ready: http://localhost:8088, Dana / made-up-password'));
