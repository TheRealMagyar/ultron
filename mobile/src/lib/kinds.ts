export type Kind = 'image' | 'video' | 'audio' | 'other';

const IMAGES = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp', 'heic', 'heif'];
const VIDEOS = ['mp4', 'm4v', 'mov'];
const AUDIO = ['mp3', 'm4a', 'aac', 'wav', 'flac'];
// iOS has no player for these, Android does.
const ANDROID_VIDEOS = ['mkv', 'webm'];
const ANDROID_AUDIO = ['ogg', 'opus'];

export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** What the phone itself can show. Everything else is downloaded and handed to the system. */
export function kindOf(name: string, system: string): Kind {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  const android = system === 'android';
  if (IMAGES.includes(extension)) return 'image';
  if (VIDEOS.includes(extension) || (android && ANDROID_VIDEOS.includes(extension))) return 'video';
  if (AUDIO.includes(extension) || (android && ANDROID_AUDIO.includes(extension))) return 'audio';
  return 'other';
}

/** The pictures the website can make a small version of. */
export const hasThumbnail = (name: string) => /\.(jpe?g|png|webp|gif|avif)$/i.test(name);

/** A name that any file system accepts. */
export const safeName = (name: string) => baseName(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-120) || 'file';
