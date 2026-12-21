const Minio = require('minio');
const path = require('path');
const fs = require('fs');
const mime = require('mime-types');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

// Az ennél nagyobb fájlok ekkora darabokban mennek fel.
const PART_SIZE = 16 * 1024 * 1024;

let client = null;
let connectionInfo = null;

function getClient() {
  return client;
}

function ensureClient() {
  if (!client) {
    throw new Error('Nincs aktív MinIO kapcsolat.');
  }
  return client;
}

function parseEndpoint(rawHost) {
  const value = String(rawHost || 'localhost').trim();
  const withoutProtocol = value.replace(/^https?:\/\//i, '');
  const host = withoutProtocol.split('/')[0].split(':')[0];
  return host || 'localhost';
}

async function connect(config) {
  disconnect();

  const endPoint = parseEndpoint(config.endPoint || config.host);
  const port = Number(config.port) || 9000;
  const useSSL = Boolean(config.useSSL || config.ssl);
  const nextClient = new Minio.Client({
    endPoint,
    port,
    useSSL,
    accessKey: config.accessKey,
    secretKey: config.secretKey,
    partSize: PART_SIZE,
  });

  let buckets;
  try {
    buckets = await nextClient.listBuckets();
  } catch (error) {
    if (!/Missing tag/i.test(error.message)) throw error;
    throw new Error('Ezen a porton nem a MinIO válaszolt. Valószínűleg rossz a port: a MinIO API portja kell, nem a weboldaláé.');
  }
  client = nextClient;
  // Átjárón át a helyi port minden indításkor más, ezért a szerver címe azonosít.
  connectionInfo = {
    endPoint: config.origin?.host || endPoint,
    port: config.origin?.port || port,
    useSSL,
    bucketCount: buckets.length,
  };

  return {
    ok: true,
    endPoint,
    port,
    useSSL,
    bucketCount: buckets.length,
  };
}

function disconnect() {
  client = null;
  connectionInfo = null;
  return { ok: true, disconnected: true };
}

async function listBuckets() {
  const buckets = await ensureClient().listBuckets();
  return {
    ok: true,
    buckets: buckets.map((bucket) => ({
      name: bucket.name,
      creationDate: bucket.creationDate ? bucket.creationDate.toISOString() : null,
    })),
  };
}

async function createBucket(bucketName, region = 'us-east-1') {
  const name = String(bucketName || '').trim();
  if (!name) {
    throw new Error('A bucket név kötelező.');
  }

  const exists = await ensureClient().bucketExists(name);
  if (exists) {
    throw new Error(`A bucket már létezik: ${name}`);
  }

  await ensureClient().makeBucket(name, region);
  return { ok: true, name };
}

function listObjects(bucketName, prefix = '') {
  return new Promise((resolve, reject) => {
    const objects = [];
    const stream = ensureClient().listObjectsV2(bucketName, prefix, false);

    stream.on('data', (obj) => {
      if (obj.prefix) {
        objects.push({
          type: 'folder',
          name: obj.prefix.slice(prefix.length).replace(/\/$/, ''),
          key: obj.prefix,
          size: null,
          lastModified: null,
        });
        return;
      }

      objects.push({
        type: 'file',
        name: path.posix.basename(obj.name),
        key: obj.name,
        size: obj.size,
        lastModified: obj.lastModified ? obj.lastModified.toISOString() : null,
        etag: obj.etag,
      });
    });

    stream.on('error', reject);
    stream.on('end', () => {
      objects.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'hu');
      });
      resolve({ ok: true, objects, prefix });
    });
  });
}

// A tároló összes fájlja, az almappákkal együtt.
function listAllObjects(bucketName) {
  return new Promise((resolve, reject) => {
    const objects = [];
    const stream = ensureClient().listObjectsV2(bucketName, '', true);
    stream.on('data', (obj) => objects.push({ key: obj.name, size: obj.size || 0 }));
    stream.on('error', reject);
    stream.on('end', () => resolve(objects));
  });
}

async function bucketStats(bucketName) {
  const objects = await listAllObjects(bucketName);
  return {
    ok: true,
    count: objects.length,
    size: objects.reduce((sum, obj) => sum + obj.size, 0),
  };
}

// withFiles nélkül csak üres tárolót töröl: a nem üreset maga a szerver utasítja el.
async function removeBucket(bucketName, { withFiles = false } = {}) {
  const target = ensureClient();
  if (withFiles) {
    const keys = (await listAllObjects(bucketName)).map((obj) => obj.key);
    for (let start = 0; start < keys.length; start += 1000) {
      const results = await target.removeObjects(bucketName, keys.slice(start, start + 1000));
      const errors = results.filter(Boolean);
      if (errors.length) {
        throw new Error('Nem minden fájl törölhető, ezért a tároló megmaradt.');
      }
    }
  }

  try {
    await target.removeBucket(bucketName);
  } catch (error) {
    if (error?.code !== 'BucketNotEmpty') throw error;
    throw new Error('A tároló nem üres, ezért megmaradt.');
  }
  return { ok: true, name: bucketName };
}

// Az objektum adatai, vagy null, ha nincs ilyen nevű objektum.
async function statObject(bucketName, objectKey) {
  try {
    const stat = await ensureClient().statObject(bucketName, objectKey);
    return {
      size: stat.size,
      lastModified: stat.lastModified ? stat.lastModified.toISOString() : null,
    };
  } catch (error) {
    if (error?.code === 'NotFound' || error?.code === 'NoSuchKey') return null;
    throw error;
  }
}

async function uploadObject(bucketName, objectKey, filePath, { onBytes, signal } = {}) {
  if (!fs.existsSync(filePath)) {
    throw new Error('A feltöltendő fájl nem található.');
  }

  const key = objectKey || path.basename(filePath);
  const stat = fs.statSync(filePath);
  const target = ensureClient();
  const counter = new Transform({
    transform(chunk, _encoding, callback) {
      onBytes?.(chunk.length);
      callback(null, chunk);
    },
  });
  // Olvasási hibánál és megszakításnál a putObject magától nem áll le, ezért a
  // fájl olvasását külön is figyeljük.
  const stop = new AbortController();
  const reading = pipeline(fs.createReadStream(filePath), counter, {
    signal: signal ? AbortSignal.any([signal, stop.signal]) : stop.signal,
  });
  const sending = target.putObject(bucketName, key, counter, stat.size, {
    'content-type': mime.lookup(filePath) || 'application/octet-stream',
  });

  let etag;
  try {
    [etag] = await Promise.all([sending, reading]);
  } catch (error) {
    if (stat.size > PART_SIZE) {
      // A félbemaradt darabok ne foglaljanak helyet a szerveren.
      await target.removeIncompleteUpload(bucketName, key).catch(() => {});
    }
    throw error;
  } finally {
    stop.abort();
  }
  return {
    ok: true,
    bucket: bucketName,
    key,
    size: stat.size,
    etag,
  };
}

async function downloadObject(bucketName, objectKey, destinationPath) {
  await ensureClient().fGetObject(bucketName, objectKey, destinationPath);
  return {
    ok: true,
    bucket: bucketName,
    key: objectKey,
    path: destinationPath,
  };
}

async function removeObject(bucketName, objectKey) {
  await ensureClient().removeObject(bucketName, objectKey);
  return {
    ok: true,
    bucket: bucketName,
    key: objectKey,
  };
}

async function removeObjects(bucketName, objectKeys) {
  const keys = (objectKeys || []).filter(Boolean);
  if (!keys.length) {
    throw new Error('Nincs törlendő objektum.');
  }

  await ensureClient().removeObjects(bucketName, keys);
  return {
    ok: true,
    bucket: bucketName,
    removed: keys.length,
  };
}

module.exports = {
  getClient,
  connect,
  disconnect,
  listBuckets,
  createBucket,
  bucketStats,
  removeBucket,
  listObjects,
  statObject,
  uploadObject,
  downloadObject,
  removeObject,
  removeObjects,
  getConnectionInfo: () => connectionInfo,
};
