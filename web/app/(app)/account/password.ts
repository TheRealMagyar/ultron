import 'server-only';
import { Busy, checkPassword } from '@/lib/crypto';
import { query } from '@/lib/db';
import { Limiter } from '@/lib/limit';

const checks = new Limiter(10, 15 * 60_000);

/** Checks the current password. Returns the error text or null. */
export async function wrongPassword(userId: number, form: FormData): Promise<string | null> {
  const key = String(userId);
  if (!checks.allow(key)) return 'Too many attempts. Wait a few minutes and try again.';
  const [row] = await query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [userId]);
  try {
    if (!await checkPassword(String(form.get('current') ?? '').slice(0, 200), row?.password_hash ?? null)) {
      return 'The current password is wrong.';
    }
  } catch (error) {
    if (error instanceof Busy) return 'The server is busy. Try again a little later.';
    throw error;
  }
  checks.clear(key);
  return null;
}
