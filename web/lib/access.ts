// A jogok számítása. Egy művelethez két dolog kell: a rang engedje, és legyen
// olyan megosztás (a felhasználónak vagy a rangjának), amelyik az adott helyre szól.

export type Right = 'download' | 'upload' | 'delete';
export type Rights = Record<Right, boolean>;

export type Rank = Rights & { id: number; name: string; admin: boolean; torrents: boolean };

// path: '' a teljes tároló, 'mappa/' egy mappa minden tartalmával, 'mappa/kep.jpg' egyetlen fájl.
export type FileShare = Rights & { bucket: string; path: string };
export type TorrentShare = { hash: string; download: boolean };

export type Access = { rank: Rank; files: FileShare[]; torrents: TorrentShare[] };

const NO_RIGHTS: Rights = { download: false, upload: false, delete: false };
const ALL_RIGHTS: Rights = { download: true, upload: true, delete: true };

function covers(share: FileShare, bucket: string, path: string) {
  if (share.bucket !== bucket) return false;
  if (share.path === '' || share.path === path) return true;
  return share.path.endsWith('/') && path.startsWith(share.path);
}

/** Mit tehet ezzel a fájllal vagy mappával. */
export function rightsFor(access: Access, bucket: string, path: string): Rights {
  if (access.rank.admin) return ALL_RIGHTS;
  const rights = { ...NO_RIGHTS };
  for (const share of access.files) {
    if (!covers(share, bucket, path)) continue;
    for (const right of ['download', 'upload', 'delete'] as const) {
      rights[right] ||= share[right] && access.rank[right];
    }
  }
  return rights;
}

/** Látja-e: vagy rá szól egy megosztás, vagy egy megosztott dologhoz vezet rajta át az út. */
export function canSee(access: Access, bucket: string, path: string): boolean {
  if (access.rank.admin) return true;
  return access.files.some((share) => covers(share, bucket, path) || leadsTo(share, bucket, path));
}

function leadsTo(share: FileShare, bucket: string, path: string) {
  return share.bucket === bucket && (path === '' || path.endsWith('/')) && share.path.startsWith(path);
}

export function canSeeTorrents(access: Access): boolean {
  return access.rank.admin || access.rank.torrents;
}

export function torrentRights(access: Access, hash: string): { see: boolean; download: boolean } {
  if (access.rank.admin) return { see: true, download: true };
  const shares = access.rank.torrents ? access.torrents.filter((share) => share.hash === hash) : [];
  return { see: shares.length > 0, download: access.rank.download && shares.some((share) => share.download) };
}

/** A MinIO is elutasítaná, de mi ugyanúgy válaszolunk, mint a nem létező fájlra. */
export const hasDots = (path: string) => path.split('/').some((part) => part === '.' || part === '..');

/** Feltöltéskor a böngésző adja a nevet, ezért csak hétköznapi útvonalat fogadunk el. */
export function isSafePath(path: string): boolean {
  return path.length > 0
    && Buffer.byteLength(path) <= 900
    && !/[\\\u0000-\u001f\u007f]/.test(path)
    && path.split('/').every((part) => part !== '' && part !== '.' && part !== '..' && part.trim() === part);
}

/** „kép.jpg” → „kép (2).jpg” */
export function numberedPath(path: string, count: number): string {
  if (count < 2) return path;
  const slash = path.lastIndexOf('/') + 1;
  const name = path.slice(slash);
  const dot = name.lastIndexOf('.');
  const end = dot > 0 ? dot : name.length;
  return `${path.slice(0, slash)}${name.slice(0, end)} (${count})${name.slice(end)}`;
}

/** Az első bájttartomány, null, ha a teljes fájl kell, 'invalid', ha nem teljesíthető. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | 'invalid' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const length = Math.min(Number(match[2]), size);
    return length > 0 ? { start: size - length, end: size - 1 } : 'invalid';
  }
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start < size && start <= end ? { start, end } : 'invalid';
}
