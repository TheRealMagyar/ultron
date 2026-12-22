// What the changes made on the Emberek page look like in the activity log.
const db = require('./db');
const activity = require('./activity');

const DATABASE = 'home_server_web';

const nameOf = (table, column) => async (client, { id }) => (
  (await client.query(`SELECT ${column} AS name FROM ${table} WHERE id = $1`, [id])).rows[0]?.name
);
const user = nameOf('users', 'username');
const placeOf = ({ kind, bucket, path }) => (kind === 'torrent' ? `torrent ${path}` : `${bucket}/${path}`);
const simple = (action, target) => async (client, argument) => [[action, await target(client, argument)]];

const ENTRIES = {
  saveAddress: simple('settings.changed', (_client, { url }) => String(url).trim()),
  saveUser: async (client, { id, rankId, email }) => {
    const { rows: [old] } = await client.query(
      'SELECT username, email, rank_id AS "rankId", (SELECT name FROM ranks WHERE id = $2) AS rank FROM users WHERE id = $1',
      [id, rankId],
    );
    if (!old) return [];
    return [
      ...(old.rankId !== rankId ? [['user.rank', old.username, old.rank]] : []),
      ...((old.email || '') !== String(email || '').trim() ? [['user.email', old.username]] : []),
    ];
  },
  setUserDisabled: async (client, argument) => (
    [[argument.disabled ? 'user.disabled' : 'user.enabled', await user(client, argument)]]
  ),
  deleteUser: simple('user.deleted', user),
  endTwoFactor: simple('user.two-factor-off', user),
  resetLink: simple('user.password-link', user),
  saveRank: simple('rank.saved', (_client, { name }) => String(name).trim()),
  deleteRank: simple('rank.deleted', nameOf('ranks', 'name')),
  createInvite: simple('invite.created', (_client, { note }) => String(note || '').trim()),
  revokeInvite: simple('invite.revoked', nameOf('invites', 'note')),
  saveShares: async (_client, { target, rows }) => (
    [['share.changed', placeOf(target), String(rows.filter(({ see }) => see).length)]]
  ),
  removeShare: async (client, { id }) => {
    const { rows: [share] } = await client.query(
      `SELECT s.kind, s.bucket, s.path, coalesce(u.username, r.name) AS subject
       FROM shares s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN ranks r ON r.id = s.rank_id WHERE s.id = $1`,
      [id],
    );
    return share ? [['share.removed', placeOf(share), share.subject]] : [];
  },
  createLink: simple('link.created', (_client, { target }) => placeOf(target)),
  changeLink: simple('link.changed', (_client, { target }) => placeOf(target)),
  stopLink: simple('link.removed', (_client, target) => placeOf(target)),
  removeLink: simple('link.removed', nameOf('links', "bucket || '/' || path")),
};

/** Runs the action, and logs it if it succeeded. The names are read first, because a deletion removes them. */
async function logged(name, action, argument) {
  if (!Object.hasOwn(ENTRIES, name)) return action(argument);
  // A failure of the log must not stop the change.
  const entries = await db.withDatabase(DATABASE, (client) => ENTRIES[name](client, argument)).catch(() => []);
  const result = await action(argument);
  for (const entry of entries) await activity.record(...entry);
  return result;
}

module.exports = { logged };
