'use client';
import { useState } from 'react';
import { Icon } from './icon';
import { useT } from './language';

// The clipboard API works only over HTTPS, while the home network uses HTTP.
function copyOldWay(text: string) {
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  return copied;
}

export function CopyButton({ text }: { text: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function copy() {
    const done = navigator.clipboard
      ? await navigator.clipboard.writeText(text).then(() => true, () => copyOldWay(text))
      : copyOldWay(text);
    if (!done) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" className="btn tiny" onClick={copy}>
      <Icon name={copied ? 'check' : 'copy'} />{t(copied ? 'Copied' : 'Copy')}
    </button>
  );
}
