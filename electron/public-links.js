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
// An expired link counts as missing at once, even before the website deletes it.
const VALID = '(expires_at IS NULL OR expires_at > now())';
const MAX_LIFETIME = 365 * 24 * 60;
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

/** Whether the website on the server is new enough to know about expiry. It adds the column when it starts. */
async function canExpire(client) {
  const { rowCount } = await client.query(
    `SELECT FROM pg_attribute WHERE attrelid = 'links'::regclass AND attname = 'expires_at' AND NOT attisdropped`,
  );
  return rowCount > 0;
}

/** How long a link works, in minutes. null means until it is turned off. */
async function checkLifetime(client, lifetime) {
  if (lifetime === null) return null;
  if (!Number.isInteger(lifetime) || lifetime < 1 || lifetime > MAX_LIFETIME) {
    throw new Error('Egy link legfeljebb 365 napig élhet, vagy lejárat nélkül.');
  }
  // An older website would keep serving the file after that time.
  if (!await canExpire(client)) {
    throw new Error('A lejárathoz előbb frissíteni kell a weboldalt a szerveren. Addig csak lejárat nélküli link készíthető.');
  }
  return lifetime;
}

/** Every link that still works. */
async function list(client, siteUrl) {
  const { rows } = await client.query(await canExpire(client)
    ? `SELECT id, bucket, path, token_hash AS hash, expires_at AS "expiresAt" FROM links WHERE ${VALID} ORDER BY bucket, path`
    : 'SELECT id, bucket, path, token_hash AS hash, NULL AS "expiresAt" FROM links ORDER BY bucket, path');
  return rows.map(({ hash, ...link }) => ({ ...link, url: addressOf(hash, siteUrl) }));
}

/** The link of the file, or null. The link of an earlier file with the same name does not count. */
async function find(client, siteUrl, { bucket, path: key }) {
  const { rows: [link] } = await client.query(
    await canExpire(client)
      ? `SELECT token_hash AS hash, etag, expires_at AS "expiresAt" FROM links WHERE bucket = $1 AND path = $2 AND ${VALID}`
      : 'SELECT token_hash AS hash, etag, NULL AS "expiresAt" FROM links WHERE bucket = $1 AND path = $2',
    [bucket, key],
  );
  if (!link || (await minio.statObject(bucket, key))?.etag !== link.etag) return null;
  return { url: addressOf(link.hash, siteUrl), expiresAt: link.expiresAt };
}

/** Creates the link. A previous link of the file stops working. */
async function create(client, siteUrl, { bucket, path: key }, lifetime) {
  if (!siteUrl) throw new Error('Előbb add meg a weboldal címét az Emberek oldalon, a Meghívók lapon.');
  const minutes = await checkLifetime(client, lifetime);
  const file = await minio.statObject(bucket, key);
  if (!file) throw new Error('Ez a fájl már nem létezik.');
  const token = randomBytes(16).toString('base64url');
  // An empty sealed_token tells the website that it cannot show the address of this link.
  await client.query('BEGIN');
  await client.query(
    `INSERT INTO links (token_hash, sealed_token, bucket, path, etag) VALUES ($1, '', $2, $3, $4)
     ON CONFLICT (bucket, path) DO UPDATE SET token_hash = excluded.token_hash, sealed_token = excluded.sealed_token,
       etag = excluded.etag, width = NULL, height = NULL, poster = NULL`,
    [hashToken(token), bucket, key, file.etag],
  );
  // The previous link of the file may have left its own time there.
  if (await canExpire(client)) await writeLifetime(client, { bucket, path: key }, minutes);
  await client.query('COMMIT');
  remember(token);
  return find(client, siteUrl, { bucket, path: key });
}

const writeLifetime = (client, { bucket, path: key }, minutes) => client.query(
  'UPDATE links SET expires_at = now() + make_interval(mins => $3::integer) WHERE bucket = $1 AND path = $2',
  [bucket, key, minutes],
);

/** Gives the link a new time, counted from now. The address stays the same. */
async function setLifetime(client, siteUrl, target, lifetime) {
  const minutes = await checkLifetime(client, lifetime);
  if (!await find(client, siteUrl, target)) throw new Error('Ez a link már lejárt. Készíts újat.');
  if (await canExpire(client)) await writeLifetime(client, target, minutes);
  return find(client, siteUrl, target);
}

module.exports = { create, find, list, setLifetime };
