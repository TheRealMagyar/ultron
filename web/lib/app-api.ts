import 'server-only';
import { appToken, currentUser, type User } from './session';

// The replies for the phone app (mobile/). Errors are codes, the app has the texts in both languages.

// Raise it when an app made for the earlier version could no longer use the replies.
export const API_VERSION = 1;

export const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export const refuse = (status: number, error: string) => reply({ error }, status);

/** Only accepts the token of the app, never the cookie, so another website cannot act in the name of the visitor. */
export async function forApp(work: (user: User) => Promise<Response>): Promise<Response> {
  const user = await appToken() ? await currentUser() : null;
  if (!user) return refuse(401, 'signed-out');
  try {
    return await work(user);
  } catch (error) {
    console.error('App:', (error as Error).message);
    return refuse(500, 'server');
  }
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > 10_000) return {};
  const body: unknown = await request.json().catch(() => null);
  return typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
}

export const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

export const describe = ({ username, rank }: User) => ({
  username, rank: rank.name, admin: rank.admin, torrents: rank.admin || rank.torrents,
});
