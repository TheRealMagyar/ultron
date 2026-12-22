'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { PART_SIZE, uploadLink } from '@/lib/links';
import { Icon } from './icon';
import { useT } from './language';

type Item = { id: number; file: File; sent: number; state: 'waiting' | 'sending' | 'done' | 'failed'; note: string };

type Reply = { status: number; id?: string; path?: string; error?: string };

const ATTEMPTS = 4;
const ERRORS: Record<string, string> = {
  name: 'This file name cannot be used.',
  space: 'There is not enough free space on the server.',
  busy: 'Too many uploads are running right now. Try again later.',
  interrupted: 'The upload was interrupted.',
};

export function Upload({ bucket, folder }: { bucket: string; folder: string }) {
  const t = useT();
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<Item[]>([]);
  const running = useRef(false);
  const request = useRef<XMLHttpRequest>(null);
  const stopped = useRef(false);
  const current = useRef('');
  const nextId = useRef(0);

  const change = (id: number, values: Partial<Item>) => setItems((list) => list.map((item) => (item.id === id ? { ...item, ...values } : item)));

  // Because of keepalive this is sent even while the page closes, so no unfinished upload stays on the server.
  function abandon() {
    if (current.current) void fetch(uploadLink({ id: current.current }), { method: 'DELETE', keepalive: true }).catch(() => {});
    current.current = '';
  }

  // XHR instead of fetch, because only XHR reports how much has been sent.
  const call = (method: string, values: Record<string, string>, body?: Blob, onSent?: (sent: number) => void) => (
    new Promise<Reply>((resolve) => {
      const xhr = new XMLHttpRequest();
      request.current = xhr;
      if (onSent) xhr.upload.onprogress = (event) => onSent(event.loaded);
      xhr.onloadend = () => {
        let reply: Partial<Reply> = {};
        try {
          reply = JSON.parse(xhr.responseText);
        } catch {
          // An error page is not JSON.
        }
        resolve({ ...reply, status: xhr.status });
      };
      xhr.open(method, uploadLink(values));
      xhr.send(body);
    })
  );

  // After a network or server error the part can be retried; after a refusal there is no point.
  async function sendPart(id: string, part: number, item: Item): Promise<Reply> {
    const start = (part - 1) * PART_SIZE;
    const body = item.file.slice(start, start + PART_SIZE);
    for (let attempt = 1; ; attempt += 1) {
      const reply = await call('PUT', { id, part: String(part) }, body, (sent) => change(item.id, { sent: start + sent }));
      const isTemporary = reply.status === 0 || reply.status === 429 || reply.status >= 500 || reply.error === 'interrupted';
      if (stopped.current || !isTemporary || attempt === ATTEMPTS) return reply;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      if (stopped.current) return reply;
    }
  }

  async function send(item: Item): Promise<Partial<Item>> {
    stopped.current = false;
    const failed = (reply: Reply): Partial<Item> => {
      if (stopped.current) return { state: 'failed', note: t('Cancelled.') };
      if (reply.status === 0) return { state: 'failed', note: t('The connection to the server was lost.') };
      const text = reply.status === 404 ? 'You may not upload here.' : ERRORS[reply.error ?? ''] ?? 'The upload failed.';
      return { state: 'failed', note: t(text) };
    };

    const started = await call('POST', { bucket, path: folder + item.file.name, size: String(item.file.size) });
    const { id } = started;
    if (!id) return failed(started);
    current.current = id;
    const parts = Math.max(1, Math.ceil(item.file.size / PART_SIZE));
    let reply = started;
    for (let part = 1; part <= parts && !stopped.current; part += 1) {
      reply = await sendPart(id, part, item);
      if (reply.status !== 200) break;
    }
    if (!stopped.current && reply.status === 200) reply = await call('PATCH', { id });
    if (stopped.current || reply.status !== 200 || !reply.path) {
      abandon();
      return failed(reply);
    }
    current.current = '';
    const saved = reply.path.slice(folder.length);
    const renamed = saved !== item.file.name.normalize('NFC');
    return { state: 'done', sent: item.file.size, note: renamed ? t('That name was taken, so it was saved as: {name}', { name: saved }) : t('Done') };
  }

  async function add(files: File[]) {
    const added = files.map((file): Item => {
      nextId.current += 1;
      return { id: nextId.current, file, sent: 0, state: 'waiting', note: '' };
    });
    queue.current.push(...added);
    setItems((list) => [...list.filter((item) => item.state !== 'done'), ...added]);
    if (running.current) return;
    running.current = true;
    for (let item = queue.current.shift(); item; item = queue.current.shift()) {
      change(item.id, { state: 'sending' });
      change(item.id, await send(item));
    }
    running.current = false;
    router.refresh();
  }

  function cancel(item: Item) {
    if (item.state === 'sending') {
      stopped.current = true;
      request.current?.abort();
      return;
    }
    queue.current = queue.current.filter((other) => other.id !== item.id);
    setItems((list) => list.filter((other) => other.id !== item.id));
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    // The browser also passes a dropped folder as a file, but it has no content.
    const files = [...event.dataTransfer.items]
      .filter((item) => item.kind === 'file' && !item.webkitGetAsEntry()?.isDirectory)
      .map((item) => item.getAsFile())
      .filter((file) => file !== null);
    void add(files);
  }

  return (
    <section
      className={dragging ? 'upload dragging' : 'upload'}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <div className="toolbar">
        <button type="button" className="btn primary" onClick={() => input.current?.click()}><Icon name="upload" />{t('Upload')}</button>
        <span className="hint">{t('You can also drop files here.')}</span>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            void add([...event.target.files ?? []]);
            event.target.value = '';
          }}
        />
      </div>
      {items.length > 0 && (
        <ul className="rows">
          {items.map((item) => (
            <li className="row" key={item.id}>
              <span className="row-main"><Icon name="file" /><span>{item.file.name}</span></span>
              {item.state === 'sending' && (
                <progress className="progress" value={item.sent} max={item.file.size || 1} aria-label={item.file.name} />
              )}
              {item.state === 'waiting' && <small className="meta">{t('Waiting')}</small>}
              {item.note && <small className={item.state === 'failed' ? 'message error' : 'meta'} role="status">{item.note}</small>}
              <div className="row-actions">
                {item.state !== 'done' && (
                  <button type="button" className="btn icon-only ghost" title={t('Cancel')} aria-label={t('Cancel')} onClick={() => cancel(item)}>
                    <Icon name="close" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
