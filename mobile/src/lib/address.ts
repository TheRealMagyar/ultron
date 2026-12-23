const WEBSITE_PORT = 8088;

/** Addresses that exist only at home, where the website speaks plain HTTP. */
export function isHomeAddress(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.local')) return true;
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts as [number, number, number, number];
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/**
 * The address of the server from what the person typed, or null.
 * On the internet it is always https, so the password cannot leave unencrypted by a typing mistake.
 */
export function cleanAddress(typed: string): string | null {
  const match = /^(?:https?:\/\/)?([a-z0-9.-]+)(?::(\d{1,5}))?(?:[/?#].*)?$/i.exec(typed.trim());
  if (!match) return null;
  const host = match[1]!.toLowerCase();
  const isNumeric = /^[\d.]+$/.test(host);
  if (isHomeAddress(host)) {
    if (/^https:/i.test(typed.trim())) return `https://${host}${match[2] ? `:${match[2]}` : ''}`;
    return `http://${host}:${match[2] ?? WEBSITE_PORT}`;
  }
  if (isNumeric || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(host)) return null;
  return `https://${host}${match[2] ? `:${match[2]}` : ''}`;
}
