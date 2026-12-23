// A short, readable name from the User-Agent. The visitor can send anything there,
// so the result only ever holds words from these lists.
const PROGRAMS: [RegExp, string][] = [
  [/^ultronapp\//i, 'Ultron app'],
  [/discordbot/i, 'Discord'],
  [/telegrambot/i, 'Telegram'],
  [/whatsapp/i, 'WhatsApp'],
  [/facebookexternalhit/i, 'Facebook'],
  [/bot|crawler|spider/i, 'Bot'],
  [/edg(e|a|ios)?\//i, 'Edge'],
  [/opr\//i, 'Opera'],
  [/samsungbrowser/i, 'Samsung Internet'],
  [/firefox|fxios/i, 'Firefox'],
  [/chrome|crios/i, 'Chrome'],
  [/safari/i, 'Safari'],
  [/curl|wget|python|go-http/i, 'Script'],
];
const SYSTEMS: [RegExp, string][] = [
  [/android/i, 'Android'],
  [/iphone|ipad/i, 'iOS'],
  [/windows/i, 'Windows'],
  [/mac os/i, 'macOS'],
  [/cros/i, 'ChromeOS'],
  [/linux/i, 'Linux'],
];

export function deviceOf(userAgent: string): string {
  const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(userAgent))?.[1];
  return [find(PROGRAMS), find(SYSTEMS)].filter(Boolean).join(', ');
}

/** Players and download managers ask for a file in many pieces: only the piece with its start counts. */
export function isOpening(method: string, range: string | null): boolean {
  return method === 'GET' && (!range || /^bytes=0-/.test(range));
}
