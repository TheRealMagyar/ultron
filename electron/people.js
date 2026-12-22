// The users, ranks, invites and shares of the website (web/). They are in the same PostgreSQL, in a separate database,
// so the existing connection reaches them. The rules are the same as on the website, see web/lib/admin.ts and
// web/app/(app)/admin/actions.ts: change them in both places.
const { createHash, randomBytes, randomInt } = require('crypto');
const net = require('net');
const { ipcMain } = require('electron');
const connections = require('./connections');
const db = require('./db');
const { logged } = require('./people-log');
const publicLinks = require('./public-links');

const DATABASE = 'home_server_web';
const WEBSITE_PORT = 8088;
const RIGHTS = ['download', 'upload', 'delete'];
const MAX_USES = 100;
const MAX_DAYS = 90;
// Without I, L, O and U, so that letters cannot be mistaken for digits.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const ERRORS = {
  '3D000': 'A weboldal még nincs telepítve a szerverre.',
  '42P01': 'A weboldal még nincs telepítve a szerverre.',
  42703: 'A szerveren a weboldal régebbi változata fut, előbb azt kell frissíteni.',
  23503: 'Közben megváltozott valami. Próbáld újra.',
  23505: 'Közben megváltozott valami. Próbáld újra.',
};
const MISSING = 'Ez már nem létezik.';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const run = (work) => db.withDatabase(DATABASE, work);
const query = (sql, values = []) => run(async (client) => (await client.query(sql, values)).rows);

/** Closing without COMMIT takes everything back, so an error needs no ROLLBACK. */
const transaction = (work) => run(async (client) => {
  await client.query('BEGIN');
  const result = await work(client);
  await client.query('COMMIT');
  return result;
});

/** Runs the work, and gives this message instead of the general one if the database refuses it with this code. */
async function explain(code, message, work) {
  try {
    return await work();
  } catch (error) {
    throw error?.code === code ? new Error(message) : error;
  }
}

function checkId(value) {
  if (!Number.isInteger(value) || value < 1 || value > 2 ** 31 - 1) throw new Error(MISSING);
  return value;
}

function whole(value, max, message) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) throw new Error(message);
  return number;
}

// --- Address of the website ------------------------------------------------------

/** On the home network the website runs on the same machine. Behind a domain its address cannot be guessed. */
function homeAddress() {
  const settings = connections.getSettings();
  const host = settings.mode === 'token' ? settings.host : db.getPool()?.options.host;
  return net.isIPv4(host || '') && host !== '127.0.0.1' ? `http://${host}:${WEBSITE_PORT}` : '';
}

async function siteUrl(client) {
  const { rows: [row] } = await client.query("SELECT value FROM settings WHERE key = 'site-url'");
  return String(row?.value || homeAddress()).replace(/\/+$/, '');
}

async function saveAddress({ url }) {
  const address = URL.canParse(String(url).trim()) ? new URL(String(url).trim()) : null;
  if (!address || !['http:', 'https:'].includes(address.protocol) || address.username || address.password) {
    throw new Error('Teljes cím kell, például https://otthon.pelda.hu');
  }
  await query(
    "INSERT INTO settings VALUES ('site-url', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    [JSON.stringify(address.origin)],
  );
}

// --- Lists -----------------------------------------------------------------------

const RANKS = `
  SELECT r.id, r.name, r.admin, r.download, r.upload, r.delete, r.torrents,
    (SELECT count(*)::int FROM users WHERE rank_id = r.id) AS users,
    (SELECT count(*)::int FROM invites WHERE rank_id = r.id) AS invites
  FROM ranks r ORDER BY admin DESC, name`;

const USERS = `
  SELECT id, username, email, rank_id AS "rankId", disabled, totp_secret IS NOT NULL AS "twoFactor",
    last_login AS "lastLogin"
  FROM users ORDER BY lower(username)`;

const INVITES = `
  SELECT i.id, i.note, r.name AS rank, i.uses, i.max_uses AS "maxUses", i.expires_at AS "expiresAt",
    CASE WHEN i.uses >= i.max_uses THEN 'used' WHEN i.expires_at <= now() THEN 'expired' ELSE 'active' END AS state
  FROM invites i JOIN ranks r ON r.id = i.rank_id ORDER BY i.created_at DESC`;

const SHARES = `
  SELECT s.id, s.kind, s.bucket, s.path, s.download, s.upload, s.delete, s.user_id AS "userId", s.rank_id AS "rankId",
    coalesce(u.username, r.name) AS subject
  FROM shares s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN ranks r ON r.id = s.rank_id
  ORDER BY s.kind, s.bucket, s.path, s.user_id IS NOT NULL, subject`;

function overview() {
  return run(async (client) => {
    const lists = {};
    for (const [name, sql] of Object.entries({ ranks: RANKS, users: USERS, invites: INVITES, shares: SHARES })) {
      lists[name] = (await client.query(sql)).rows;
    }
    const url = await siteUrl(client);
    return { ...lists, links: await publicLinks.list(client, url), siteUrl: url };
  });
}

// --- Users -----------------------------------------------------------------------

/** A change after which at least one active admin has to remain. */
function changeAdmins(work) {
  return transaction(async (client) => {
    // The website locks the same rows, so two changes cannot each count on the other admin.
    await client.query('SELECT id FROM ranks WHERE admin FOR UPDATE');
    const { rowCount: changed } = await work(client);
    if (!changed) throw new Error(MISSING);
    const { rowCount } = await client.query(
      'SELECT FROM users u JOIN ranks r ON r.id = u.rank_id WHERE r.admin AND NOT u.disabled LIMIT 1',
    );
    if (!rowCount) throw new Error('Ő az utolsó működő admin, ezért ez most nem lehet.');
  });
}

const endSessions = async (client, id) => {
  await client.query('DELETE FROM sessions WHERE user_id = $1', [id]);
  await client.query('DELETE FROM resets WHERE user_id = $1', [id]);
};

async function saveUser({ id, rankId, email }) {
  const address = String(email || '').trim() || null;
  if (address && (address.length > 254 || !/^[^\s@<>,;:"()\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(address))) {
    throw new Error('Ez nem érvényes e-mail-cím.');
  }
  await explain('23505', 'Ezt az e-mail-címet már más használja.', () => changeAdmins(async (client) => {
    // Links sent to the old address must stop working.
    await client.query(
      'DELETE FROM resets WHERE user_id = (SELECT id FROM users WHERE id = $1 AND email IS DISTINCT FROM $2)',
      [checkId(id), address],
    );
    return client.query('UPDATE users SET rank_id = $2, email = $3 WHERE id = $1', [id, checkId(rankId), address]);
  }));
}

async function setUserDisabled({ id, disabled }) {
  await changeAdmins(async (client) => {
    if (disabled) await endSessions(client, checkId(id));
    return client.query('UPDATE users SET disabled = $2 WHERE id = $1', [checkId(id), disabled === true]);
  });
}

async function deleteUser({ id }) {
  await changeAdmins((client) => client.query('DELETE FROM users WHERE id = $1', [checkId(id)]));
}

/** For someone who lost their phone and the recovery codes. An admin turns off their own on the website, with a code. */
async function endTwoFactor({ id }) {
  await transaction(async (client) => {
    const { rowCount } = await client.query(
      `UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_last_step = 0
       WHERE id = $1 AND rank_id NOT IN (SELECT id FROM ranks WHERE admin)`,
      [checkId(id)],
    );
    if (!rowCount) throw new Error('Admin kétlépcsős belépése csak a weboldalon kapcsolható ki.');
    await client.query('DELETE FROM recovery_codes WHERE user_id = $1', [id]);
  });
}

/** A single-use link for choosing a new password, valid for one hour. */
function resetLink({ id }) {
  return run(async (client) => {
    const { rows: [user] } = await client.query('SELECT disabled FROM users WHERE id = $1', [checkId(id)]);
    if (!user) throw new Error(MISSING);
    if (user.disabled) throw new Error('Előbb engedélyezd a felhasználót.');
    const url = await siteUrl(client);
    if (!url) throw new Error('Előbb add meg a weboldal címét a Meghívók lapon.');
    const token = randomBytes(32).toString('base64url');
    await client.query('DELETE FROM resets WHERE expires_at < now()');
    await client.query(
      "INSERT INTO resets (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [hashToken(token), id],
    );
    return { link: `${url}/reset?token=${token}` };
  });
}

// --- Ranks -----------------------------------------------------------------------

async function saveRank(rank) {
  const name = String(rank.name || '').trim();
  if (!name || name.length > 40) throw new Error('A rang neve 1–40 karakter lehet.');
  const values = [name, ...[...RIGHTS, 'torrents'].map((right) => rank[right] === true)];
  await explain('23505', 'Már van ilyen nevű rang.', async () => {
    if (!rank.id) {
      await query('INSERT INTO ranks (name, download, upload, delete, torrents) VALUES ($1, $2, $3, $4, $5)', values);
      return;
    }
    const changed = await query(
      `UPDATE ranks SET name = $1, download = $2, upload = $3, delete = $4, torrents = $5
       WHERE id = $6 AND NOT admin RETURNING id`,
      [...values, checkId(rank.id)],
    );
    if (!changed.length) throw new Error(MISSING);
  });
}

async function deleteRank({ id }) {
  await explain(
    '23503',
    'Ez a rang használatban van. Előbb adj más rangot a felhasználóinak, és vond vissza a meghívóit.',
    () => query('DELETE FROM ranks WHERE id = $1 AND NOT admin', [checkId(id)]),
  );
}

// --- Invites ---------------------------------------------------------------------

function newInviteCode() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return [group(), group(), group(), group()].join('-');
}

function createInvite({ rankId, note, uses, days }) {
  const text = String(note || '').trim();
  if (text.length > 100) throw new Error('A megjegyzés legfeljebb 100 karakter lehet.');
  const maxUses = whole(uses, MAX_USES, `Egy kód 1–${MAX_USES} emberhez adható.`);
  const maxDays = whole(days, MAX_DAYS, `Egy kód 1–${MAX_DAYS} napig lehet érvényes.`);
  const code = newInviteCode();
  return run(async (client) => {
    await client.query(
      `INSERT INTO invites (code_hash, note, rank_id, max_uses, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(days => $5))`,
      [hashToken(code), text, checkId(rankId), maxUses, maxDays],
    );
    const url = await siteUrl(client);
    return { code, link: url && `${url}/register?code=${code}` };
  });
}

const revokeInvite = ({ id }) => query('DELETE FROM invites WHERE id = $1', [checkId(id)]);

// --- Shares ----------------------------------------------------------------------

/** For a file, bucket and path give the place. For a torrent, bucket is empty and path is the torrent's id. */
function checkPlace(target) {
  const path = String(target?.path ?? '');
  if (target?.kind === 'torrent' && /^[0-9a-f]{40,64}$/.test(path)) return { kind: 'torrent', bucket: '', path };
  if (target?.kind === 'file' && /^[a-z0-9][a-z0-9.-]{1,62}$/.test(target.bucket) && path.length <= 1024 && !path.includes('\0')) {
    return { kind: 'file', bucket: target.bucket, path };
  }
  throw new Error('Ez nem osztható meg.');
}

/** Everyone it can be shared with. allowed: what the rank permits, inherited: what comes from a parent folder or the rank. */
function sharesOf(target) {
  const place = checkPlace(target);
  return run(async (client) => {
    const { rows: shares } = await client.query(
      `SELECT path, rank_id AS "rankId", user_id AS "userId", download, upload, delete FROM shares
       WHERE kind = $1 AND bucket = $2
         AND (path = $3 OR (kind = 'file' AND (path = '' OR (right(path, 1) = '/' AND starts_with($3, path)))))`,
      [place.kind, place.bucket, place.path],
    );
    const ranks = (await client.query(RANKS)).rows.filter((rank) => !rank.admin);
    const users = (await client.query(USERS)).rows;

    const describe = (kind, id, name, rank) => {
      const own = (share) => (kind === 'rank' ? share.rankId : share.userId) === id;
      const direct = shares.find((share) => own(share) && share.path === place.path);
      const others = shares.filter((share) => (own(share) && share !== direct)
        || (kind === 'user' && share.rankId === rank.id));
      const visible = place.kind === 'file' || rank.torrents;
      const subject = {
        kind,
        id,
        name,
        see: Boolean(direct),
        allowed: { see: visible },
        inherited: { see: visible && others.length > 0 },
      };
      for (const right of RIGHTS) {
        subject[right] = direct?.[right] ?? false;
        subject.allowed[right] = visible && rank[right];
        subject.inherited[right] = visible && rank[right] && others.some((share) => share[right]);
      }
      return subject;
    };

    return {
      subjects: [
        ...ranks.map((rank) => describe('rank', rank.id, rank.name, rank)),
        ...users.flatMap((user) => {
          const rank = ranks.find((item) => item.id === user.rankId);
          return rank ? [describe('user', user.id, user.username, rank)] : [];
        }),
      ],
    };
  });
}

/** Replaces all shares of the place with the given ones. */
async function saveShares({ target, rows }) {
  const place = checkPlace(target);
  const isFile = place.kind === 'file';
  const isFolder = isFile && (place.path === '' || place.path.endsWith('/'));
  await transaction(async (client) => {
    await client.query('DELETE FROM shares WHERE kind = $1 AND bucket = $2 AND path = $3', [
      place.kind, place.bucket, place.path,
    ]);
    for (const row of rows.filter(({ see }) => see)) {
      await client.query(
        `INSERT INTO shares (kind, bucket, path, rank_id, user_id, download, upload, delete)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          place.kind, place.bucket, place.path,
          row.kind === 'rank' ? checkId(row.id) : null,
          row.kind === 'user' ? checkId(row.id) : null,
          row.download === true, isFolder && row.upload === true, isFile && row.delete === true,
        ],
      );
    }
  });
}

const removeShare = ({ id }) => query('DELETE FROM shares WHERE id = $1', [checkId(id)]);
function checkFile(target) {
  const place = checkPlace(target);
  if (place.kind !== 'file' || !place.path || place.path.endsWith('/')) throw new Error('Ez nem osztható meg.');
  return place;
}

const findLink = (target) => run(async (client) => (
  { link: await publicLinks.find(client, await siteUrl(client), checkFile(target)) }
));
const createLink = ({ target, lifetime }) => run(async (client) => (
  { link: await publicLinks.create(client, await siteUrl(client), checkFile(target), lifetime) }
));
const changeLink = ({ target, lifetime }) => run(async (client) => (
  { link: await publicLinks.setLifetime(client, await siteUrl(client), checkFile(target), lifetime) }
));
async function stopLink(target) {
  const { bucket, path } = checkFile(target);
  await query('DELETE FROM links WHERE bucket = $1 AND path = $2', [bucket, path]);
}
const removeLink = ({ id }) => query('DELETE FROM links WHERE id = $1', [checkId(id)]);

const ACTIONS = {
  overview, saveAddress, saveUser, setUserDisabled, deleteUser, endTwoFactor, resetLink, saveRank, deleteRank,
  createInvite, revokeInvite, sharesOf, saveShares, removeShare, findLink, createLink, changeLink, stopLink,
  removeLink,
};

function register() {
  for (const [name, action] of Object.entries(ACTIONS)) {
    ipcMain.handle(`people:${name}`, async (_event, argument) => {
      try {
        return { ok: true, ...await logged(name, action, argument) };
      } catch (error) {
        return { ok: false, message: ERRORS[error?.code] || error?.message || String(error) };
      }
    });
  }
}

module.exports = { register };
