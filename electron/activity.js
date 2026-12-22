// The activity log of the website (web/lib/activity.ts), and notifications about new entries.
const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const db = require('./db');

const DATABASE = 'home_server_web';
const PAGE = 100;
const CHECK_MS = 20_000;
const RETRY_MS = 120_000;
// More news than this at once goes into a single notification.
const MAX_SEPARATE = 3;

const LOGINS = '^(login[.]|logout$|password[.]|email[.]|two-factor[.]|user[.]registered$)';
const FILES = '^(file[.]|torrent[.]|link[.](viewed|downloaded)$)';
const GROUPS = {
  logins: `action ~ '${LOGINS}'`,
  files: `action ~ '${FILES}'`,
  admin: `action !~ '${LOGINS}' AND action !~ '${FILES}'`,
};

const NOTIFY = {
  logins: ['login.ok', 'user.registered', 'login.blocked'],
  uploads: ['file.uploaded'],
};

const TEXTS = {
  hu: {
    'login.ok': '{name} belépett',
    'user.registered': '{name} regisztrált',
    'login.blocked': 'Túl sok belépési próba',
    'file.uploaded': '{name} feltöltött egy fájlt',
    summary: 'Történt valami a weboldalon',
    counts: { 'login.ok': 'belépés', 'user.registered': 'regisztráció', 'login.blocked': 'letiltott belépési próba', 'file.uploaded': 'feltöltés' },
  },
  en: {
    'login.ok': '{name} signed in',
    'user.registered': '{name} registered',
    'login.blocked': 'Too many sign-in attempts',
    'file.uploaded': '{name} uploaded a file',
    summary: 'News from the website',
    counts: { 'login.ok': 'sign-ins', 'user.registered': 'registrations', 'login.blocked': 'blocked sign-in attempts', 'file.uploaded': 'uploads' },
  },
};

let language = 'hu';

function explain(error) {
  if (error?.code === '3D000') return 'A weboldal még nincs telepítve a szerverre.';
  if (error?.code === '42P01') return 'A naplóhoz előbb frissíteni kell a weboldalt a szerveren.';
  return error?.message || String(error);
}

// --- Settings --------------------------------------------------------------------

const DEFAULTS = { logins: true, uploads: true, lastId: null };
const settingsPath = () => path.join(app.getPath('userData'), 'activity.json');
let settings = null;

function getSettings() {
  if (!settings) {
    try {
      settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) };
    } catch {
      settings = { ...DEFAULTS };
    }
  }
  return settings;
}

function saveSettings(values) {
  settings = { ...getSettings(), ...values };
  fs.writeFileSync(settingsPath(), JSON.stringify(settings));
}

// --- The log ---------------------------------------------------------------------

async function list({ group, search, before }) {
  const conditions = ['($1::bigint IS NULL OR id < $1)'];
  if (Object.hasOwn(GROUPS, group || '')) conditions.push(GROUPS[group]);
  const text = String(search || '').trim().slice(0, 100);
  const pattern = text ? `%${text.replace(/[\\%_]/g, '\\$&')}%` : null;
  const { rows } = await db.withDatabase(DATABASE, (client) => client.query(
    `SELECT id, at, action, username, address, device, target, detail FROM activity
     WHERE ${conditions.join(' AND ')}
       AND ($2::text IS NULL OR username ILIKE $2 OR address ILIKE $2 OR target ILIKE $2)
     ORDER BY id DESC LIMIT ${PAGE + 1}`,
    [before || null, pattern],
  ));
  return {
    rows: rows.slice(0, PAGE).map((row) => ({ ...row, at: row.at.toISOString() })),
    older: rows.length > PAGE ? rows[PAGE - 1].id : null,
  };
}

/**
 * Logs a change of the website made in this app. The app signs in to the server with the token and not
 * as a user of the website, so the entry has no user. A failure must not undo or stop the change itself.
 */
async function record(action, target = null, detail = null) {
  try {
    await db.withDatabase(DATABASE, (client) => client.query(
      "INSERT INTO activity (action, username, device, target, detail) VALUES ($1, 'Desktop app', 'Home Server', $2, $3)",
      [action, target, detail],
    ));
  } catch (error) {
    if (error?.code !== '42P01') console.error('Activity log:', error.message);
  }
}

// --- Notifications ---------------------------------------------------------------

// One connection stays open for checking, because opening one costs more than the question itself.
let watcher = null;
let checking = false;
let waitUntil = 0;
// A notification that nothing refers to loses its click handler.
const shown = new Set();

function disconnect() {
  const old = watcher;
  watcher = null;
  waitUntil = 0;
  old?.client.end().catch(() => {});
}

function openPage() {
  const [win] = BrowserWindow.getAllWindows();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  win.webContents.send('activity:open');
}

function notify(title, body) {
  const notification = new Notification({ title, body, icon: path.join(__dirname, '..', 'src', 'assets', 'icon.png') });
  const forget = () => shown.delete(notification);
  notification.on('click', () => {
    forget();
    openPage();
  });
  notification.on('close', forget);
  notification.on('failed', forget);
  shown.add(notification);
  notification.show();
}

function announce(rows) {
  const texts = TEXTS[language];
  if (rows.length <= MAX_SEPARATE) {
    for (const row of rows) {
      const place = [row.address, row.device].filter(Boolean).join(' · ');
      notify(texts[row.action].replace('{name}', () => row.username || '?'), row.action === 'file.uploaded' ? row.target || '' : place);
    }
    return;
  }
  const counts = Object.entries(texts.counts)
    .map(([action, name]) => [rows.filter((row) => row.action === action).length, name])
    .filter(([count]) => count);
  notify(texts.summary, counts.map(([count, name]) => `${count} ${name}`).join(', '));
}

async function check() {
  const { logins, uploads, lastId } = getSettings();
  const pool = db.getPool();
  if (watcher && watcher.pool !== pool) disconnect();
  if (checking || !pool || !(logins || uploads) || Date.now() < waitUntil) return;
  checking = true;
  try {
    if (!watcher) {
      const client = await db.openDatabase(DATABASE);
      // The person may have disconnected or changed servers meanwhile.
      if (db.getPool() !== pool) {
        await client.end();
        return;
      }
      watcher = { pool, client };
    }
    const { client } = watcher;
    const { rows: [{ newest }] } = await client.query('SELECT coalesce(max(id), 0)::text AS newest FROM activity');
    if (newest === lastId) return;
    // The first check only marks where the log is, old entries are not news.
    const actions = [...(logins ? NOTIFY.logins : []), ...(uploads ? NOTIFY.uploads : [])];
    const { rows } = lastId === null ? { rows: [] } : await client.query(
      'SELECT action, username, address, device, target FROM activity WHERE id > $1 AND id <= $2 AND action = ANY($3) ORDER BY id LIMIT 1000',
      [lastId, newest, actions],
    );
    saveSettings({ lastId: newest });
    if (rows.length) announce(rows);
  } catch {
    // The website may not be installed or updated yet, or the server went away.
    disconnect();
    waitUntil = Date.now() + RETRY_MS;
  } finally {
    checking = false;
  }
}

function start() {
  // Windows shows notifications only from a program whose name it knows.
  if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'hu.homeserver.app' : process.execPath);
  setInterval(check, CHECK_MS).unref();
}

// --- IPC -------------------------------------------------------------------------

function handle(channel, action) {
  ipcMain.handle(channel, async (_event, argument) => {
    try {
      return { ok: true, ...await action(argument || {}) };
    } catch (error) {
      return { ok: false, message: explain(error) };
    }
  });
}

function register() {
  handle('activity:list', list);
  handle('activity:getSettings', () => {
    const { logins, uploads } = getSettings();
    return { logins, uploads };
  });
  handle('activity:saveSettings', ({ logins, uploads }) => {
    const wasOff = !getSettings().logins && !getSettings().uploads;
    // What happened while everything was off is not news.
    saveSettings({ logins: logins === true, uploads: uploads === true, ...(wasOff && { lastId: null }) });
  });
  ipcMain.on('app:language', (_event, value) => { language = value === 'en' ? 'en' : 'hu'; });
}

module.exports = { register, start, disconnect, record };
