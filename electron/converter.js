// The Converter page: ffmpeg runs on this computer, and the server is not needed for it.
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { spawn } = require('child_process');
const { randomUUID } = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const plan = require('../src/convert-plan');
const { ffmpegPath } = require('./player');

const PROGRESS_MS = 150;
// A larger result is not shown, only saved.
const MAX_PREVIEW = 300 * 1024 * 1024;

let folder = null;
let running = null;
// id -> { file, name }, until the next conversion.
const results = new Map();
const infos = new Map();

function workFolder() {
  folder ||= fs.mkdtempSync(path.join(os.tmpdir(), 'home-server-convert-'));
  return folder;
}

// "file:" tells ffmpeg that a colon in the name is not a protocol.
const url = (file) => `file:${file}`;

function ffmpeg(args, { signal, onTime } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath(), ['-hide_banner', '-nostdin', '-y', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
      signal,
      killSignal: 'SIGKILL',
    });
    let log = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      log = (log + chunk).slice(-200000);
      const time = onTime && plan.lastTime(chunk);
      if (time) onTime(time);
    });
    let failure = null;
    child.once('error', (error) => { failure = error; });
    // Waiting for the end also when it is stopped: until then Windows does not let the files be deleted.
    child.once('close', (code) => {
      if (failure) reject(failure);
      else resolve({ code, log });
    });
  });
}

async function probe(file) {
  const { size, mtimeMs } = await fs.promises.stat(file);
  const key = `${file}|${size}|${mtimeMs}`;
  if (infos.has(key)) return infos.get(key);
  const info = plan.parseInfo((await ffmpeg(plan.probe(url(file)))).log);
  if (!info.hasVideo) throw new Error('Ez a fájl nem olvasható videóként. Lehet, hogy sérült.');
  if (!info.duration) info.duration = plan.lastTime((await ffmpeg(plan.measure(url(file)))).log) || 0;
  infos.set(key, info);
  return info;
}

async function frame({ file, time }) {
  const output = path.join(workFolder(), `${randomUUID()}.jpg`);
  try {
    await ffmpeg(plan.frame({ input: url(file), output: url(output), time, info: await probe(file) }));
    return { data: await fs.promises.readFile(output).catch(() => null) };
  } finally {
    await fs.promises.rm(output, { force: true });
  }
}

// The picture is copied under a name without an extension, so ffmpeg goes by the content and not by the name.
async function prepareImage(file) {
  const input = path.join(workFolder(), 'input');
  const data = await fs.promises.readFile(file);
  if (!plan.isHeic(data)) {
    await fs.promises.writeFile(input, data);
    return { input };
  }
  const { data: pixels, ...raw } = await plan.decodeHeic(require('libheif-js/wasm-bundle'), data);
  await fs.promises.writeFile(input, pixels);
  return { input, raw };
}

async function convertOne({ kind, file, format, options, signal, onProgress }) {
  const id = randomUUID();
  const output = path.join(workFolder(), `${id}.${plan.EXTENSIONS[format]}`);
  const palette = path.join(workFolder(), 'palette.png');
  const { input, ...details } = kind === 'video' ? { input: file, info: await probe(file) } : await prepareImage(file);
  const steps = plan.steps({
    kind, input: url(input), output: url(output), palette: url(palette), format, options, ...details,
  });
  const length = (Number(options.end) || details.info?.duration || 0) - (Number(options.start) || 0);
  try {
    for (const [index, args] of steps.entries()) {
      signal.throwIfAborted();
      const last = index === steps.length - 1;
      onProgress(null);
      const { code, log } = await ffmpeg(args, {
        signal,
        onTime: last && length > 0 ? (time) => onProgress(Math.min(1, time / length)) : undefined,
      });
      if (code) {
        console.warn('Converter, ffmpeg:', log.slice(-2000));
        throw new Error(/No space left/i.test(log)
          ? 'Nincs elég szabad hely a lemezen.'
          : 'Ezt a fájlt nem sikerült átalakítani. Lehet, hogy sérült, vagy a formátuma nem támogatott.');
      }
    }
  } catch (error) {
    await fs.promises.rm(output, { force: true }).catch(() => {});
    throw error;
  } finally {
    if (kind === 'image') await fs.promises.rm(input, { force: true }).catch(() => {});
  }
  const name = `${path.parse(file).name}.${plan.EXTENSIONS[format]}`;
  const { size } = await fs.promises.stat(output);
  results.set(id, { file: output, name });
  return { id, name, size };
}

async function clearResults() {
  const old = [...results.values()];
  results.clear();
  await Promise.all(old.map(({ file }) => fs.promises.rm(file, { force: true }).catch(() => {})));
}

async function run(event, { kind, files, format, options }) {
  if (running) throw new Error('Már folyamatban van egy átalakítás.');
  const controller = new AbortController();
  running = controller;
  const { signal } = controller;
  try {
    await clearResults();
    const done = [];
    let sentAt = 0;
    for (const [index, file] of files.entries()) {
      const onProgress = (part) => {
        const now = Date.now();
        if (event.sender.isDestroyed() || (part !== null && now - sentAt < PROGRESS_MS)) return;
        sentAt = now;
        event.sender.send('converter:progress', { index, total: files.length, part });
      };
      try {
        done.push(await convertOne({ kind, file, format, options, signal, onProgress }));
      } catch (error) {
        if (signal.aborted) return { canceled: true, results: done };
        done.push({ message: error.message });
      }
    }
    return { results: done };
  } finally {
    running = null;
  }
}

function getResult(id) {
  const result = results.get(id);
  if (!result) throw new Error('Ez az eredmény már nincs meg. Alakítsd át újra a fájlt.');
  return result;
}

async function read(id) {
  const { file } = getResult(id);
  const { size } = await fs.promises.stat(file);
  return { data: size > MAX_PREVIEW ? null : await fs.promises.readFile(file) };
}

// "photo.jpg" -> "photo (1).jpg", so nothing is overwritten in the chosen folder.
async function copyWithoutOverwrite(source, target) {
  const { dir, name, ext } = path.parse(target);
  for (let index = 0; ; index += 1) {
    const candidate = index ? path.join(dir, `${name} (${index})${ext}`) : target;
    try {
      await fs.promises.copyFile(source, candidate, fs.constants.COPYFILE_EXCL);
      return candidate;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

async function save(event, { ids, title }) {
  const win = BrowserWindow.fromWebContents(event.sender);
  const chosen = ids.map(getResult);
  if (chosen.length === 1) {
    const [{ file, name }] = chosen;
    const extension = path.extname(name).slice(1);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title, defaultPath: name, filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    });
    if (canceled || !filePath) return { canceled: true };
    await fs.promises.copyFile(file, filePath);
    return { saved: filePath };
  }
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title, properties: ['openDirectory', 'createDirectory'] });
  if (canceled || !filePaths.length) return { canceled: true };
  for (const { file, name } of chosen) await copyWithoutOverwrite(file, path.join(filePaths[0], name));
  return { saved: filePaths[0] };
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
  handle('converter:probe', (_event, file) => probe(file));
  handle('converter:frame', (_event, request) => frame(request));
  handle('converter:run', run);
  handle('converter:read', (_event, id) => read(id));
  handle('converter:save', save);
  handle('converter:cancel', () => running?.abort());
  app.on('will-quit', () => {
    running?.abort();
    if (folder) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  });
}

module.exports = { register };
