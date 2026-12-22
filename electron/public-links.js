// Links of the website that let anyone view one file without an account, see web/lib/public-links.ts.
// The database keeps only the hash of the token. The website also keeps the token sealed with a key that this app does
// not have, so the app remembers the tokens of its own links itself, encrypted in the user's folder.
const { app, safeStorage } = require('electron');
const { createHash, randomBytes } = require('crypto');
const fs = require('fs');
const path = require('path');
const connections = require('./connections');
const minio = require('./minio');

const storePath = () => path.join(app.getPath('userData'), 'public-links.json');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Used alone where nothing can be encrypted: then a link can be copied again only until the app is closed.
const tokens = new Map();

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(storePath(), 'utf8'));
  } catch {
    // Without the file the links still work, they only cannot be copied again.
    return {};
  }
}

function remember(token) {
  const hash = hashToken(token);
  tokens.set(hash, token);
  if (!connections.canEncrypt()) return;
  const store = { ...readStore(), [hash]: safeStorage.encryptString(token).toString('base64') };
  const temporary = `${storePath()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(store), { mode: 0o600 });
  fs.renameSync(temporary, storePath());
}

function recall(hash) {
  if (tokens.has(hash)) return tokens.get(hash);
  const encrypted = readStore()[hash];
  if (!encrypted || !connections.canEncrypt()) return null;
  try {
    return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
  } catch {
    return null;
  }
}

/** The address of a link from its hash, or empty if this computer did not make it. */
function addressOf(hash, siteUrl) {
  const token = recall(hash);
  return token && siteUrl ? `${siteUrl}/s/${token}` : '';
}

/** The link of the file, or null. The link of an earlier file with the same name does not count. */
async function find(client, siteUrl, { bucket, path: key }) {
  const { rows: [link] } = await client.query(
    'SELECT token_hash AS hash, etag FROM links WHERE bucket = $1 AND path = $2',
    [bucket, key],
  );
  if (!link || (await minio.statObject(bucket, key))?.etag !== link.etag) return null;
  return { url: addressOf(link.hash, siteUrl) };
}

/** Creates the link. A previous link of the file stops working. */
async function create(client, siteUrl, { bucket, path: key }) {
  if (!siteUrl) throw new Error('Előbb add meg a weboldal címét az Emberek oldalon, a Meghívók lapon.');
  const file = await minio.statObject(bucket, key);
  if (!file) throw new Error('Ez a fájl már nem létezik.');
  const token = randomBytes(16).toString('base64url');
  // An empty sealed_token tells the website that it cannot show the address of this link.
  await client.query(
    `INSERT INTO links (token_hash, sealed_token, bucket, path, etag) VALUES ($1, '', $2, $3, $4)
     ON CONFLICT (bucket, path) DO UPDATE SET token_hash = excluded.token_hash, sealed_token = excluded.sealed_token,
       etag = excluded.etag, width = NULL, height = NULL, poster = NULL`,
    [hashToken(token), bucket, key, file.etag],
  );
  remember(token);
  return { url: `${siteUrl}/s/${token}` };
}

module.exports = { addressOf, find, create };
