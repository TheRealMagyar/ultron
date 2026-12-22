import { query } from './db';

// IP addresses are personal data, so they are not kept longer than it takes to look into a problem.
export const KEEP_DAYS = 90;
const HOUR = 3_600_000;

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
