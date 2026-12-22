const withQuery = (path: string, values: Record<string, string>) => `${path}?${new URLSearchParams(values)}`;

export const folderLink = (bucket: string, folder = '') => withQuery('/fajlok', { tarolo: bucket, ...(folder && { mappa: folder }) });
export const fileLink = (bucket: string, path: string) => withQuery('/api/fajl', { tarolo: bucket, ut: path });
export const torrentLink = (hash: string) => `/torrentek/${encodeURIComponent(hash)}`;
export const torrentFileLink = (hash: string, index: number) => withQuery('/api/torrent', { hash, fajl: String(index) });
/** Ugyanaz a fájl, de letöltés helyett a böngészőben jelenik meg. */
export const viewLink = (link: string) => `${link}&nezet=1`;
