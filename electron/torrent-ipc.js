const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const connections = require('./connections');
const torrents = require('./torrents');
const watcher = require('./torrent-watch');

const ACTIONS = { start: torrents.start, stop: torrents.stop, remove: torrents.remove };

let activeDownload = null;

function windowOf(event) {
  return BrowserWindow.fromWebContents(event.sender);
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

function settingsPath() {
  return path.join(app.getPath('userData'), 'torrents.json');
}

function isWatching() {
  try {
    return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')).watch === true;
  } catch {
    return false;
  }
}

async function addFile(filePath) {
  const name = path.basename(filePath);
  try {
    await torrents.addFile(filePath);
    return { ok: true, name };
  } catch (error) {
    return { ok: false, name, message: error.message };
  }
}

function startWatching() {
  watcher.start(app.getPath('downloads'), async (filePath) => {
    const result = await addFile(filePath);
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send('torrents:autoAdded', result);
    }
  });
}

async function add(event, title) {
  const chosen = await dialog.showOpenDialog(windowOf(event), {
    title,
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Torrent', extensions: ['torrent'] }],
  });
  const results = [];
  for (const filePath of chosen.canceled ? [] : chosen.filePaths) {
    results.push(await addFile(filePath));
  }
  return { results };
}

async function download(event, { hash, title }) {
  if (activeDownload) throw new Error('Már folyamatban van egy letöltés.');
  const controller = new AbortController();
  activeDownload = controller;
  try {
    const chosen = await dialog.showOpenDialog(windowOf(event), {
      title,
      defaultPath: app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (chosen.canceled || !chosen.filePaths.length) return { canceled: true };

    let lastSent = 0;
    const saved = await torrents.download(connections.getGateway(), hash, chosen.filePaths[0], {
      signal: controller.signal,
      onProgress: (progress) => {
        const now = Date.now();
        if (now - lastSent < 100 || event.sender.isDestroyed()) return;
        lastSent = now;
        event.sender.send('torrents:downloadProgress', progress);
      },
    });
    return { canceled: false, path: saved };
  } catch (error) {
    if (controller.signal.aborted) return { canceled: true };
    throw error;
  } finally {
    activeDownload = null;
  }
}

function cancelDownload() {
  activeDownload?.abort();
}

function register() {
  handle('torrents:list', () => torrents.list());
  handle('torrents:add', add);
  handle('torrents:addData', (_event, file) => torrents.add(file));
  handle('torrents:act', (_event, { action, hash }) => {
    if (!Object.hasOwn(ACTIONS, action)) throw new Error('Ismeretlen művelet.');
    return ACTIONS[action](hash);
  });
  handle('torrents:settings', () => torrents.settings());
  handle('torrents:saveSettings', (_event, values) => torrents.saveSettings(values));
  handle('torrents:resize', (_event, size) => torrents.resize(size));
  handle('torrents:download', download);
  handle('torrents:cancelDownload', cancelDownload);
  handle('torrents:getWatching', () => ({ watching: isWatching() }));
  ipcMain.handle('torrents:setWatching', (_event, enabled) => {
    try {
      if (enabled) startWatching();
      else watcher.stop();
      fs.writeFileSync(settingsPath(), JSON.stringify({ watch: Boolean(enabled) }));
      return { ok: true, watching: Boolean(enabled) };
    } catch (error) {
      watcher.stop();
      return { ok: false, watching: false, message: error.message };
    }
  });

  app.whenReady().then(() => {
    try {
      if (isWatching()) startWatching();
    } catch {
      // Ha a mappa nem figyelhető, a kézi hozzáadás attól még működik.
    }
  });
}

module.exports = { register, cancelDownload };
