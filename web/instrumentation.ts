export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { prepareDatabase } = await import('./lib/db');
  const { keepActivityShort, keepLinksShort } = await import('./lib/activity-cleanup');
  // After power-on the database may start later than the website.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await prepareDatabase();
      keepActivityShort();
      keepLinksShort();
      return;
    } catch (error) {
      if (attempt >= 30) throw error;
      console.error('The database is not reachable yet:', (error as Error).message);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
