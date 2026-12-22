// Ekkora darabokban megy fel egy fájl.
export const PART_SIZE = 16 * 1024 ** 2;

const withQuery = (path: string, values: Record<string, string>) => `${path}?${new URLSearchParams(values)}`;

export const folderLink = (bucket: string, folder = '') => withQuery('/files', { bucket, ...(folder && { folder }) });
export const fileLink = (bucket: string, path: string) => withQuery('/api/file', { bucket, path });
export const uploadLink = (values: Record<string, string>) => withQuery('/api/upload', values);
export const torrentLink = (hash: string) => `/torrents/${encodeURIComponent(hash)}`;
export const torrentFileLink = (hash: string, index: number) => withQuery('/api/torrent', { hash, file: String(index) });
/** Ugyanaz a fájl, de letöltés helyett a böngészőben jelenik meg. */
export const viewLink = (link: string) => `${link}&view=1`;
