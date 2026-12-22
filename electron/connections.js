const { app, safeStorage } = require('electron');
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

const SERVICES = ['postgres', 'minio'];

// Goes into the Windows user folder (%APPDATA%\home-server), not into the project.
function storePath() {
  return path.join(app.getPath('userData'), 'connections.json');
}

function emptyStore() {
  return { version: 1, connections: [], trustedCertificates: {}, mode: 'manual', gateway: null };
}

function readStore() {
  let text;
  try {
    text = fs.readFileSync(storePath(), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return emptyStore();
    throw error;
  }

  try {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed.connections)) throw new Error('Hibás formátum.');
    return { ...emptyStore(), ...parsed };
  } catch {
    // A damaged file is set aside, so that the next save does not overwrite it.
    fs.renameSync(storePath(), `${storePath()}.serult-${Date.now()}`);
    return emptyStore();
  }
}

function writeStore(store) {
  const target = storePath();
  const temporary = `${target}.tmp`;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(temporary, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, target);
}

function canEncrypt() {
  if (!safeStorage.isEncryptionAvailable()) return false;
  // On Linux without a keyring, the "encryption" would only be a built-in key.
  return !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text');
}

function normalize(service, config) {
  if (!SERVICES.includes(service)) throw new Error('Ismeretlen szolgáltatás.');

  const connection = {
    service,
    host: String(config.host || '').trim(),
    port: Number(config.port),
    user: String(config.user || '').trim(),
    database: service === 'postgres' ? String(config.database || '').trim() : '',
    ssl: Boolean(config.ssl),
  };
  if (!connection.host || !connection.port || !connection.user) {
    throw new Error('A mentéshez add meg a szerver címét, a portot és a felhasználót.');
  }
  return connection;
}

// A saved password can be used only for the same server and user.
function sameAccount(a, b) {
  return a.service === b.service
    && a.host.toLowerCase() === b.host.toLowerCase()
    && a.port === b.port
    && a.user === b.user;
}

// The interface never gets the secret, only whether one is saved.
function toPublic({ secret, ...connection }) {
  return { ...connection, hasSecret: Boolean(secret) };
}

function list(service) {
  return readStore().connections
    .filter((item) => item.service === service)
    .map(toPublic);
}

function save(service, config) {
  const connection = normalize(service, config);
  const store = readStore();
  const existing = store.connections.find(
    (item) => sameAccount(item, connection) && item.database === connection.database,
  );
  const selected = store.connections.find((item) => item.id === config.connectionId);

  let secret = existing?.secret || null;
  if (!secret && selected && sameAccount(selected, connection)) secret = selected.secret;

  let secretSkipped = false;
  if (config.secret) {
    if (canEncrypt()) {
      secret = safeStorage.encryptString(config.secret).toString('base64');
    } else {
      secret = null;
      secretSkipped = true;
    }
  }

  const saved = { id: existing?.id || randomUUID(), ...connection, secret };
  if (existing) {
    store.connections[store.connections.indexOf(existing)] = saved;
  } else {
    store.connections.push(saved);
  }
  writeStore(store);
  return { connection: toPublic(saved), secretSkipped };
}

function remove(id) {
  const store = readStore();
  store.connections = store.connections.filter((item) => item.id !== id);
  writeStore(store);
}

function resolveSecret(service, config) {
  if (config.secret || !config.connectionId) return config.secret;

  const saved = readStore().connections.find((item) => item.id === config.connectionId);
  if (!saved?.secret) return config.secret;

  if (!sameAccount(saved, normalize(service, config))) {
    throw new Error('A mentett jelszó csak az eredeti szerverhez és felhasználóhoz használható. Add meg újra a jelszót.');
  }

  try {
    return safeStorage.decryptString(Buffer.from(saved.secret, 'base64'));
  } catch {
    throw new Error('A mentett jelszó nem fejthető vissza ezen a gépen. Add meg újra, majd mentsd el a kapcsolatot.');
  }
}

function certificateKey(host, port) {
  return `${String(host).trim().toLowerCase()}:${Number(port)}`;
}

function getTrustedCertificate(host, port) {
  return readStore().trustedCertificates[certificateKey(host, port)] || null;
}

function trustCertificate(host, port, { fingerprint, pem }) {
  const store = readStore();
  store.trustedCertificates[certificateKey(host, port)] = { fingerprint, pem };
  writeStore(store);
}

function forgetCertificate(host, port) {
  const store = readStore();
  delete store.trustedCertificates[certificateKey(host, port)];
  writeStore(store);
}

// Without encryption, the token is kept only until the app is closed.
let sessionToken = null;
// The key that the gateway gave after a good two-factor code. It is saved only on a remembered computer.
let sessionKey = null;

function getSettings() {
  const { mode, gateway } = readStore();
  return {
    mode,
    host: gateway?.host || '',
    port: gateway?.port || null,
    hasToken: Boolean(sessionToken || gateway?.token),
  };
}

function saveSettings({ mode, host, port, token }) {
  const store = readStore();
  store.mode = mode === 'token' ? 'token' : 'manual';

  let tokenSkipped = false;
  if (store.mode === 'token') {
    let encrypted = store.gateway?.token || null;
    if (token) {
      sessionToken = token;
      sessionKey = null;
      encrypted = canEncrypt() ? safeStorage.encryptString(token).toString('base64') : null;
      tokenSkipped = !encrypted;
    }
    if (!encrypted && !sessionToken) throw new Error('Add meg a tokent.');
    store.gateway = { host, port, token: encrypted, session: token ? null : store.gateway?.session || null };
  }
  writeStore(store);
  return { tokenSkipped };
}

function getGateway() {
  const { gateway } = readStore();
  if (!gateway) throw new Error('Még nincs beállítva a szerver.');

  let token = sessionToken;
  if (!token && gateway.token) {
    try {
      token = safeStorage.decryptString(Buffer.from(gateway.token, 'base64'));
    } catch {
      throw new Error('A mentett token nem fejthető vissza ezen a gépen. Add meg újra a Beállításokban.');
    }
  }
  if (!token) throw new Error('Add meg a tokent a Beállításokban.');
  return { host: gateway.host, port: gateway.port, token, session: getSession(gateway) };
}

function getSession(gateway) {
  if (sessionKey || !gateway.session) return sessionKey;
  try {
    return safeStorage.decryptString(Buffer.from(gateway.session, 'base64'));
  } catch {
    // The gateway will ask for a code again.
    return null;
  }
}

function saveSession(key, remember) {
  const store = readStore();
  sessionKey = key;
  store.gateway.session = key && remember && canEncrypt() ? safeStorage.encryptString(key).toString('base64') : null;
  writeStore(store);
}

module.exports = {
  canEncrypt,
  canEncrypt,
  getSettings,
  saveSettings,
  getGateway,
  saveSession,
  list,
  save,
  remove,
  resolveSecret,
  getTrustedCertificate,
  trustCertificate,
  forgetCertificate,
};
