import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { shareAsync } from 'expo-sharing';
import { ApiError, cancelUpload, finishUpload, messageOf, sourceOf, startUpload, uploadPart } from './api';
import { t } from './i18n';
import { baseName, safeName } from './kinds';
import { partsOf, type Part } from './parts';
import { createStore } from './store';

// Uploads and downloads, one at a time. The files go between the disk and the network in native code:
// a file is never held in memory as a whole, however big it is.

export type Transfer = {
  id: number;
  kind: 'upload' | 'download';
  name: string;
  size: number;
  done: number;
  state: 'waiting' | 'running' | 'done' | 'failed';
  note: string;
};
export type Picked = { uri: string; name: string };

type Job = { id: number; run: (signal: AbortSignal) => Promise<string> };

const ATTEMPTS = 4;
const COPY_SIZE = 2 * 1024 ** 2;
const KEEP_FREE = 200 * 1024 ** 2;
// The bar on the screen does not need to move more often than this.
const PROGRESS_MS = 250;

const transfers = createStore<Transfer[]>([]);
/** Goes up when a file has arrived on the server, so that an open folder can load itself again. */
const uploaded = createStore<{ bucket: string; folder: string; count: number }>({ bucket: '', folder: '', count: 0 });

export const useTransfers = transfers.use;
export const useUploaded = uploaded.use;

const queue: Job[] = [];
let running: { id: number; stop: AbortController } | null = null;
let nextId = 1;

const change = (id: number, values: Partial<Transfer>) => transfers.set(
  transfers.get().map((item) => (item.id === id ? { ...item, ...values } : item)),
);

class Stopped extends Error {}
class Problem extends Error {}

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => {
    clearTimeout(timer);
    reject(new Stopped());
  };
  const timer = setTimeout(() => {
    signal.removeEventListener('abort', stop);
    resolve();
  }, ms);
  signal.addEventListener('abort', stop);
});

async function work() {
  if (running) return;
  for (let job = queue.shift(); job; job = queue.shift()) {
    const stop = new AbortController();
    running = { id: job.id, stop };
    change(job.id, { state: 'running' });
    try {
      const note = await job.run(stop.signal);
      change(job.id, { state: 'done', note });
    } catch (error) {
      if (stop.signal.aborted) transfers.set(transfers.get().filter((item) => item.id !== job.id));
      else change(job.id, { state: 'failed', note: error instanceof Problem ? error.message : t(messageOf(error)) });
    }
    running = null;
  }
}

function add(values: Pick<Transfer, 'kind' | 'name' | 'size'>, run: (id: number, signal: AbortSignal) => Promise<string>) {
  const id = nextId;
  nextId += 1;
  transfers.set([
    // The finished ones have been seen by the time something new starts.
    ...transfers.get().filter((item) => item.state !== 'done'),
    { ...values, id, done: 0, state: 'waiting', note: '' },
  ]);
  queue.push({ id, run: (signal) => run(id, signal) });
  void work();
}

export function cancelTransfer(id: number) {
  if (running?.id === id) {
    running.stop.abort();
    return;
  }
  const index = queue.findIndex((job) => job.id === id);
  if (index >= 0) queue.splice(index, 1);
  transfers.set(transfers.get().filter((item) => item.id !== id));
}

export function cancelAll() {
  queue.length = 0;
  running?.stop.abort();
  transfers.set([]);
}

function reportProgress(id: number) {
  let last = 0;
  return (done: number) => {
    const now = Date.now();
    if (now - last < PROGRESS_MS) return;
    last = now;
    change(id, { done });
  };
}

const folderOf = (name: string) => {
  const folder = new Directory(Paths.cache, name);
  folder.create({ intermediates: true, idempotent: true });
  return folder;
};

function remove(file: File | Directory) {
  try {
    if (file.exists) file.delete();
  } catch {
    // The system empties the cache folder by itself too.
  }
}

/** Files left behind by an app that was closed in the middle. */
export function cleanUp() {
  if (Platform.OS === 'web') return;
  for (const name of ['downloads', 'parts']) remove(new Directory(Paths.cache, name));
}

/** Writes one part of a big file into a file of its own, a little at a time. */
async function cut(source: File, { start, length }: Part): Promise<File> {
  const part = new File(folderOf('parts'), 'part');
  remove(part);
  part.create();
  const from = source.open();
  const to = part.open();
  try {
    from.offset = start;
    for (let left = length; left > 0;) {
      const bytes = await from.readBytes(Math.min(COPY_SIZE, left));
      if (bytes.length === 0) throw new Problem(t('The file could not be read.'));
      await to.writeBytes(bytes);
      left -= bytes.length;
    }
  } finally {
    from.close();
    to.close();
  }
  return part;
}

const REFUSED: Record<string, () => string> = {
  name: () => t('This file name cannot be used.'),
  space: () => t('There is not enough free space on the server.'),
  busy: () => t('Too many uploads are running right now. Try again later.'),
  missing: () => t('You may not upload here.'),
};

async function sendPart(id: string, number: number, file: File, signal: AbortSignal, onSent: (sent: number) => void) {
  for (let attempt = 1; ; attempt += 1) {
    const { uri, headers } = uploadPart(id, number);
    let status = 0;
    let body = '';
    try {
      ({ status, body } = await file.upload(uri, {
        httpMethod: 'PUT', headers, signal, onProgress: ({ bytesSent }) => onSent(bytesSent),
      }));
    } catch {
      // No answer: the connection was lost.
    }
    if (signal.aborted) throw new Stopped();
    if (status === 200) return;
    // The server lets go of an upload that was quiet for two minutes, for example while the phone was asleep.
    if (status === 404) throw new Lost();
    const isTemporary = status === 0 || status === 429 || status >= 500 || body.includes('interrupted');
    if (!isTemporary || attempt === ATTEMPTS) throw new ApiError(status ? 'unknown' : 'network');
    await wait(attempt * 2000, signal);
  }
}

class Lost extends Error {}

async function sendFile(bucket: string, folder: string, name: string, source: File, id: number, signal: AbortSignal) {
  const size = source.size ?? 0;
  const progress = reportProgress(id);
  const started = await startUpload(bucket, folder + name, size).catch((error) => {
    const refused = error instanceof ApiError && REFUSED[error.code];
    throw refused ? new Problem(refused()) : error;
  });
  try {
    const parts = partsOf(size);
    for (const [index, part] of parts.entries()) {
      if (signal.aborted) throw new Stopped();
      // Most pictures fit into one part, and go up straight from where they are.
      const file = parts.length === 1 ? source : await cut(source, part);
      await sendPart(started.id, index + 1, file, signal, (sent) => progress(part.start + sent));
    }
    return (await finishUpload(started.id)).path;
  } catch (error) {
    void cancelUpload(started.id).catch(() => {});
    throw error;
  }
}

export function upload(bucket: string, folder: string, files: Picked[]) {
  for (const { uri, name: picked } of files) {
    const source = new File(uri);
    const name = safeName(picked).trim().normalize('NFC');
    add({ kind: 'upload', name, size: source.size ?? 0 }, async (id, signal) => {
      try {
        const send = () => sendFile(bucket, folder, name, source, id, signal);
        const path = await send().catch((error) => {
          if (error instanceof Lost) return send();
          throw error;
        });
        uploaded.set({ bucket, folder, count: uploaded.get().count + 1 });
        const saved = baseName(path);
        return saved === name ? '' : t('That name was taken, so it was saved as: {name}', { name: saved });
      } catch (error) {
        throw error instanceof Lost ? new Problem(t('The upload was interrupted.')) : error;
      } finally {
        // The pickers put a copy into the cache folder of the app.
        if (uri.startsWith(Paths.cache.uri)) remove(source);
        remove(new Directory(Paths.cache, 'parts'));
      }
    });
  }
}

/** Downloads a file, then shows it, or offers to save or send it. */
export function download(path: string, name: string, size: number, then: 'open' | 'share') {
  add({ kind: 'download', name: baseName(name), size }, async (id, signal) => {
    if (size + KEEP_FREE > Paths.availableDiskSpace) throw new Problem(t('There is not enough free space on this phone.'));
    const folder = folderOf('downloads');
    // Only the last file is kept, so that the app does not grow.
    for (const old of folder.list()) remove(old);
    const target = new File(folder, safeName(name));
    const progress = reportProgress(id);
    const { uri, headers } = sourceOf(path);
    const task = File.createDownloadTask(uri, target, { headers, signal, onProgress: ({ bytesWritten }) => progress(bytesWritten) });
    let file: File | null;
    try {
      file = await task.downloadAsync();
    } catch {
      remove(target);
      throw signal.aborted ? new Stopped() : new Problem(t('The download failed.'));
    }
    if (!file || signal.aborted) throw new Stopped();
    // Showing the file must not hold up the next one in the queue.
    void show(file, then).catch(() => {});
    return '';
  });
}

async function show(file: File, how: 'open' | 'share') {
  if (how === 'open' && await file.canPreview()) await file.preview();
  else await shareAsync(file.uri);
}
