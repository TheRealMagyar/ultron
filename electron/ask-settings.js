// Az AI beállításai. A kulcsok az operációs rendszerrel titkosítva kerülnek a lemezre.
const { app, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { canEncrypt } = require('./connections');

const CLAUDE_MODELS = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'];

// Titkosítás nélkül a kulcs csak az alkalmazás bezárásáig marad meg.
const sessionKeys = {};

function storePath() {
  return path.join(app.getPath('userData'), 'ask.json');
}

function readStore() {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(storePath(), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Az AI beállításait tároló fájl sérült.');
  }
  return {
    provider: saved.provider === 'custom' ? 'custom' : 'claude',
    share: saved.share === true,
    claude: { model: CLAUDE_MODELS[0], key: null, ...saved.claude },
    custom: { url: '', model: '', key: null, ...saved.custom },
  };
}

function writeStore(store) {
  const target = storePath();
  fs.writeFileSync(`${target}.tmp`, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(`${target}.tmp`, target);
}

function get() {
  const store = readStore();
  const toPublic = ({ key, ...rest }, name) => ({ ...rest, hasKey: Boolean(key || sessionKeys[name]) });
  return {
    provider: store.provider,
    share: store.share,
    claude: toPublic(store.claude, 'claude'),
    custom: toPublic(store.custom, 'custom'),
  };
}

function normalizeUrl(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    throw new Error('Az AI címe nem érvényes. Így kezdődjön: http:// vagy https://');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Az AI címe nem érvényes. Így kezdődjön: http:// vagy https://');
  }
  return url.href.replace(/\/+$/, '');
}

function save({ provider, model, url, key }) {
  const store = readStore();
  const name = provider === 'custom' ? 'custom' : 'claude';
  const next = store[name];

  if (name === 'claude') {
    if (!CLAUDE_MODELS.includes(model)) throw new Error('Ismeretlen modell.');
  } else {
    const address = normalizeUrl(url);
    // A régi címhez mentett kulcs nem mehet egy másik szerverhez.
    if (address !== next.url) {
      next.key = null;
      delete sessionKeys.custom;
    }
    next.url = address;
    if (!String(model || '').trim()) throw new Error('Add meg a modell nevét.');
  }
  next.model = String(model).trim();

  let keySkipped = false;
  const typed = String(key || '').trim();
  if (typed) {
    if (canEncrypt()) {
      next.key = safeStorage.encryptString(typed).toString('base64');
      delete sessionKeys[name];
    } else {
      next.key = null;
      sessionKeys[name] = typed;
      keySkipped = true;
    }
  }
  if (name === 'claude' && !next.key && !sessionKeys.claude) throw new Error('Add meg a Claude API-kulcsodat.');

  store.provider = name;
  writeStore(store);
  return { keySkipped };
}

function setShare(share) {
  writeStore({ ...readStore(), share: Boolean(share) });
}

// A csevegéshez: a kiválasztott AI minden adata, visszafejtett kulccsal.
function getActive() {
  const store = readStore();
  const { key, ...rest } = store[store.provider];
  let secret = sessionKeys[store.provider] || '';
  if (!secret && key) {
    try {
      secret = safeStorage.decryptString(Buffer.from(key, 'base64'));
    } catch {
      throw new Error('A mentett API-kulcs nem fejthető vissza ezen a gépen. Add meg újra a Beállításokban.');
    }
  }
  if (store.provider === 'claude' && !secret) throw new Error('Add meg a Claude API-kulcsodat a Beállításokban.');
  if (store.provider === 'custom' && !rest.url) throw new Error('Add meg az AI címét a Beállításokban.');
  return { provider: store.provider, ...rest, key: secret };
}

module.exports = { get, save, setShare, getActive };
