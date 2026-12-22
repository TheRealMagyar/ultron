import type { Media } from '@/lib/media';

// Discord needs a still picture for a video. The server has no video tools, so the browser takes it.
export type Preview = { width: number; height: number; poster: Blob };

const WAIT_MS = 15_000;
const LONGEST_SIDE = 1280;
/** Has to fit in a server action, and the server checks it too. */
const MAX_BYTES = 200 * 1024;

function once(target: EventTarget, name: string) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), WAIT_MS);
    target.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
    target.addEventListener('error', () => { clearTimeout(timer); reject(new Error('media')); }, { once: true });
  });
}

async function loadImage(source: string) {
  const image = new Image();
  const loaded = once(image, 'load');
  image.src = source;
  await loaded;
  return { picture: image, width: image.naturalWidth, height: image.naturalHeight, close: () => {} };
}

async function loadFrame(source: string) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const loaded = once(video, 'loadeddata');
  video.src = source;
  await loaded;
  // The first frame is often black.
  const moved = once(video, 'seeked');
  video.currentTime = Math.min(1, (video.duration || 0) / 2);
  await moved;
  const close = () => {
    video.removeAttribute('src');
    video.load();
  };
  return { picture: video, width: video.videoWidth, height: video.videoHeight, close };
}

/** The size and a small picture of an image or video, or null if the browser cannot show it. */
export async function capturePreview(source: string, media: Media | null): Promise<Preview | null> {
  if (media !== 'image' && media !== 'video') return null;
  try {
    const { picture, width, height, close } = await (media === 'image' ? loadImage(source) : loadFrame(source));
    if (!width || !height) return null;
    const canvas = document.createElement('canvas');
    let poster: Blob | null = null;
    for (const [side, quality] of [[LONGEST_SIDE, 0.8], [LONGEST_SIDE, 0.5], [800, 0.5], [480, 0.5]] as const) {
      const scale = Math.min(1, side / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
      poster = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (poster && poster.size <= MAX_BYTES) break;
    }
    close();
    return poster && poster.size <= MAX_BYTES ? { width, height, poster } : null;
  } catch {
    return null;
  }
}
