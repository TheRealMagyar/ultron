// The size of the parts a file is uploaded in.
export const PART_SIZE = 16 * 1024 ** 2;

const withQuery = (path: string, values: Record<string, string>) => `${path}?${new URLSearchParams(values)}`;

export const folderLink = (bucket: string, folder = '') => withQuery('/files', { bucket, ...(folder && { folder }) });
export const fileLink = (bucket: string, path: string) => withQuery('/api/file', { bucket, path });
export const uploadLink = (values: Record<string, string>) => withQuery('/api/upload', values);
export const publicPage = (token: string) => `/s/${token}`;
export const publicFile = (token: string, name: string) => `${publicPage(token)}/file/${encodeURIComponent(name.toWellFormed())}`;
export const publicPoster = (token: string) => `${publicPage(token)}/poster`;
export const torrentLink = (hash: string) => `/torrents/${encodeURIComponent(hash)}`;
export const torrentFileLink = (hash: string, index: number) => withQuery('/api/torrent', { hash, file: String(index) });
/** The same file, shown in the browser instead of downloaded. */
export const viewLink = (link: string) => `${link}${link.includes('?') ? '&' : '?'}view=1`;
