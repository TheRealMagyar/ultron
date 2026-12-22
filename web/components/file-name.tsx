'use client';
import { useEffect, useRef, useState } from 'react';
import { viewLink } from '@/lib/links';
import type { Media } from '@/lib/media';
import { Icon } from './icon';
import { useT } from './language';

/** A fájl neve: képnél, videónál és hangnál megnyitja a nézőt, másnál letölt. */
export function FileName({ name, link, media }: { name: string; link: string | null; media: Media | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const label = <><Icon name={media === 'video' ? 'video' : 'file'} /><span>{name}</span></>;
  if (!link) return <span className="row-main">{label}</span>;
  if (!media) return <a className="row-main" href={link}>{label}</a>;
  return (
    <>
      <button type="button" className="row-main" title={t('Megnyitás')} onClick={() => setOpen(true)}>{label}</button>
      {open && <Viewer name={name} link={link} media={media} onClose={() => setOpen(false)} />}
    </>
  );
}

function Viewer({ name, link, media, onClose }: { name: string; link: string; media: Media; onClose: () => void }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);
  const source = viewLink(link);
  const fail = () => setFailed(true);

  return (
    <dialog
      ref={dialog}
      className="viewer"
      aria-label={name}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <header>
        <strong>{name}</strong>
        <a className="btn icon-only ghost" href={link} title={t('Letöltés')} aria-label={t('Letöltés')}><Icon name="download" /></a>
        <button type="button" className="btn icon-only ghost" title={t('Bezárás')} aria-label={t('Bezárás')} onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
      </header>
      {failed && <p className="empty">{t('Ezt a böngésző nem tudja megjeleníteni. Töltsd le.')}</p>}
      {!failed && media === 'image' && <img src={source} alt={name} onError={fail} />}
      {!failed && media === 'video' && <video src={source} controls autoPlay onError={fail} />}
      {!failed && media === 'audio' && <audio src={source} controls autoPlay onError={fail} />}
    </dialog>
  );
}
