const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const projects = require('./projects');

const ACTIONS = {
  start: projects.start,
  stop: projects.stop,
  restart: projects.restart,
  remove: async (id) => {
    const result = await projects.remove(id);
    saveFolder(id);
    return result;
  },
};

let activeUpload = null;

function handle(channel, action) {
  ipcMain.handle(channel, async (event, argument) => {
    try {
      return { ok: true, ...await action(event, argument) };
    } catch (error) {
      return { ok: false, message: error?.message || String(error) };
    }
  });
}

// Remembers for each project which folder it was uploaded from, so that an update starts there.
function foldersPath() {
  return path.join(app.getPath('userData'), 'projects.json');
}

function readFolders() {
  try {
    return JSON.parse(fs.readFileSync(foldersPath(), 'utf8'));
  } catch {
    return {};
  }
}

// Without a folder, it forgets the project.
function saveFolder(id, folder) {
  try {
    fs.writeFileSync(foldersPath(), JSON.stringify({ ...readFolders(), [id]: folder }));
  } catch {
    // It works without this too, only the folder has to be found again.
  }
}

async function upload(event, { id, title }) {
  if (activeUpload) throw new Error('Már folyamatban van egy feltöltés.');
  const controller = new AbortController();
  activeUpload = controller;
  try {
    const known = id && readFolders()[id];
    const chosen = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title,
      ...(known && fs.existsSync(known) && { defaultPath: known }),
      properties: ['openDirectory'],
    });
    if (chosen.canceled || !chosen.filePaths.length) return { canceled: true };

    const [folder] = chosen.filePaths;
    let lastSent = 0;
    const result = await projects.upload({ id, name: path.basename(folder), folder }, {
      signal: controller.signal,
      onProgress: (progress) => {
        const now = Date.now();
        if (now - lastSent < 100 || event.sender.isDestroyed()) return;
        lastSent = now;
        event.sender.send('projects:uploadProgress', progress);
      },
    });
    saveFolder(result.id, folder);
    return { canceled: false, ...result };
  } catch (error) {
    if (controller.signal.aborted) return { canceled: true };
    throw error;
  } finally {
    activeUpload = null;
  }
}

function cancelUpload() {
  activeUpload?.abort();
}

function register() {
  handle('projects:list', () => projects.list());
  handle('projects:log', (_event, { id, after }) => projects.log(id, after));
  handle('projects:act', (_event, { action, id }) => {
    if (!Object.hasOwn(ACTIONS, action)) throw new Error('Ismeretlen művelet.');
    return ACTIONS[action](id);
  });
  handle('projects:upload', upload);
  handle('projects:cancelUpload', cancelUpload);
}

module.exports = { register, cancelUpload };
