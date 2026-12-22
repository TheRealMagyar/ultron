import mime from 'mime-types';

export type Media = 'image' | 'video' | 'audio';

// Only types that cannot run code may open in the browser. That is why SVG and HTML are left out.
const VIEWABLE = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/bmp',
  'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/flac', 'audio/x-flac',
]);

export function viewableType(name: string): string | null {
  const type = mime.lookup(name);
  return type && VIEWABLE.has(type) ? type : null;
}

export const isPdf = (name: string) => mime.lookup(name) === 'application/pdf';

const TEXT_TYPES = new Set(['application/json', 'application/xml', 'application/javascript', 'application/x-sh', 'application/sql']);

export function isText(name: string): boolean {
  const type = mime.lookup(name) || '';
  return type.startsWith('text/') || TEXT_TYPES.has(type);
}

export function mediaOf(name: string): Media | null {
  return (viewableType(name)?.split('/')[0] as Media | undefined) ?? null;
}
