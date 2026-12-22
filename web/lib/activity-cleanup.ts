import { query } from './db';
import { deleteExpiredLinks } from './public-links';

// IP addresses are personal data, so they are not kept longer than it takes to look into a problem.
export const KEEP_DAYS = 90;
const HOUR = 3_600_000;
const MINUTE = 60_000;

async function deleteOld() {
  try {
    await query('DELETE FROM activity WHERE at < now() - make_interval(days => $1)', [KEEP_DAYS]);
  } catch (error) {
    console.error('Activity cleanup:', (error as Error).message);
  }
}

/** Deletes the old entries now and then every hour. */
export function keepActivityShort() {
  void deleteOld();
  setInterval(deleteOld, HOUR).unref();
}

/** Expired links stop working by themselves. This also deletes them, with their preview picture. */
export function keepLinksShort() {
  const clean = () => deleteExpiredLinks().catch((error: Error) => console.error('Link cleanup:', error.message));
  void clean();
  setInterval(clean, MINUTE).unref();
}
