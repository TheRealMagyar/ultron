const { app, BrowserWindow, ipcMain, dialog, nativeTheme, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const minio = require('./minio');
const previews = require('./previews');
const connections = require('./connections');
const gateway = require('./gateway');
const twoFactorIpc = require('./two-factor-ipc');
const cloudflare = require('./cloudflare');
const torrents = require('./torrents');
const torrentIpc = require('./torrent-ipc');
const projects = require('./projects');
const projectIpc = require('./project-ipc');
const dbBrowser = require('./db-browser');
const databases = require('./databases');
const player = require('./player');
const converter = require('./converter');
const webAdmin = require('./web-admin');
const activity = require('./activity');
const people = require('./people');
const ask = require('./ask');
const mcp = require('./mcp');

// The certificate shown last: only this one can be accepted.
let pendingCertificate = null;
const { uploadItems, collectFolder } = require('./uploads');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'Home Server',
    backgroundColor: '#080d22',
    icon: path.join(__dirname, '..', 'src', 'assets', 'icon.png'),
    autoHideMenuBar: true,
    // The title bar and its buttons are drawn by index.html.
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // On macOS the system buttons would appear on top of our own ones.
  if (process.platform === 'darwin') win.setWindowButtonVisibility(false);

  const sendMaximized = () => win.webContents.send('window:maximized', win.isMaximized());
  win.on('maximize', sendMaximized);
  win.on('unmaximize', sendMaximized);
  win.webContents.on('did-finish-load', sendMaximized);

  win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  return win;
}

function toErrorPayload(error) {
  return {
    ok: false,
    message: error?.message || String(error),
  };
}

function getWindowFromEvent(event) {
  return BrowserWindow.fromWebContents(event.sender);
}

ipcMain.on('window:minimize', (event) => getWindowFromEvent(event)?.minimize());
ipcMain.on('window:close', (event) => getWindowFromEvent(event)?.close());
ipcMain.on('window:toggleMaximize', (event) => {
  const win = getWindowFromEvent(event);
  if (win?.isMaximized()) win.unmaximize();
  else win?.maximize();
});

// The interface is opened as a file, so it can get the picture for drawing the globe only from here.
const PLANET_IMAGES = ['earth', 'clouds', 'mars'];
ipcMain.handle('app:planetImage', (_event, name) => {
  if (!PLANET_IMAGES.includes(name)) throw new Error('Ismeretlen bolygókép.');
  return fs.promises.readFile(path.join(__dirname, '..', 'src', 'planets', `${name}.jpg`));
});

const DIALOG_TITLES = {
  hu: { upload: 'Fájlok feltöltése', uploadFolder: 'Mappa feltöltése', download: 'Fájl mentése' },
  en: { upload: 'Upload files', uploadFolder: 'Upload folder', download: 'Save file' },
};
let dialogTitles = DIALOG_TITLES.hu;

ipcMain.on('app:language', (_event, language) => {
  dialogTitles = language === 'en' ? DIALOG_TITLES.en : DIALOG_TITLES.hu;
});

let nextConflictId = 1;

// Asks the window what to do with a file whose name exists already.
function askConflict(webContents, conflict) {
  return new Promise((resolve) => {
    const id = nextConflictId;
    nextConflictId += 1;

    const finish = (answer) => {
      ipcMain.removeListener('minio:conflictAnswer', onAnswer);
      webContents.removeListener('destroyed', onClosed);
      webContents.removeListener('did-navigate', onClosed);
      resolve(answer);
    };
    const onAnswer = (event, reply) => {
      if (event.sender === webContents && reply?.id === id) finish(reply.answer);
    };
    const onClosed = () => finish(null);

    ipcMain.on('minio:conflictAnswer', onAnswer);
    webContents.once('destroyed', onClosed);
    webContents.once('did-navigate', onClosed);

    const { filePath, ...details } = conflict;
    webContents.send('minio:conflict', {
      id,
      ...details,
      newSize: fs.statSync(filePath, { throwIfNoEntry: false })?.size ?? null,
    });
  });
}

previews.register();
torrentIpc.register();
projectIpc.register();
dbBrowser.register();
databases.register();
player.register();
converter.register();
ask.register();
twoFactorIpc.register();
webAdmin.register();
activity.register();
people.register();

let activeUpload = null;

async function runUpload(event, collect, bucket) {
  if (activeUpload) throw new Error('Már folyamatban van egy feltöltés.');

  const controller = new AbortController();
  activeUpload = controller;
  let lastSent = 0;
  const onProgress = (progress) => {
    // Many small files must not flood the window with messages.
    const now = Date.now();
    if (now - lastSent < 100 || event.sender.isDestroyed()) return;
    lastSent = now;
    event.sender.send('minio:uploadProgress', progress);
  };

  try {
    const { items, failed } = await collect();
    const outcome = await uploadItems(
      minio,
      bucket,
      items,
      (conflict) => askConflict(event.sender, conflict),
      { onProgress, signal: controller.signal },
    );
    return { ok: true, ...outcome, failed: [...failed, ...outcome.failed] };
  } finally {
    activeUpload = null;
  }
}

app.whenReady().then(() => {
  // The title bar of the window should be dark too.
  nativeTheme.themeSource = 'dark';
  createWindow();
  ask.start();
  activity.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

async function disconnectAll() {
  activeUpload?.abort();
  player.stop();
  activity.disconnect();
  await db.disconnect().catch(() => {});
  minio.disconnect();
  torrentIpc.cancelDownload();
  torrents.disconnect();
  projectIpc.cancelUpload();
  projects.disconnect();
  ask.cancel();
  mcp.disconnect();
  gateway.disconnect();
}

app.on('window-all-closed', async () => {
  await disconnectAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

async function connectService(service, label, connect) {
  if (!service) return { ok: false, message: `A szerveren nincs beállítva: ${label}.` };
  if (!service.reachable) return { ok: false, message: `A szerveren most nem fut: ${label}.` };
  try {
    return await connect(service);
  } catch (error) {
    return toErrorPayload(error);
  }
}

ipcMain.handle('settings:get', () => {
  try {
    return { ok: true, defaultPort: gateway.DEFAULT_PORT, domainPort: cloudflare.PORT, ...connections.getSettings() };
  } catch (error) {
    return toErrorPayload(error);
  }
});

// The email code can be switched only in the Cloudflare account, so a leaked token is not enough for it.
ipcMain.handle('settings:openLoginCode', () => shell.openExternal(cloudflare.CODE_SETTINGS));

ipcMain.handle('settings:save', async (_event, settings) => {
  try {
    // An address copied from the browser works too.
    const host = String(settings.host || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const port = Number(settings.port) || gateway.DEFAULT_PORT;
    const token = String(settings.token || '').replace(/\s+/g, '');
    if (settings.mode === 'token') {
      if (!host) throw new Error('Add meg a szerver címét.');
      if (token) gateway.parseToken(token);
    }
    const result = connections.saveSettings({ mode: settings.mode, host, port, token });
    await disconnectAll();
    return { ok: true, ...result };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('gateway:connect', async () => {
  try {
    await disconnectAll();
    const target = connections.getGateway();
    const { services, twoFactor } = await gateway.connect(target);
    const origin = { host: target.host, port: target.port };

    // The traffic between the local port of gateway.js and the server is encrypted.
    const [postgres, storage] = await Promise.all([
      connectService(services.postgres, 'PostgreSQL', (service) => db.connect({
        host: '127.0.0.1',
        port: service.port,
        database: service.database,
        user: service.user,
        password: service.password,
        ssl: false,
      })),
      connectService(services.minio, 'MinIO', (service) => minio.connect({
        host: '127.0.0.1',
        port: service.port,
        accessKey: service.user,
        secretKey: service.password,
        origin,
      })),
    ]);
    return {
      ok: true,
      host: target.host,
      twoFactor,
      mcp: mcp.connect(services.mcp),
      postgres,
      minio: storage,
      torrent: torrents.connect(services.torrent, services['torrent-manager']),
      project: projects.connect(services.projects),
    };
  } catch (error) {
    return { ...toErrorPayload(error), needsCode: error.reply === 'code' };
  }
});

ipcMain.handle('gateway:status', async () => {
  try {
    return { ok: true, status: await gateway.status(connections.getGateway()) };
  } catch (error) {
    return { ...toErrorPayload(error), outdated: error.reply === 'unknown', needsCode: error.reply === 'code' };
  }
});

ipcMain.handle('gateway:disconnect', async () => {
  await disconnectAll();
  return { ok: true };
});

ipcMain.handle('db:connect', async (_event, config) => {
  try {
    pendingCertificate = null;
    const password = connections.resolveSecret('postgres', config);
    const trusted = config.ssl ? connections.getTrustedCertificate(config.host, config.port) : null;
    return await db.connect({ ...config, password }, trusted);
  } catch (error) {
    if (!error?.certificate) return toErrorPayload(error);
    pendingCertificate = error.certificate;
    const { pem, ...certificate } = error.certificate;
    return { ...toErrorPayload(error), certificate };
  }
});

ipcMain.handle('db:trustCertificate', (_event, fingerprint) => {
  try {
    const certificate = pendingCertificate;
    if (!certificate || certificate.changed || certificate.fingerprint !== fingerprint) {
      throw new Error('Ez a tanúsítvány nem fogadható el. Próbálj újra kapcsolódni.');
    }
    connections.trustCertificate(certificate.host, certificate.port, certificate);
    pendingCertificate = null;
    return { ok: true };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('db:forgetCertificate', (_event, { host, port }) => {
  try {
    connections.forgetCertificate(host, port);
    return { ok: true };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('connections:list', (_event, service) => {
  try {
    return { ok: true, connections: connections.list(service) };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('connections:save', (_event, { service, config }) => {
  try {
    return { ok: true, ...connections.save(service, config) };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('connections:remove', (_event, id) => {
  try {
    connections.remove(id);
    return { ok: true };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('db:disconnect', async () => {
  try {
    return await db.disconnect();
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('db:query', async (_event, sql) => {
  try {
    return await db.query(sql);
  } catch (error) {
    return toErrorPayload(dbBrowser.explainQueryError(error));
  }
});

ipcMain.handle('db:listTables', async () => {
  try {
    return await db.listTables();
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:connect', async (_event, config) => {
  try {
    const secretKey = connections.resolveSecret('minio', config);
    return await minio.connect({ ...config, accessKey: config.user, secretKey });
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:disconnect', async () => {
  try {
    activeUpload?.abort();
    return minio.disconnect();
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:listBuckets', async () => {
  try {
    return await minio.listBuckets();
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:createBucket', async (_event, bucketName) => {
  try {
    return await minio.createBucket(bucketName);
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:bucketStats', async (_event, bucket) => {
  try {
    return await minio.bucketStats(bucket);
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:removeBucket', async (_event, { bucket, withFiles }) => {
  try {
    if (activeUpload) throw new Error('Feltöltés közben nem törölhető tároló.');
    return await minio.removeBucket(bucket, { withFiles: withFiles === true });
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:listObjects', async (_event, { bucket, prefix }) => {
  try {
    return await minio.listObjects(bucket, prefix || '');
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:upload', async (event, { bucket, prefix }) => {
  try {
    const win = getWindowFromEvent(event);
    const result = await dialog.showOpenDialog(win, {
      title: dialogTitles.upload,
      properties: ['openFile', 'multiSelections'],
    });

    if (result.canceled || !result.filePaths.length) {
      return { ok: true, canceled: true, uploaded: [] };
    }

    const basePrefix = prefix || '';
    const items = result.filePaths.map((filePath) => ({
      filePath,
      key: `${basePrefix}${path.basename(filePath)}`.replace(/\\/g, '/'),
      size: fs.statSync(filePath, { throwIfNoEntry: false })?.size ?? 0,
    }));

    return await runUpload(event, async () => ({ items, failed: [] }), bucket);
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:uploadFolder', async (event, { bucket, prefix }) => {
  try {
    const result = await dialog.showOpenDialog(getWindowFromEvent(event), {
      title: dialogTitles.uploadFolder,
      properties: ['openDirectory'],
    });

    if (result.canceled || !result.filePaths.length) {
      return { ok: true, canceled: true, uploaded: [] };
    }

    return await runUpload(event, () => collectFolder(result.filePaths[0], prefix || ''), bucket);
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:cancelUpload', () => {
  activeUpload?.abort();
  return { ok: true };
});

ipcMain.handle('minio:download', async (event, { bucket, key, suggestedName }) => {
  try {
    const win = getWindowFromEvent(event);
    const result = await dialog.showSaveDialog(win, {
      title: dialogTitles.download,
      defaultPath: suggestedName || path.basename(key),
    });

    if (result.canceled || !result.filePath) {
      return { ok: true, canceled: true };
    }

    const downloaded = await minio.downloadObject(bucket, key, result.filePath);
    return { ok: true, canceled: false, ...downloaded };
  } catch (error) {
    return toErrorPayload(error);
  }
});

ipcMain.handle('minio:remove', async (_event, { bucket, keys }) => {
  try {
    if (Array.isArray(keys)) {
      return await minio.removeObjects(bucket, keys);
    }
    return await minio.removeObject(bucket, keys);
  } catch (error) {
    return toErrorPayload(error);
  }
});
