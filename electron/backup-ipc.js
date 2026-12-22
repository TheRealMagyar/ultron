// The backup in the app: its settings, the schedule, and one job at a time.
const { app, BrowserWindow, dialog, ipcMain, powerSaveBlocker, shell } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');
const backup = require('./backup');
const db = require('./db');
const minio = require('./minio');

const FOLDER_NAME = 'Ultron Backup';
// Backups made before the app was renamed.
const OLD_FOLDER_NAME = 'Home Server Backup';
const HOUR = 3600 * 1000;
const CHECK_MS = 5 * 60 * 1000;
const FIRST_CHECK_MS = 60 * 1000;
const RETRY_MS = 2 * HOUR;
// A daily backup should not slip later every day.
const EARLY_MS = 4 * HOUR;
const DAYS = [1, 3, 7];
const KEEP_DAYS = [7, 30, 90, 365];
const KEEP_DUMPS = 14;

let job = null;
// After a cancelled backup the schedule waits a little too.
let pausedUntil = 0;

function settingsPath() {
  return path.join(app.getPath('userData'), 'backup.json');
}

function readSettings() {
  const defaults = {
    enabled: false, folder: '', days: 1, keepDays: 30, skip: [], lastSuccess: null, last: null,
  };
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) };
  } catch {
    return defaults;
  }
}

function writeSettings(changes) {
  const next = { ...readSettings(), ...changes };
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(`${settingsPath()}.tmp`, JSON.stringify(next, null, 2));
  fs.renameSync(`${settingsPath()}.tmp`, settingsPath());
  return next;
}

// An existing backup under the old name is still used.
function folderIn(place) {
  const old = path.join(place, OLD_FOLDER_NAME);
  return backup.hasBackup(old) ? old : path.join(place, FOLDER_NAME);
}

const defaultFolder = () => folderIn(app.getPath('home'));
const isConnected = () => Boolean(db.getPool() && minio.getClient());

function getState() {
  const settings = readSettings();
  return {
    ...settings,
    folder: settings.folder || defaultFolder(),
    connected: isConnected(),
    available: Boolean(settings.folder) && backup.hasBackup(settings.folder),
    running: job ? { kind: job.kind, automatic: job.automatic, progress: job.progress } : null,
  };
}

function notify() {
  const state = getState();
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.webContents.isDestroyed()) win.webContents.send('backup:changed', state);
  }
}

// Only this user of the computer may read the copies: they hold the files of others and hashes of passwords.
async function protect(folder) {
  if (process.platform !== 'win32') return;
  const user = `${process.env.USERDOMAIN || os.hostname()}\\${os.userInfo().username}`;
  const icacls = (...args) => promisify(execFile)('icacls', [folder, ...args], { windowsHide: true });
  try {
    await icacls('/grant:r', `${user}:(OI)(CI)F`, '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F');
    await icacls('/inheritance:r');
  } catch {
    // A pen drive formatted with exFAT has no permissions.
  }
}

/** Tells whether the folder is a new, empty backup. */
async function prepareFolder(folder) {
  if (backup.hasBackup(folder)) {
    backup.readIndex(folder);
    return false;
  }
  if (fs.existsSync(folder) && fs.readdirSync(folder).length) {
    throw new Error('Ebben a mappában már van valami más. Válassz egy másikat.');
  }
  try {
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  } catch {
    throw new Error('Ez a mappa nem hozható létre. Csatlakoztatva van a meghajtó?');
  }
  await protect(folder);
  backup.writeIndex(folder, backup.emptyIndex());
  return true;
}

/** The folder of an existing backup, also when its drive may be unplugged. */
function requireFolder() {
  const { folder } = readSettings();
  if (!folder) throw new Error('Még nincs mentés.');
  if (!backup.hasBackup(folder)) {
    throw new Error('A mentés mappája nem érhető el. Ha külső meghajtón van, csatlakoztasd.');
  }
  return folder;
}

function requireConnection() {
  if (!isConnected()) throw new Error('A mentéshez kapcsolódj a szerverhez.');
  return { db, client: minio.getClient() };
}

async function runJob(kind, work, automatic = false) {
  if (job) throw new Error('Már fut egy mentés vagy visszaállítás.');
  const controller = new AbortController();
  job = { kind, automatic, controller, progress: { phase: 'compare' } };
  const blocker = powerSaveBlocker.start('prevent-app-suspension');
  let lastSent = 0;
  const onProgress = (progress) => {
    const changed = job.progress.phase !== progress.phase;
    job.progress = progress;
    const now = Date.now();
    if (!changed && now - lastSent < 250) return;
    lastSent = now;
    notify();
  };
  notify();
  try {
    return await work({ signal: controller.signal, onProgress });
  } catch (error) {
    if (controller.signal.aborted) return { canceled: true };
    throw error;
  } finally {
    powerSaveBlocker.stop(blocker);
    job = null;
    notify();
  }
}

async function startBackup({ confirmed = false, automatic = false } = {}) {
  const target = requireConnection();
  const settings = readSettings();
  try {
    const root = requireFolder();
    const result = await runJob('backup', async (context) => {
      const done = await backup.run({
        ...target, ...context, root, confirmed, skip: settings.skip, keepDumps: KEEP_DUMPS, keepDays: settings.keepDays,
      });
      const now = Date.now();
      // The next one tries the files that failed again, so the date of the last good backup stays.
      const { failed, ...counts } = done;
      writeSettings({
        last: { at: now, ok: !failed.length, ...counts, failed: failed.slice(0, 5), failedCount: failed.length },
        ...(failed.length ? {} : { lastSuccess: now }),
      });
      return done;
    }, automatic);
    return result;
  } catch (error) {
    if (error.question && !automatic) return { question: error.question };
    const message = error.question
      ? 'A szerver nagyon eltér a mentéstől, ezért az automatikus mentés megállt. Nézd meg a szervert, és ha minden rendben, indítsd el kézzel.'
      : error.message;
    writeSettings({ last: { at: Date.now(), ok: false, message, space: error.space } });
    notify();
    throw error;
  }
}

function isDue({ enabled, days, lastSuccess, last }) {
  if (!enabled || job || !isConnected()) return false;
  const now = Date.now();
  if (now < pausedUntil) return false;
  // The time also counts if the clock was set back.
  if (last && !last.ok && now >= last.at && now - last.at < RETRY_MS) return false;
  return !lastSuccess || now < lastSuccess || now - lastSuccess >= days * 24 * HOUR - EARLY_MS;
}

function check() {
  if (isDue(readSettings())) startBackup({ automatic: true }).catch(() => {});
}

async function save(values) {
  if (job) throw new Error('Mentés közben ez nem módosítható.');
  const old = readSettings();
  const folder = String(values.folder || old.folder || defaultFolder());
  if (!path.isAbsolute(folder)) throw new Error('Ez a mappa nem használható.');
  const next = {
    enabled: values.enabled === true,
    folder: old.folder,
    days: DAYS.includes(values.days) ? values.days : old.days,
    keepDays: KEEP_DAYS.includes(values.keepDays) ? values.keepDays : old.keepDays,
    skip: Array.isArray(values.skip) ? values.skip.filter((name) => typeof name === 'string') : old.skip,
  };
  if (next.enabled || folder !== old.folder) {
    const isNew = await prepareFolder(folder);
    next.folder = folder;
    if (isNew || folder !== old.folder) Object.assign(next, { last: null, lastSuccess: null });
  }
  writeSettings(next);
  notify();
}

async function chooseFolder(event, title) {
  const chosen = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title,
    defaultPath: app.getPath('home'),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (chosen.canceled || !chosen.filePaths.length) return { canceled: true };
  const [folder] = chosen.filePaths;
  // Other files must not mix with the backup, so it gets its own folder on the chosen place.
  return { folder: backup.hasBackup(folder) ? folder : folderIn(folder) };
}

/** What would be saved, and how much space there is for it. */
async function estimate(folder) {
  const target = requireConnection();
  const result = await backup.estimate(target, AbortSignal.timeout(60000));
  // A folder that does not exist yet: the closest one above it is on the same drive.
  let place = path.resolve(String(folder || defaultFolder()));
  while (!fs.existsSync(place) && path.dirname(place) !== place) place = path.dirname(place);
  return { ...result, free: await backup.freeSpace(place).catch(() => null) };
}

function contents() {
  const index = backup.readIndex(requireFolder());
  return {
    ...backup.countFiles(index),
    databases: index.databases.map(({ name, stamp, size }) => ({ name, stamp, size })),
    deleted: index.deleted.map(({ path: file, bucket, key, size, at }) => ({ file, bucket, key, size, at })),
  };
}

function restoreDatabase({ name, stamp, replace }) {
  requireConnection();
  const root = requireFolder();
  return runJob('restore', (context) => backup.restoreDatabase({ db, root, name, stamp, replace: replace === true, ...context }));
}

async function findMissing() {
  const { client } = requireConnection();
  const missing = await backup.findMissing({ client, root: requireFolder(), signal: AbortSignal.timeout(60000) });
  return { count: missing.length, size: missing.reduce((sum, item) => sum + item.size, 0) };
}

function restoreMissing() {
  const { client } = requireConnection();
  const root = requireFolder();
  return runJob('restore', async (context) => {
    const { uploaded, failed } = await backup.restoreMissing({ client, root, ...context });
    return { uploaded, failed: failed.slice(0, 5), failedCount: failed.length };
  });
}

function restoreDeleted(file) {
  const { client } = requireConnection();
  const root = requireFolder();
  return runJob('restore', (context) => backup.restoreDeleted({ client, root, file, ...context }));
}

function cancel() {
  job?.controller.abort();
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
  handle('backup:get', getState);
  handle('backup:save', (_event, values) => save(values));
  handle('backup:chooseFolder', chooseFolder);
  handle('backup:estimate', (_event, folder) => estimate(folder));
  handle('backup:start', (_event, confirmed) => startBackup({ confirmed: confirmed === true }));
  handle('backup:cancel', () => {
    pausedUntil = Date.now() + RETRY_MS;
    cancel();
  });
  handle('backup:openFolder', async () => {
    const problem = await shell.openPath(requireFolder());
    if (problem) throw new Error(problem);
  });
  handle('backup:contents', contents);
  handle('backup:restoreDatabase', (_event, request) => restoreDatabase(request));
  handle('backup:findMissing', findMissing);
  handle('backup:restoreMissing', restoreMissing);
  handle('backup:restoreDeleted', (_event, file) => restoreDeleted(file));

  app.whenReady().then(() => {
    setTimeout(check, FIRST_CHECK_MS);
    setInterval(check, CHECK_MS);
  });
}

module.exports = { register, cancel };
