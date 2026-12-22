'use server';
import { revalidatePath } from 'next/cache';
import { record } from '@/lib/activity';
import { getT } from '@/lib/look';
import { text, type Result } from '@/lib/result';
import { endOtherSessions, requireUser } from '@/lib/session';
import { checkCode, finishSetup, startSetup, turnOff, type Setup } from '@/lib/two-factor';
import { Limiter } from '@/lib/limit';
import { wrongPassword } from './password';

const codes = new Limiter(10, 15 * 60_000);
const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.';
const WRONG_CODE = 'This code is wrong or has expired. Wait for the next one and try again.';

export async function beginTwoFactor(_previous: Result<Setup>, form: FormData): Promise<Result<Setup>> {
  const user = await requireUser();
  const t = await getT();
  const problem = await wrongPassword(user.id, form);
  if (problem) return { error: t(problem) };
  return { data: await startSetup(user.id, user.username) };
}

export async function confirmTwoFactor(_previous: Result<string[]>, form: FormData): Promise<Result<string[]>> {
  const user = await requireUser();
  const t = await getT();
  if (!codes.allow(String(user.id))) return { error: t(TOO_MANY) };
  const recovery = await finishSetup(user.id, text(form, 'code').replace(/\s/g, ''));
  if (!recovery) return { error: t(WRONG_CODE) };
  codes.clear(String(user.id));
  await endOtherSessions(user.id);
  await record('two-factor.on', { user });
  return { data: recovery };
}

export async function endTwoFactor(_previous: Result, form: FormData): Promise<Result> {
  const user = await requireUser();
  const t = await getT();
  const problem = await wrongPassword(user.id, form);
  if (problem) return { error: t(problem) };
  if (!codes.allow(String(user.id))) return { error: t(TOO_MANY) };
  if (!await checkCode(user.id, text(form, 'code').slice(0, 40))) return { error: t(WRONG_CODE) };
  codes.clear(String(user.id));
  await turnOff(user.id);
  await record('two-factor.off', { user });
  revalidatePath('/account');
  return {};
}
