// Works out the rights. An action needs two things: the rank allows it, and there is
// a share (for the user or their rank) that covers the place.

export type Right = 'download' | 'upload' | 'delete';
export type Rights = Record<Right, boolean>;

export type Rank = Rights & { id: number; name: string; admin: boolean; torrents: boolean };

// path: '' is the whole bucket, 'folder/' a folder with everything in it, 'folder/photo.jpg' a single file.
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

/** What they may do with this file or folder. */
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

/** Whether they see it: either a share covers it, or it is on the way to something shared. */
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

export const isBucketName = (value: unknown): value is string => (
  typeof value === 'string' && /^[a-z0-9][a-z0-9.-]{1,62}$/.test(value)
);
export const isObjectPath = (value: unknown): value is string => (
  typeof value === 'string' && value.length <= 1024 && !value.includes('\0')
);

/** MinIO would refuse it too, but the reply here is the same as for a missing file. */
export const hasDots = (path: string) => path.split('/').some((part) => part === '.' || part === '..');

/** The browser gives the name of an upload, so only ordinary paths are accepted. */
export function isSafePath(path: string): boolean {
  return path.length > 0
    && Buffer.byteLength(path) <= 900
    && !/[\\\u0000-\u001f\u007f]/.test(path)
    && path.split('/').every((part) => part !== '' && part !== '.' && part !== '..' && part.trim() === part);
}

/** "photo.jpg" → "photo (2).jpg" */
export function numberedPath(path: string, count: number): string {
  if (count < 2) return path;
  const slash = path.lastIndexOf('/') + 1;
  const name = path.slice(slash);
  const dot = name.lastIndexOf('.');
  const end = dot > 0 ? dot : name.length;
  return `${path.slice(0, slash)}${name.slice(0, end)} (${count})${name.slice(end)}`;
}

/** The first byte range, null if the whole file is needed, 'invalid' if it cannot be satisfied. */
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
