import mime from 'mime-types';

export type Media = 'image' | 'video' | 'audio';

// Only types that cannot run code may open in the browser. That is why SVG and HTML are left out.
const VIEWABLE = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/bmp',
  'video/mp4', 'video/webm', 'video/ogg',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/flac', 'audio/x-flac',
]);

export function viewableType(name: string): string | null {
  const type = mime.lookup(name);
  return type && VIEWABLE.has(type) ? type : null;
}

export function mediaOf(name: string): Media | null {
  return (viewableType(name)?.split('/')[0] as Media | undefined) ?? null;
}
