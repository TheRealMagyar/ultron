const { app, ipcMain, nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const minio = require('./minio');

// Ennél nagyobb képet előnézethez nem töltünk le.
const MAX_SOURCE_BYTES = 40 * 1024 * 1024;
const MAX_THUMB_BYTES = 1024 * 1024;

// Ezeket a Chromium nem tudja megjeleníteni, a Windows viszont igen, ha van hozzá kodek.
const SHELL_ONLY = /\.(heic|heif)$/i;

function cachePath({ bucket, key, etag }) {
  const info = minio.getConnectionInfo();
  if (!info) throw new Error('Nincs aktív MinIO kapcsolat.');
  const id = JSON.stringify([info.endPoint, info.port, bucket, key, etag || '']);
  const hash = crypto.createHash('sha256').update(id).digest('hex');
  return path.join(app.getPath('userData'), 'thumbnails', hash.slice(0, 2), `${hash}.jpg`);
}

async function readObject(bucket, key) {
  const client = minio.getClient();
  if (!client) throw new Error('Nincs aktív MinIO kapcsolat.');

  const stream = await client.getObject(bucket, key);
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > MAX_SOURCE_BYTES) {
      stream.destroy();
      throw new Error('A kép túl nagy az előnézethez.');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function convertWithShell(data, key, size) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'home-server-'));
  try {
    const file = path.join(dir, `image${path.posix.extname(key).toLowerCase()}`);
    await fs.writeFile(file, data);
    const image = await nativeImage.createThumbnailFromPath(file, { width: size, height: size });
    return image.toJPEG(85);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

function handle(channel, task) {
  ipcMain.handle(channel, async (_event, payload) => {
    try {
      return { ok: true, data: await task(payload) };
    } catch (error) {
      return { ok: false, message: error?.message || String(error) };
    }
  });
}

function register() {
  handle('preview:getThumb', async (item) => {
    try {
      return await fs.readFile(cachePath(item));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  });

  handle('preview:saveThumb', async ({ data, ...item }) => {
    const bytes = Buffer.from(data);
    if (!bytes.length || bytes.length > MAX_THUMB_BYTES) return false;
    const target = cachePath(item);
    await fs.mkdir(path.dirname(target), { recursive: true });
    // Átnevezéssel kerül a helyére, így félbehagyott írásból nem marad hibás kép.
    const temp = `${target}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temp, bytes);
    await fs.rename(temp, target);
    return true;
  });

  handle('preview:readImage', async ({ bucket, key, size }) => {
    const data = await readObject(bucket, key);
    return SHELL_ONLY.test(key) ? convertWithShell(data, key, size) : data;
  });
}

module.exports = { register };
