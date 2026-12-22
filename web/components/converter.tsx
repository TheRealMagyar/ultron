'use client';
import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react';
import {
  ACCEPT, ConverterThread, DEFAULTS, FORMATS, PRESETS, Stopped, kindOf, outputName,
  type Dither, type Format, type Kind, type Options, type Range,
} from '@/lib/converter';
import { formatSize } from '@/lib/i18n';
import { ConverterStage } from './converter-stage';
import { Icon } from './icon';
import { useLanguage, useT } from './language';

type Output = { name: string; size: number; url: string };
type Item = { id: number; file: File; output?: Output; failed?: boolean };
type Progress = { index: number; part: number | null };

// A GIF of a whole film would be huge, so only the beginning is selected at first.
const FIRST_SELECTION = 10;
const SIZES = [3840, 2560, 1920, 1280, 960, 720, 480, 320, 240];
const ICON_SIZES = [256, 128, 64, 48, 32, 16];
const UNREADABLE = 'This file could not be converted. It may be damaged, or its format is not supported.';
const FAILED = 'The conversion stopped. The file may be too large for the browser: try a shorter part or a smaller size.';

export function Converter() {
  const t = useT();
  const language = useLanguage();
  const [thread] = useState(() => new ConverterThread());
  const [kind, setKind] = useState<Kind | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [formats, setFormats] = useState<Record<Kind, Format>>({ video: 'gif', image: 'jpg' });
  const [choices, setChoices] = useState(DEFAULTS);
  const [duration, setDuration] = useState(0);
  // null until the person moves a handle.
  const [chosenRange, setChosenRange] = useState<Range | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const nextId = useRef(0);

  const freeResults = () => {
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current = [];
  };
  useEffect(() => () => {
    thread.stop();
    freeResults();
  }, [thread]);

  const busy = progress !== null;
  const format = formats[kind ?? 'video'];
  const options = choices[kind ?? 'video'][format]!;
  const range = chosenRange ?? { start: 0, end: format === 'mp4' ? duration : Math.min(duration, FIRST_SELECTION) };

  const change = (values: Partial<Options>) => kind && setChoices((all) => ({
    ...all, [kind]: { ...all[kind], [format]: { ...options, ...values } },
  }));

  function close() {
    thread.stop();
    freeResults();
    setKind(null);
    setItems([]);
    setDuration(0);
    setChosenRange(null);
  }

  function open(files: File[]) {
    if (busy || !files.length) return;
    setError('');
    const unknown = files.find((file) => !kindOf(file.name));
    if (unknown) {
      setError(t('The converter does not know this file type: {name}', { name: unknown.name }));
      return;
    }
    const isVideo = files.some((file) => kindOf(file.name) === 'video');
    if (isVideo && files.length > 1) {
      setError(t('I can convert one video or several pictures at a time.'));
      return;
    }
    const added = files.map((file): Item => {
      nextId.current += 1;
      return { id: nextId.current, file };
    });
    if (isVideo || kind === 'video') close();
    setKind(isVideo ? 'video' : 'image');
    setItems((list) => (isVideo || kind === 'video' ? added : [...list, ...added]));
  }

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (busy || !kind) return;
    setError('');
    freeResults();
    const list = items.map(({ id, file }): Item => ({ id, file }));
    setItems(list);
    try {
      for (const [index, item] of items.entries()) {
        setProgress({ index, part: null });
        const { id, file } = item;
        const job = { file, kind, format, options: { ...options, ...(kind === 'video' && range) } };
        try {
          const blob = await thread.convert(job, (part) => setProgress({ index, part }));
          const url = URL.createObjectURL(blob);
          urls.current.push(url);
          list[index] = { id, file, output: { name: outputName(file.name, format), size: blob.size, url } };
        } catch (reason) {
          if (reason instanceof Stopped) return;
          list[index] = { id, file, failed: true };
          if (kind === 'video') setError(t(reason instanceof Error && reason.message === 'unreadable' ? UNREADABLE : FAILED));
        }
        setItems([...list]);
      }
    } finally {
      setProgress(null);
    }
  }

  function remove(id: number) {
    const rest = items.filter((item) => item.id !== id);
    if (rest.length) setItems(rest);
    else close();
  }

  // A page cannot save into a folder, so the files are downloaded one after the other.
  async function saveAll() {
    for (const { output } of items) {
      if (!output) continue;
      const link = document.createElement('a');
      link.href = output.url;
      link.download = output.name;
      link.click();
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    open([...event.dataTransfer.files]);
  }

  const video = kind === 'video' ? items[0] : undefined;
  const done = items.filter((item) => item.output);
  return (
    <div
      className={dragging ? 'converter dragging' : 'converter'}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={drop}
    >
      <input
        ref={input} type="file" accept={ACCEPT} multiple hidden
        onChange={(event) => {
          open([...event.target.files ?? []]);
          event.target.value = '';
        }}
      />
      {error && <p className="message error" role="alert">{error}</p>}
      {!kind && (
        <div className="converter-drop">
          <h2>{t('Drop a video or pictures here')}</h2>
          <p className="hint">{t('A video becomes a GIF, WebP or MP4, and a picture any common picture format. The files stay on your device: your browser converts them.')}</p>
          <button type="button" className="btn primary" onClick={() => input.current?.click()}><Icon name="upload" />{t('Choose file')}</button>
        </div>
      )}
      {kind && (
        <div className="converter-work">
          <div className="converter-source">
            {video && (
              <ConverterStage
                key={video.id} file={video.file} thread={thread} duration={duration} range={range} busy={busy}
                onDuration={setDuration} onRange={setChosenRange}
                onUnreadable={() => { close(); setError(t(UNREADABLE)); }}
              />
            )}
            {video?.output && <Result output={video.output} isVideo={video.output.name.endsWith('.mp4')} />}
            {kind === 'image' && (
              <ul className="rows">
                {items.map(({ id, file, output, failed }) => (
                  <li className="row" key={id}>
                    <span className="row-main"><Icon name="file" /><span>{output?.name ?? file.name}</span></span>
                    <small className={failed ? 'converter-failed' : 'meta'}>
                      {failed && t('Could not be converted')}
                      {!failed && formatSize(file.size, language)}
                      {output && ` → ${formatSize(output.size, language)}`}
                    </small>
                    <div className="row-actions">
                      {output && (
                        <a className="btn icon-only ghost" href={output.url} download={output.name} title={t('Save')} aria-label={t('Save: {name}', { name: output.name })}>
                          <Icon name="download" />
                        </a>
                      )}
                      <button type="button" className="btn icon-only ghost" disabled={busy} title={t('Remove')} aria-label={t('Remove from the list: {name}', { name: file.name })} onClick={() => remove(id)}>
                        <Icon name="close" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form className="card converter-form" onSubmit={convert}>
            <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}><Icon name="upload" />{t('Choose file')}</button>
            <fieldset disabled={busy}>
              <Segments label={t('Convert to')} name="format" value={format} options={FORMATS[kind]} onChange={(value) => setFormats({ ...formats, [kind]: value })} />
              {format === 'gif' && (
                <Segments
                  label={t('File size')}
                  name="preset"
                  value={Object.entries(PRESETS).find(([, preset]) => Object.entries(preset).every(([key, value]) => options[key as keyof Options] === value))?.[0] ?? ''}
                  options={Object.keys(PRESETS).map((name) => ({ value: name, label: t(name) }))}
                  onChange={(name) => change(PRESETS[name as keyof typeof PRESETS])}
                />
              )}
              <Choice label={t('Longest side')} value={options.size} onChange={(size) => change({ size })}>
                {format !== 'ico' && <option value={0}>{t('Original')}</option>}
                {(format === 'ico' ? ICON_SIZES : SIZES).map((size) => <option key={size} value={size}>{size} px</option>)}
              </Choice>
              {options.fps !== undefined && (
                <Choice label={t('Frames per second')} value={options.fps} onChange={(fps) => change({ fps })}>
                  {format === 'mp4' && <option value={0}>{t('Original')}</option>}
                  {[30, 25, 20, 15, 12, 10, 8, 5].map((fps) => <option key={fps}>{fps}</option>)}
                </Choice>
              )}
              {options.colors !== undefined && (
                <Choice label={t('Number of colors')} value={options.colors} onChange={(colors) => change({ colors })}>
                  {[256, 128, 64, 32, 16, 8].map((colors) => <option key={colors}>{colors}</option>)}
                </Choice>
              )}
              {options.dither !== undefined && (
                <label className="field">
                  <span>{t('Color transitions')}</span>
                  <select value={options.dither} onChange={(event) => change({ dither: event.target.value as Dither })}>
                    <option value="fine">{t('Smooth (larger file)')}</option>
                    <option value="pattern">{t('Dotted')}</option>
                    <option value="none">{t('Banded (smallest file)')}</option>
                  </select>
                </label>
              )}
              {options.quality !== undefined && (
                <label className="field">
                  <span className="converter-quality">{t('Quality')}<output>{options.quality}%</output></span>
                  <input type="range" min={1} max={100} value={options.quality} onChange={(event) => change({ quality: Number(event.target.value) })} />
                </label>
              )}
              {options.sound !== undefined && (
                <label className="checkbox">
                  <input type="checkbox" checked={options.sound} onChange={(event) => change({ sound: event.target.checked })} />
                  <span>{t('Keep the sound')}</span>
                </label>
              )}
            </fieldset>
            {!busy && (
              <button className="btn primary" disabled={kind === 'video' && !duration}><Icon name="convert" />{t('Convert')}</button>
            )}
            {progress && (
              <>
                <strong role="status">
                  {items.length > 1 && t('Converting: {done}/{total}', { done: progress.index + 1, total: items.length })}
                  {items.length === 1 && (progress.part === null ? t('Converting…') : t('Converting: {percent}%', { percent: Math.round(progress.part * 100) }))}
                </strong>
                <progress max={1} value={items.length > 1 ? progress.index / items.length : progress.part ?? undefined} />
                <button type="button" className="btn ghost" onClick={() => thread.stop()}>{t('Cancel')}</button>
              </>
            )}
            {!busy && kind === 'image' && done.length > 1 && (
              <button type="button" className="btn" onClick={() => void saveAll()}><Icon name="download" />{t('Save all')}</button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

function Result({ output, isVideo }: { output: Output; isVideo: boolean }) {
  const t = useT();
  const language = useLanguage();
  const section = useRef<HTMLElement>(null);
  const show = () => section.current?.scrollIntoView({ block: 'nearest' });
  return (
    <section className="card converter-result" ref={section}>
      <header>
        <div>
          <h2>{t('Result')}</h2>
          <p className="meta">{output.name} · {formatSize(output.size, language)}</p>
        </div>
        <a className="btn primary" href={output.url} download={output.name}><Icon name="download" />{t('Save')}</a>
      </header>
      {isVideo
        ? <video src={output.url} controls playsInline onLoadedMetadata={show} />
        : <img src={output.url} alt={output.name} onLoad={show} />}
      {!isVideo && <p className="hint">{t('A smaller size, fewer frames or a shorter part gives a smaller file.')}</p>}
    </section>
  );
}

function Segments<Value extends string>({ label, name, value, options, onChange }: {
  label: string; name: string; value: string; options: { value: Value; label: string }[]; onChange: (value: Value) => void;
}) {
  return (
    <div className="field" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      <div className="segments">
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  );
}

function Choice({ label, value, onChange, children }: { label: string; value: number; onChange: (value: number) => void; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}>{children}</select>
    </label>
  );
}
