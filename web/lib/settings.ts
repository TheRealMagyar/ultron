import 'server-only';
import nodemailer from 'nodemailer';
import { seal, unseal } from './crypto';
import { query } from './db';
import { env } from './env';

export type Mail = { host: string; port: number; user: string; from: string; sealedPassword: string };

async function get<Value>(key: string): Promise<Value | null> {
  const [row] = await query<{ value: Value }>('SELECT value FROM settings WHERE key = $1', [key]);
  return row?.value ?? null;
}

async function set(key: string, value: unknown) {
  await query(
    'INSERT INTO settings VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)],
  );
}

// The address in emails never comes from the request, because the visitor can change that.
export const siteUrl = async () => await get<string>('site-url') ?? env.siteUrl;
export const hasSiteUrl = async () => await get<string>('site-url') !== null;
export const setSiteUrl = (url: string) => set('site-url', url);

export const mailSettings = () => get<Mail>('mail');

export async function saveMail(mail: Omit<Mail, 'sealedPassword'>, password: string) {
  const sealedPassword = password ? seal(password, env.secret) : (await mailSettings())?.sealedPassword ?? '';
  await set('mail', { ...mail, sealedPassword });
}

export async function removeMail() {
  await query("DELETE FROM settings WHERE key = 'mail'");
}

export async function sendMail(to: string, subject: string, text: string) {
  const mail = await mailSettings();
  if (!mail) throw new Error('Sending email is not set up.');
  const transport = nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.port === 465,
    // The password must not leave over an unencrypted connection.
    requireTLS: mail.port !== 465,
    auth: mail.user ? { user: mail.user, pass: mail.sealedPassword ? unseal(mail.sealedPassword, env.secret) : '' } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: mail.from, to, subject, text });
}
