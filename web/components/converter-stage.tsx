'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { formatTime, parseTime, type ConverterThread, type Range, type VideoInfo } from '@/lib/converter';
import { Icon } from './icon';
import { useT } from './language';

const MIN_LENGTH = 0.1;

type Props = {
  file: File;
  thread: ConverterThread;
  duration: number;
  range: Range;
  busy: boolean;
  onDuration: (duration: number) => void;
  onRange: (range: Range) => void;
  onUnreadable: () => void;
};

/** The video, with the two handles that choose the part to convert. */
export function ConverterStage({ file, thread, duration, range, busy, onDuration, onRange, onUnreadable }: Props) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const looping = useRef(false);
  const [source, setSource] = useState('');
  // null: the browser can play the video.
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [still, setStill] = useState('');
  const [edge, setEdge] = useState(0);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (busy) video.current?.pause();
  }, [busy]);

  // The browser cannot play it or does not know its length, so ffmpeg looks at it.
  async function look(playable: boolean) {
    try {
      const found = await thread.probe(file);
      if (!found.hasVideo) throw new Error('unreadable');
      onDuration(found.duration);
      if (!playable) setInfo(found);
    } catch {
      onUnreadable();
    }
  }

  useEffect(() => {
    if (!info) return undefined;
    let current = true;
    const timer = setTimeout(async () => {
      const data = await thread.frame(file, Math.min(edge, Math.max(0, duration - MIN_LENGTH)), info).catch(() => null);
      if (current && data) setStill(URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [info, edge, file, thread, duration]);

  useEffect(() => () => URL.revokeObjectURL(still), [still]);

  function seek(time: number) {
    looping.current = false;
    setEdge(time);
    if (info || !video.current) return;
    video.current.pause();
    video.current.currentTime = time;
  }

  // The handle that is moved stops at the other one.
  function moveStart(time: number) {
    const start = Math.max(0, Math.min(time, range.end - MIN_LENGTH));
    onRange({ ...range, start });
    seek(start);
  }

  function moveEnd(time: number) {
    const end = Math.min(duration || Infinity, Math.max(time, range.start + MIN_LENGTH));
    onRange({ ...range, end });
    seek(end);
  }

  function startHere() {
    const start = Math.min(video.current!.currentTime, duration - MIN_LENGTH);
    onRange({ start, end: range.end > start ? range.end : duration });
  }

  function endHere() {
    const end = Math.max(video.current!.currentTime, MIN_LENGTH);
    onRange({ start: range.start < end ? range.start : 0, end });
  }

  function play() {
    looping.current = true;
    video.current!.currentTime = range.start;
    void video.current!.play();
  }

  const whole = duration || 1;
  const style = { '--from': range.start / whole, '--to': range.end / whole } as CSSProperties;
  return (
    <section className="card converter-stage">
      {!info && source && (
        <video
          ref={video}
          src={source}
          controls
          muted
          playsInline
          onLoadedMetadata={({ currentTarget }) => {
            const playable = currentTarget.videoWidth > 0;
            if (playable && Number.isFinite(currentTarget.duration)) onDuration(currentTarget.duration);
            else void look(playable);
          }}
          onError={() => void look(false)}
          onTimeUpdate={({ currentTarget }) => {
            const time = currentTarget.currentTime;
            if (looping.current && (time >= range.end || time < range.start - 0.3)) currentTarget.currentTime = range.start;
          }}
          onEnded={() => looping.current && play()}
        />
      )}
      {info && still && <img src={still} alt="" />}
      {info && <p className="hint">{t('The browser cannot play this video, but it can be converted. The picture shows the edge of the selection.')}</p>}
      <div className="converter-timeline" style={style}>
        <input
          type="range" min={0} max={whole} step={0.01} value={range.start} disabled={busy || !duration}
          aria-label={t('Start of the selection')} aria-valuetext={formatTime(range.start)}
          onChange={(event) => moveStart(Number(event.target.value))}
        />
        <input
          type="range" min={0} max={whole} step={0.01} value={range.end} disabled={busy || !duration}
          aria-label={t('End of the selection')} aria-valuetext={formatTime(range.end)}
          onChange={(event) => moveEnd(Number(event.target.value))}
        />
      </div>
      <div className="converter-times">
        <TimeField label={t('Start')} value={range.start} disabled={busy} onChange={moveStart} />
        {!info && <button type="button" className="btn ghost" disabled={busy || !duration} onClick={startHere}>{t('Start here')}</button>}
        <TimeField label={t('End')} value={range.end} disabled={busy} onChange={moveEnd} />
        {!info && <button type="button" className="btn ghost" disabled={busy || !duration} onClick={endHere}>{t('End here')}</button>}
        <div>
          <span className="meta">{t('Length: {length}', { length: formatTime(range.end - range.start) })}</span>
          {!info && <button type="button" className="btn ghost" disabled={busy || !duration} onClick={play}><Icon name="play" />{t('Play selection')}</button>}
        </div>
      </div>
    </section>
  );
}

function TimeField({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (time: number) => void }) {
  // null while it is not being edited.
  const [text, setText] = useState<string | null>(null);
  const finish = () => {
    const time = text === null ? null : parseTime(text);
    if (time !== null) onChange(time);
    setText(null);
  };
  return (
    <label>
      {label}
      <input
        type="text"
        spellCheck={false}
        disabled={disabled}
        value={text ?? formatTime(value)}
        onChange={(event) => setText(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => event.key === 'Enter' && finish()}
      />
    </label>
  );
}
