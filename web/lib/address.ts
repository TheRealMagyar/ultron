import 'server-only';
import { isIP } from 'node:net';
import { headers } from 'next/headers';

/** The visitor's full address. indit.mjs sets it from the connection, so it cannot be forged. */
export async function fullAddress(): Promise<string> {
  const address = ((await headers()).get('x-forwarded-for') ?? '').replace(/^::ffff:/, '');
  return isIP(address) ? address : '';
}

/** The address for limiting attempts. A subscriber gets a whole IPv6 range, so its first half is what counts. */
export async function clientAddress(): Promise<string> {
  const address = await fullAddress();
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
}
