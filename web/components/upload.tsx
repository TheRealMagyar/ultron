'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { fileLink } from '@/lib/links';
import { Icon } from './icon';
import { useT } from './language';

type Item = { id: number; file: File; sent: number; state: 'waiting' | 'sending' | 'done' | 'failed'; note: string };

const ERRORS: Record<string, string> = {
  name: 'Ez a fájlnév nem használható.',
  space: 'Nincs elég szabad hely a szerveren.',
  busy: 'Most túl sok feltöltés fut egyszerre. Próbáld újra később.',
  interrupted: 'A feltöltés megszakadt.',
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
  const nextId = useRef(0);

  const change = (id: number, values: Partial<Item>) => setItems((list) => list.map((item) => (item.id === id ? { ...item, ...values } : item)));

  // fetch helyett XHR, mert csak ez jelzi, mennyi ment már fel.
  const send = (item: Item) => new Promise<Partial<Item>>((resolve) => {
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    const failed = (note: string) => resolve({ state: 'failed', note: t(note) });
    xhr.upload.onprogress = (event) => change(item.id, { sent: event.loaded });
    xhr.onerror = () => failed('Megszakadt a kapcsolat a szerverrel.');
    xhr.onabort = () => failed('Megszakítva.');
    xhr.onload = () => {
      let reply: { path?: string; error?: string } = {};
      try {
        reply = JSON.parse(xhr.responseText);
      } catch {
        // A hibaoldal nem JSON.
      }
      if (xhr.status !== 201 || !reply.path) {
        failed(xhr.status === 404 ? 'Ide nem tölthetsz fel.' : ERRORS[reply.error ?? ''] ?? 'A feltöltés nem sikerült.');
        return;
      }
      const saved = reply.path.slice(folder.length);
      const renamed = saved !== item.file.name.normalize('NFC');
      resolve({ state: 'done', sent: item.file.size, note: renamed ? t('Már volt ilyen nevű, ezért ez lett a neve: {name}', { name: saved }) : t('Kész') });
    };
    xhr.open('PUT', fileLink(bucket, folder + item.file.name));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.send(item.file);
  });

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
      request.current?.abort();
      return;
    }
    queue.current = queue.current.filter((other) => other.id !== item.id);
    setItems((list) => list.filter((other) => other.id !== item.id));
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    // A böngésző az áthúzott mappát is fájlként adja át, de tartalma nincs.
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
        <button type="button" className="btn primary" onClick={() => input.current?.click()}><Icon name="upload" />{t('Feltöltés')}</button>
        <span className="hint">{t('Ide is húzhatod a fájlokat.')}</span>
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
              {item.state === 'waiting' && <small className="meta">{t('Várakozik')}</small>}
              {item.note && <small className={item.state === 'failed' ? 'message error' : 'meta'} role="status">{item.note}</small>}
              <div className="row-actions">
                {item.state !== 'done' && (
                  <button type="button" className="btn icon-only ghost" title={t('Mégse')} aria-label={t('Mégse')} onClick={() => cancel(item)}>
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
