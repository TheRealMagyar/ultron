import { describe, forApp, readBody, refuse, reply, textOf } from '@/lib/app-api';
import { query } from '@/lib/db';
import { createSession, endSession } from '@/lib/session';
import { signIn, signInWithCode, type SignInError } from '@/lib/sign-in';

// POST: name and password, PUT: the code of two-factor sign-in, GET: who is signed in, DELETE: sign out.

const STATUS: Record<SignInError, number> = { wrong: 403, 'wrong-code': 403, expired: 403, 'too-many': 429, busy: 503 };

async function signedIn(userId: number) {
  const [user] = await query<{ username: string; rank: string; admin: boolean; torrents: boolean }>(
    `SELECT u.username, r.name AS rank, r.admin, r.admin OR r.torrents AS torrents
     FROM users u JOIN ranks r ON r.id = u.rank_id WHERE u.id = $1`,
    [userId],
  );
  return reply({ token: await createSession(userId), user });
}

export async function POST(request: Request) {
  const body = await readBody(request);
  const result = await signIn(textOf(body.username).trim(), textOf(body.password));
  if ('error' in result) return refuse(STATUS[result.error], result.error);
  return 'login' in result ? reply(result) : signedIn(result.userId);
}

export async function PUT(request: Request) {
  const body = await readBody(request);
  const result = await signInWithCode(textOf(body.login), textOf(body.code));
  return 'error' in result ? refuse(STATUS[result.error], result.error) : signedIn(result.userId);
}

export const GET = () => forApp(async (user) => reply({ user: describe(user) }));

export const DELETE = () => forApp(async () => {
  await endSession();
  return reply({});
});
