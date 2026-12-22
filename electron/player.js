const { ipcMain } = require('electron');
const { spawn } = require('child_process');
const { randomUUID } = require('crypto');
const http = require('http');
const path = require('path');
const { pipeline } = require('stream');
const connections = require('./connections');
const gateway = require('./gateway');
const minio = require('./minio');
const torrents = require('./torrents');

const VIDEO = /\.(mp4|m4v|mov|mkv|webm|avi|wmv|mpe?g)$/i;
const SUBTITLE = /\.(srt|vtt)$/i;
const MAX_SUBTITLE = 5 * 1024 * 1024;
// A video smaller than this, compared to the largest one, is a trailer or a sample.
const SAMPLE_RATIO = 0.1;
// These video formats are passed on without conversion, the others are converted to H.264 on the fly.
const VIDEO_TYPES = { h264: 'avc1.640028', hevc: 'hvc1.1.6.L153.B0', vp9: 'vp09.00.51.08', av1: 'av01.0.12M.08' };
const TEXT_SUBTITLES = ['subrip', 'ass', 'ssa', 'mov_text', 'webvtt', 'text'];
// A film can come from a stranger: a playlist disguised as a film must not open another address or file.
const INPUT_LIMITS = [
  '-protocol_whitelist', 'http,tcp',
  '-format_whitelist', 'matroska,webm,mov,mp4,avi,asf,mpeg,mpegvideo',
];
const PROBE_TIMEOUT_MS = 60000;
// ffmpeg jumps 3/23 of a second before the requested time, so ask for that much later.
const SEEK_MARGIN = 0.132;

let server = null;
// One film is open at a time.
let current = null;

function ffmpegPath() {
  try {
    // In the packaged app, the program cannot be run from the asar file.
    return require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');
  } catch {
    throw new Error('A lejátszáshoz hiányzik az ffmpeg. Futtasd az npm install parancsot az alkalmazás mappájában.');
  }
}

// --- Where the film comes from --------------------------------------------------

async function minioSource({ bucket, key, size }) {
  const read = async (name, offset = 0) => {
    const client = minio.getClient();
    if (!client) throw new Error('Nincs aktív MinIO kapcsolat.');
    return client.getPartialObject(bucket, name, offset);
  };
  const folder = key.slice(0, key.lastIndexOf('/') + 1);
  const { objects } = await minio.listObjects(bucket, folder);
  const files = objects.filter((item) => item.type === 'file').map((item) => ({ name: item.key, size: item.size }));
  return { name: key, size, files, read };
}

async function readTorrentFile(name, offset = 0) {
  const { socket, reply } = await gateway.open(connections.getGateway(), 'torrent-file', { path: name, offset });
  // An older gateway does not know the offset, and always sends the file from the beginning.
  if (offset && reply.offset !== offset) {
    socket.destroy();
    throw new Error('A torrentek lejátszásához frissíteni kell a Pi-n futó szolgáltatást.');
  }
  return socket;
}

async function torrentSource({ hash, name }) {
  const files = await torrents.files(hash);
  const file = files.find((item) => item.name === name);
  if (!file) throw new Error('Ez a fájl már nincs meg a szerveren.');
  const probe = await readTorrentFile(name, file.size - 1);
  probe.on('error', () => {});
  probe.destroy();
  return { name, size: file.size, files, read: readTorrentFile };
}

async function torrentVideos(hash) {
  const videos = (await torrents.files(hash)).filter((file) => VIDEO.test(file.name));
  const largest = Math.max(0, ...videos.map((file) => file.size));
  const names = videos
    .filter((file) => file.size >= largest * SAMPLE_RATIO)
    .map((file) => file.name)
    .sort((a, b) => a.localeCompare(b, 'hu', { numeric: true }));
  if (!names.length) throw new Error('Ebben a torrentben nincs lejátszható videó.');
  return names.map((name) => ({ name, title: path.posix.basename(name) }));
}

// The subtitle files next to the film. With several films in a folder, the name decides which one they belong to.
function findSubtitles({ name, files }) {
  const folder = path.posix.dirname(name);
  const base = path.posix.basename(name, path.posix.extname(name)).toLowerCase();
  const alone = files.filter((file) => VIDEO.test(file.name) && path.posix.dirname(file.name) === folder).length === 1;
  return files.filter((file) => {
    if (!SUBTITLE.test(file.name) || file.size > MAX_SUBTITLE) return false;
    const inFolder = folder === '.' || file.name.startsWith(`${folder}/`);
    return inFolder && (alone || path.posix.basename(file.name).toLowerCase().startsWith(base));
  });
}

function decodeText(data) {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    // Older Hungarian subtitles usually have this encoding.
    return new TextDecoder('windows-1250').decode(data);
  }
}

async function readSubtitle({ id, index }) {
  const session = getSession(id);
  const file = session.subtitleFiles[index];
  if (!file) throw new Error('Ez a fájl már nincs meg a szerveren.');
  const stream = await session.source.read(file.name);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return { text: decodeText(Buffer.concat(chunks)) };
}

// --- ffmpeg ---------------------------------------------------------------------

function run(session, args) {
  const child = spawn(ffmpegPath(), ['-hide_banner', '-nostdin', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  session.children.add(child);
  child.once('close', () => session.children.delete(child));
  child.once('error', () => session.children.delete(child));
  return child;
}

// A short ffmpeg run, with its whole output.
function collect(session, args) {
  return new Promise((resolve, reject) => {
    const child = run(session, args);
    const timer = setTimeout(() => child.kill(), PROBE_TIMEOUT_MS);
    let output = '';
    let log = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { log += chunk; });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', () => {
      clearTimeout(timer);
      resolve({ output, log });
    });
  });
}

function toSeconds(text) {
  const [hours, minutes, seconds] = text.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
}

// The details that ffmpeg prints: length, audio tracks and subtitles.
function parseInfo(log) {
  const duration = /Duration: (\d+:\d+:[\d.]+)/.exec(log);
  const start = /Duration: .*?start: (-?[\d.]+)/.exec(log);
  const info = {
    duration: duration ? toSeconds(duration[1]) : 0,
    start: start ? Number(start[1]) : 0,
    video: null,
    audio: [],
    subtitles: [],
  };
  const counts = { Audio: 0, Subtitle: 0 };
  let last = null;
  for (const line of log.split('\n')) {
    const stream = /^\s*Stream #0:\d+(?:\[\w+\])?(?:\((\w+)\))?: (\w+): (\w+)(.*)/.exec(line);
    if (stream) {
      const [, language = '', kind, codec, rest] = stream;
      last = { language, codec, title: '', isDefault: rest.includes('(default)') };
      if (kind === 'Video' && !rest.includes('(attached pic)')) info.video ||= last;
      if (kind === 'Audio') info.audio.push({ ...last, index: counts.Audio });
      if (kind === 'Subtitle' && TEXT_SUBTITLES.includes(codec)) {
        info.subtitles.push({ ...last, index: counts.Subtitle });
      }
      if (kind in counts) counts[kind] += 1;
      last = { Audio: info.audio, Subtitle: info.subtitles }[kind]?.at(-1) || null;
      if (kind === 'Subtitle' && !TEXT_SUBTITLES.includes(codec)) last = null;
      continue;
    }
    const title = /^\s{4,}title\s*: (.*)/.exec(line);
    if (title && last) last.title = title[1].trim();
  }
  return info;
}

// Without conversion the picture can start only at a keyframe, so find the closest earlier one.
async function findKeyframe(session, time) {
  const { output } = await collect(session, [
    '-loglevel', 'error', '-ss', String(time), '-copyts', ...INPUT_LIMITS, '-i', session.rawUrl,
    '-map', '0:V:0', '-c', 'copy', '-frames:v', '1', '-f', 'framecrc', 'pipe:1',
  ]);
  const base = /#tb 0: (\d+)\/(\d+)/.exec(output);
  const packet = /^0,\s*-?\d+,\s*(-?\d+)/m.exec(output);
  if (!base || !packet) return time;
  return Math.max(0, (Number(packet[1]) * Number(base[1])) / Number(base[2]) - session.info.start);
}

function streamArgs(session, { id, offset, cueShift, audio, subtitle, convert }) {
  const hasAudio = session.info.audio.length > 0;
  const video = convert
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-vf', "scale=-2:'min(1080,trunc(ih/2)*2)',format=yuv420p", '-g', '48']
    : ['-c:v', 'copy', ...(session.info.video.codec === 'hevc' ? ['-tag:v', 'hvc1'] : [])];
  return [
    '-loglevel', 'error',
    ...(convert ? [] : ['-noaccurate_seek']),
    ...(offset ? ['-ss', (offset + cueShift).toFixed(3)] : []),
    ...INPUT_LIMITS, '-i', session.rawUrl,
    '-map', '0:V:0', ...video,
    ...(hasAudio ? ['-map', `0:a:${audio}`, '-c:a', 'aac', '-ac', '2', '-b:a', '192k'] : []),
    '-sn', '-dn', '-map_chapters', '-1',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '1000000',
    '-f', 'mp4', 'pipe:1',
    ...(subtitle === null ? [] : [
      '-map', `0:s:${subtitle}`, '-c:s', 'webvtt', '-flush_packets', '1',
      '-f', 'webvtt', '-method', 'POST', `${session.baseUrl}/cues/${id}`,
    ]),
  ];
}

// --- Local server: only this machine can reach it, at a random address ----------

async function sendRaw(session, request, response) {
  const { size } = session.source;
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
  const start = range ? Number(range[1]) : 0;
  if (start >= size) {
    response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
    return;
  }
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  const stream = await session.source.read(session.source.name, start);
  if (response.destroyed) {
    stream.on('error', () => {});
    stream.destroy();
    return;
  }
  response.writeHead(range ? 206 : 200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Content-Type': 'application/octet-stream',
    ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }),
  });
  if (end === size - 1) {
    pipeline(stream, response, () => stream.destroy());
    return;
  }
  // ffmpeg rarely asks for just a section, in that case we close it at the end.
  let left = end - start + 1;
  stream.on('data', (chunk) => {
    if (!response.write(chunk.subarray(0, left))) {
      stream.pause();
      response.once('drain', () => stream.resume());
    }
    left -= chunk.length;
    if (left <= 0) {
      stream.destroy();
      response.end();
    }
  });
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
}

function sendStream(session, streamId, response) {
  const stream = session.stream;
  if (!stream || stream.id !== streamId) {
    response.writeHead(404).end();
    return;
  }
  const child = run(session, streamArgs(session, stream));
  let log = '';
  child.stderr.on('data', (chunk) => { log = (log + chunk).slice(-2000); });
  child.once('error', () => response.destroy());
  child.once('close', (code) => {
    // When seeking or closing, we are the ones who stop it, that is not an error.
    if (code && !response.destroyed) console.warn('Playback, ffmpeg:', log.trim());
  });
  response.writeHead(200, {
    'Content-Type': 'video/mp4',
    'Cache-Control': 'no-store',
    // The window is opened as a file, so it has a different origin. The random address protects the content.
    'Access-Control-Allow-Origin': '*',
  });
  pipeline(child.stdout, response, () => child.kill());
}

// ffmpeg sends the subtitles inside the film here, in step with the picture.
function receiveCues(session, streamId, request, response) {
  request.setEncoding('utf8');
  request.on('data', (text) => {
    if (!session.sender.isDestroyed()) session.sender.send('player:cues', { stream: streamId, text });
  });
  request.on('end', () => response.end());
  request.on('error', () => {});
}

async function answer(request, response) {
  const [, id, kind, streamId] = request.url.split('/');
  const allowed = request.method === (kind === 'cues' ? 'POST' : 'GET');
  if (!current || id !== current.id || !allowed) {
    response.writeHead(404).end();
    return;
  }
  try {
    if (kind === 'raw') await sendRaw(current, request, response);
    else if (kind === 'cues') receiveCues(current, streamId, request, response);
    else sendStream(current, streamId, response);
  } catch (error) {
    console.warn('Playback:', error.message);
    if (response.headersSent) response.destroy();
    else response.writeHead(502).end();
  }
}

async function listen() {
  if (server) return server.address().port;
  const next = http.createServer(answer);
  // Sending a film can take hours.
  next.requestTimeout = 0;
  await new Promise((resolve, reject) => {
    next.once('error', reject);
    next.listen(0, '127.0.0.1', resolve);
  });
  server = next;
  return server.address().port;
}

// --- Opening and closing --------------------------------------------------------

function getSession(id) {
  if (!current || current.id !== id) throw new Error('Ez a film már nincs megnyitva.');
  return current;
}

function close() {
  if (!current) return;
  for (const child of current.children) child.kill();
  current = null;
}

function stop() {
  close();
  server?.closeAllConnections();
  server?.close();
  server = null;
}

async function open(event, request) {
  close();
  const session = { id: randomUUID(), sender: event.sender, children: new Set(), stream: null };
  current = session;
  try {
    const port = await listen();
    session.source = request.hash ? await torrentSource(request) : await minioSource(request);
    getSession(session.id);
    session.baseUrl = `http://127.0.0.1:${port}/${session.id}`;
    session.rawUrl = `${session.baseUrl}/raw`;
    session.subtitleFiles = findSubtitles(session.source);
    session.info = parseInfo((await collect(session, [...INPUT_LIMITS, '-i', session.rawUrl])).log);
    getSession(session.id);
    if (!session.info.video) throw new Error('Ez a fájl nem játszható le. Lehet, hogy sérült.');
  } catch (error) {
    if (current === session) close();
    throw error;
  }
  const { duration, audio, subtitles, video } = session.info;
  return {
    id: session.id,
    duration,
    audio,
    subtitles,
    subtitleFiles: session.subtitleFiles.map((file) => path.posix.basename(file.name)),
    mustConvert: !Object.hasOwn(VIDEO_TYPES, video.codec),
  };
}

// New playback from the given time. The actual start can be a little earlier.
async function start(_event, { id, time, audio, subtitle, convert }) {
  const session = getSession(id);
  const offset = time > 0 && !convert ? await findKeyframe(session, time) : Math.max(0, time);
  getSession(id);
  session.stream = {
    id: randomUUID(),
    offset,
    // The time of built-in subtitles is relative to the requested time, not to the keyframe.
    cueShift: offset && !convert ? SEEK_MARGIN : 0,
    audio: Number(audio) || 0,
    subtitle: Number.isInteger(subtitle) ? subtitle : null,
    convert: Boolean(convert),
  };
  const codecs = [
    VIDEO_TYPES[convert ? 'h264' : session.info.video.codec],
    ...(session.info.audio.length ? ['mp4a.40.2'] : []),
  ];
  return {
    stream: session.stream.id,
    offset,
    cueShift: session.stream.cueShift,
    type: `video/mp4; codecs="${codecs.join(', ')}"`,
    url: `${session.baseUrl}/stream/${session.stream.id}`,
  };
}

function handle(channel, action) {
  ipcMain.handle(channel, async (event, argument) => {
    try {
      return { ok: true, ...await action(event, argument) };
    } catch (error) {
      return { ok: false, message: error?.message || String(error) };
    }
  });
}

function register() {
  handle('player:videos', async (_event, hash) => ({ videos: await torrentVideos(hash) }));
  handle('player:open', open);
  handle('player:start', start);
  handle('player:subtitle', (_event, request) => readSubtitle(request));
  handle('player:close', (_event, id) => {
    if (current?.id === id) close();
  });
}

module.exports = { register, stop, parseInfo, findSubtitles };
