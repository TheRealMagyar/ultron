import 'server-only';
import { headers } from 'next/headers';

/** The visitor's address. indit.mjs sets it from the connection, so it cannot be forged. */
export async function clientAddress(): Promise<string> {
  const address = ((await headers()).get('x-forwarded-for') ?? '').replace(/^::ffff:/, '');
  // A subscriber gets a whole IPv6 range, so its first half is what counts.
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
}
