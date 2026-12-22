import 'server-only';
import { headers } from 'next/headers';
import type { Action, Group } from './activity-names';
import { actionsOf } from './activity-names';
import { fullAddress } from './address';
import { query } from './db';
import { deviceOf, isOpening } from './device';
import { Limiter } from './limit';

export type { Action } from './activity-names';

type Entry = { user?: { id: number; username: string } | null; target?: string; detail?: string };

const PAGE = 100;
const MAX_TEXT = 1000;
// Opening the same thing again within this time is not a new entry.
const REPEAT = '10 minutes';
const ONCE: readonly Action[] = [
  'login.blocked', 'file.viewed', 'file.downloaded', 'torrent.viewed', 'torrent.downloaded', 'link.viewed', 'link.downloaded',
];
// Strangers can cause these without an account, so they must not be able to fill the disk.
const strangers = new Limiter(1000, 3_600_000);
const BY_STRANGERS: readonly Action[] = ['login.failed', 'login.blocked', 'link.viewed', 'link.downloaded'];

const clean = (text?: string | null) => text?.replaceAll('\0', '').toWellFormed().slice(0, MAX_TEXT) || null;

/** Writes what happened into the log. A failure here must not stop what the visitor is doing. */
export async function record(action: Action, { user, target, detail }: Entry = {}) {
  if (BY_STRANGERS.includes(action) && !strangers.allow(action)) return;
  try {
    const device = deviceOf((await headers()).get('user-agent') ?? '');
    await query(
      `INSERT INTO activity (action, user_id, username, address, device, target, detail)
       SELECT $1::text, (SELECT id FROM users WHERE id = $2), $3::text, $4::text, $5, $6::text, $7
       WHERE NOT $8 OR NOT EXISTS (
         SELECT FROM activity WHERE at > now() - interval '${REPEAT}' AND action = $1
           AND username IS NOT DISTINCT FROM $3 AND address IS NOT DISTINCT FROM $4 AND target IS NOT DISTINCT FROM $6)`,
      [
        action, user?.id ?? null, user?.username ?? null, await fullAddress() || null, device || null,
        clean(target), clean(detail), ONCE.includes(action),
      ],
    );
  } catch (error) {
    console.error('Activity log:', (error as Error).message);
  }
}

/** For the routes that send a file. */
export async function recordOpening(request: Request, kind: 'file' | 'torrent' | 'link', entry: Entry) {
  if (!isOpening(request.method, request.headers.get('range'))) return;
  const viewed = new URL(request.url).searchParams.has('view');
  await record(viewed ? `${kind}.viewed` : `${kind}.downloaded`, entry);
}

export type ActivityRow = {
  id: string; at: Date; action: string; username: string | null; address: string | null;
  device: string | null; target: string | null; detail: string | null;
};

/** The newest entries first. "older" is the id to continue from, or null at the end. */
export async function listActivity(filter: { group: Group | null; search: string; before: string | null }) {
  const pattern = filter.search ? `%${filter.search.replace(/[\\%_]/g, '\\$&')}%` : null;
  const rows = await query<ActivityRow>(
    `SELECT id, at, action, username, address, device, target, detail FROM activity
     WHERE ($1::bigint IS NULL OR id < $1) AND ($2::text[] IS NULL OR action = ANY($2))
       AND ($3::text IS NULL OR username ILIKE $3 OR address ILIKE $3 OR target ILIKE $3)
     ORDER BY id DESC LIMIT ${PAGE + 1}`,
    [filter.before, filter.group && actionsOf(filter.group), pattern],
  );
  const page = rows.slice(0, PAGE);
  return { rows: page, older: rows.length > PAGE ? page.at(-1)!.id : null };
}
