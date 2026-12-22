import 'server-only';
import type { PoolClient } from 'pg';
import type { Rank, Right, Rights } from './access';
import { query, transaction } from './db';

export type ShareTarget =
  | { kind: 'file'; bucket: string; path: string }
  | { kind: 'torrent'; hash: string };

export type SubjectKind = 'rank' | 'user';
export type ShareRow = Rights & { kind: SubjectKind; id: number; see: boolean };
/** allowed: what the rank permits, inherited: what already comes from elsewhere (a parent folder or the rank). */
export type ShareSubject = ShareRow & { name: string; allowed: Rights & { see: boolean }; inherited: Rights & { see: boolean } };

export type RankRow = Rank & { users: number; invites: number };
export type UserRow = {
  id: number; username: string; email: string | null; rankId: number; disabled: boolean; twoFactor: boolean; lastLogin: Date | null;
};
export type InviteRow = {
  id: number; note: string; rank: string; uses: number; maxUses: number; expiresAt: Date; expired: boolean;
};
export type SharedItem = Rights & {
  id: number; kind: 'file' | 'torrent'; bucket: string; path: string; subject: string; subjectKind: SubjectKind;
};

export const RIGHTS: readonly Right[] = ['download', 'upload', 'delete'];

export class LastAdmin extends Error {}

export const listRanks = () => query<RankRow>(
  `SELECT r.*, (SELECT count(*)::int FROM users WHERE rank_id = r.id) AS users,
     (SELECT count(*)::int FROM invites WHERE rank_id = r.id) AS invites
   FROM ranks r ORDER BY admin DESC, name`,
);

export const listUsers = () => query<UserRow>(
  `SELECT id, username, email, rank_id AS "rankId", disabled, totp_secret IS NOT NULL AS "twoFactor", last_login AS "lastLogin"
   FROM users ORDER BY lower(username)`,
);

export const listInvites = () => query<InviteRow>(
  `SELECT i.id, i.note, r.name AS rank, i.uses, i.max_uses AS "maxUses", i.expires_at AS "expiresAt",
     i.expires_at <= now() AS expired
   FROM invites i JOIN ranks r ON r.id = i.rank_id ORDER BY i.created_at DESC`,
);

export const listShares = () => query<SharedItem>(
  `SELECT s.id, s.kind, s.bucket, s.path, s.download, s.upload, s.delete,
     coalesce(u.username, r.name) AS subject, CASE WHEN s.user_id IS NULL THEN 'rank' ELSE 'user' END AS "subjectKind"
   FROM shares s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN ranks r ON r.id = s.rank_id
   ORDER BY s.kind, s.bucket, s.path, "subjectKind", subject`,
);

/** A change after which at least one active admin has to remain. */
export function changeAdmins(work: (client: PoolClient) => Promise<unknown>): Promise<void> {
  return transaction(async (client) => {
    // Two simultaneous changes must run one after the other, or each would count on the other admin.
    await client.query('SELECT id FROM ranks WHERE admin FOR UPDATE');
    await work(client);
    const { rowCount } = await client.query(
      'SELECT FROM users u JOIN ranks r ON r.id = u.rank_id WHERE r.admin AND NOT u.disabled LIMIT 1',
    );
    if (!rowCount) throw new LastAdmin();
  });
}

const placeOf = (target: ShareTarget) => (target.kind === 'file'
  ? { kind: 'file', bucket: target.bucket, path: target.path }
  : { kind: 'torrent', bucket: '', path: target.hash });

type StoredShare = Rights & { path: string; rankId: number | null; userId: number | null };

export async function sharesOf(target: ShareTarget): Promise<ShareSubject[]> {
  const place = placeOf(target);
  // The share for this place, and for every folder that contains it.
  const shares = await query<StoredShare>(
    `SELECT path, rank_id AS "rankId", user_id AS "userId", download, upload, delete FROM shares
     WHERE kind = $1 AND bucket = $2
       AND (path = $3 OR (kind = 'file' AND (path = '' OR (right(path, 1) = '/' AND starts_with($3, path)))))`,
    [place.kind, place.bucket, place.path],
  );
  const ranks = (await listRanks()).filter((rank) => !rank.admin);
  const users = (await listUsers()).filter((user) => ranks.some((rank) => rank.id === user.rankId));

  const describe = (kind: SubjectKind, id: number, name: string, rank: Rank): ShareSubject => {
    const own = (share: StoredShare) => (kind === 'rank' ? share.rankId : share.userId) === id;
    const direct = shares.find((share) => own(share) && share.path === place.path);
    const others = shares.filter((share) => (own(share) && share !== direct)
      || (kind === 'user' && share.rankId === rank.id));
    const has = (right: Right) => rank[right] && others.some((share) => share[right]);
    const visible = target.kind === 'file' || rank.torrents;
    return {
      kind,
      id,
      name,
      see: Boolean(direct),
      download: direct?.download ?? false,
      upload: direct?.upload ?? false,
      delete: direct?.delete ?? false,
      allowed: { see: visible, download: visible && rank.download, upload: rank.upload, delete: rank.delete },
      inherited: { see: visible && others.length > 0, download: has('download'), upload: has('upload'), delete: has('delete') },
    };
  };

  return [
    ...ranks.map((rank) => describe('rank', rank.id, rank.name, rank)),
    ...users.map((user) => describe('user', user.id, user.username, ranks.find((rank) => rank.id === user.rankId)!)),
  ];
}

/** Replaces all shares of the place with the given ones. */
export async function replaceShares(target: ShareTarget, rows: ShareRow[]) {
  const place = placeOf(target);
  const isFolder = target.kind === 'file' && (target.path === '' || target.path.endsWith('/'));
  await transaction(async (client) => {
    await client.query('DELETE FROM shares WHERE kind = $1 AND bucket = $2 AND path = $3', [
      place.kind, place.bucket, place.path,
    ]);
    for (const row of rows) {
      if (!row.see) continue;
      await client.query(
        `INSERT INTO shares (kind, bucket, path, rank_id, user_id, download, upload, delete)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          place.kind, place.bucket, place.path,
          row.kind === 'rank' ? row.id : null,
          row.kind === 'user' ? row.id : null,
          row.download, isFolder && row.upload, target.kind === 'file' && row.delete,
        ],
      );
    }
  });
}
