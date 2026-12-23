import 'server-only';
import { Explained } from './explained';
import { getT } from './look';
import { appToken, currentUser, type User } from './session';
import { hasTwoFactor } from './two-factor';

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

/** For everyone else these addresses look as if they did not exist. */
export const forAdmin = (work: (user: User) => Promise<Response>) => forApp((user) => (
  user.rank.admin ? work(user) : Promise.resolve(refuse(404, 'missing'))
));

/** For the databases and the projects: an admin whose own sign-in needs a second step. */
export const forProtectedAdmin = (work: (user: User) => Promise<Response>) => forAdmin(async (user) => {
  if (!await hasTwoFactor(user.id)) return refuse(403, 'two-factor');
  try {
    return await work(user);
  } catch (error) {
    if (!(error instanceof Explained)) throw error;
    const t = await getT();
    return reply({ message: [t(error.message), error.detail].filter(Boolean).join('\n') }, 422);
  }
});

export async function readBody(request: Request, limit = 10_000): Promise<Record<string, unknown>> {
  // Without a length nobody knows how much would come.
  const length = Number(request.headers.get('content-length') ?? Infinity);
  if (!(length <= limit)) return {};
  const body: unknown = await request.json().catch(() => null);
  return typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
}

export const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

export const describe = ({ username, rank }: User) => ({
  username, rank: rank.name, admin: rank.admin, torrents: rank.admin || rank.torrents,
});
