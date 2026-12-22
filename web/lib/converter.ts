// What the Converter page can do. The work itself is in converter-worker.js, in the visitor's browser.
export type Kind = 'video' | 'image';
export type Format = 'gif' | 'mp4' | 'webp' | 'jpg' | 'png' | 'bmp' | 'tiff' | 'ico';
export type Dither = 'none' | 'pattern' | 'fine';
export type Options = { size: number; fps?: number; colors?: number; dither?: Dither; quality?: number; sound?: boolean };
export type Range = { start: number; end: number };
export type VideoInfo = { duration: number; hasVideo: boolean; hasAudio: boolean; hdr: boolean };

export const FORMATS: Record<Kind, { value: Format; label: string }[]> = {
  video: [{ value: 'gif', label: 'GIF' }, { value: 'mp4', label: 'MP4' }, { value: 'webp', label: 'WebP' }],
  image: [
    { value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' },
    { value: 'bmp', label: 'BMP' }, { value: 'tiff', label: 'TIFF' }, { value: 'ico', label: 'ICO' },
  ],
};

export const PRESETS = {
  Small: { size: 320, fps: 10, colors: 64, dither: 'pattern' },
  Medium: { size: 480, fps: 15, colors: 128, dither: 'pattern' },
  Best: { size: 720, fps: 20, colors: 256, dither: 'fine' },
} satisfies Record<string, Options>;

export const DEFAULTS: Record<Kind, Partial<Record<Format, Options>>> = {
  video: {
    gif: PRESETS.Medium,
    mp4: { size: 0, fps: 0, quality: 70, sound: true },
    webp: { size: 480, fps: 15, quality: 70 },
  },
  image: {
    jpg: { size: 0, quality: 85 }, png: { size: 0 }, webp: { size: 0, quality: 85 },
    bmp: { size: 0 }, tiff: { size: 0 }, ico: { size: 256 },
  },
};

const TYPES: Record<string, string> = { mp4: 'video/mp4', jpg: 'image/jpeg', ico: 'image/x-icon' };
const VIDEO = /\.(mp4|m4v|mov|mkv|webm|avi|wmv|asf|mpe?g|ts|m2ts|mts|flv|ogv|3gp|3g2|gif)$/i;
const IMAGE = /\.(jpe?g|jfif|png|apng|webp|avif|bmp|tiff?|ico|heic|heif)$/i;
export const ACCEPT = 'video/*,image/*,.mkv,.avi,.wmv,.flv,.ts,.m2ts,.mts,.heic,.heif,.avif,.ico,.tif,.tiff';

export function kindOf(name: string): Kind | null {
  if (VIDEO.test(name)) return 'video';
  return IMAGE.test(name) ? 'image' : null;
}

export const outputName = (name: string, format: Format) => `${name.replace(/\.[^.]+$/, '')}.${format}`;

/** 62.5 → "1:02.5" */
export function formatTime(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const hours = Math.floor(minutes / 60);
  const rest = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return hours ? `${hours}:${String(minutes % 60).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** Reads "1:02.5", "62,5" and "1:02:03", null for anything else. */
export function parseTime(text: string): number | null {
  const parts = text.trim().replace(',', '.').split(':');
  if (parts.length > 3 || parts.some((part) => !/^\d+(\.\d*)?$/.test(part))) return null;
  return parts.reduce((sum, part) => sum * 60 + Number(part), 0);
}

type Reply = { id: number; part?: number; result?: unknown; error?: string };
type Waiting = { resolve: (value: never) => void; reject: (error: Error) => void; onPart?: (part: number) => void };

export class Stopped extends Error {}

/** The background thread that runs ffmpeg. It is started for the first job, because it is a 10 MB download. */
export class ConverterThread {
  #worker: Worker | null = null;
  #waiting = new Map<number, Waiting>();
  #nextId = 1;

  #call<Result>(message: Record<string, unknown>, onPart?: (part: number) => void): Promise<Result> {
    this.#worker ??= this.#start();
    const id = this.#nextId;
    this.#nextId += 1;
    return new Promise<Result>((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject, onPart });
      this.#worker!.postMessage({ id, ...message });
    });
  }

  #start() {
    const worker = new Worker('/converter/converter-worker.js');
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const waiting = this.#waiting.get(data.id);
      if (data.part !== undefined) {
        waiting?.onPart?.(data.part);
        return;
      }
      this.#waiting.delete(data.id);
      if (!data.error) {
        waiting?.resolve(data.result as never);
        return;
      }
      waiting?.reject(new Error(data.error));
      // After running out of memory ffmpeg does not work any more, so the next job gets a new one.
      if (data.error === 'failed') this.stop();
    };
    worker.onerror = () => this.#end(new Error('failed'));
    return worker;
  }

  #end(error: Error) {
    this.#worker?.terminate();
    this.#worker = null;
    for (const { reject } of this.#waiting.values()) reject(error);
    this.#waiting.clear();
  }

  stop() {
    this.#end(new Stopped());
  }

  probe(file: File) {
    return this.#call<VideoInfo>({ action: 'probe', file });
  }

  frame(file: File, time: number, info: VideoInfo) {
    return this.#call<Uint8Array<ArrayBuffer> | null>({ action: 'frame', file, time, info });
  }

  async convert(job: { file: File; kind: Kind; format: Format; options: Options & Partial<Range> }, onPart: (part: number) => void) {
    const data = await this.#call<Uint8Array<ArrayBuffer>>({ action: 'convert', ...job }, onPart);
    return new Blob([data], { type: TYPES[job.format] ?? `image/${job.format}` });
  }
}
