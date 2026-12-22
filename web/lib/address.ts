import 'server-only';
import { headers } from 'next/headers';

/** A látogató címe. Az indit.mjs írja be a kapcsolat alapján, így nem hamisítható. */
export async function clientAddress(): Promise<string> {
  const address = ((await headers()).get('x-forwarded-for') ?? '').replace(/^::ffff:/, '');
  // Egy előfizető egész IPv6-tartományt kap, ezért annak az első fele számít.
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
}
