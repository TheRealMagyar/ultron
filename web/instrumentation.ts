export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { prepareDatabase } = await import('./lib/db');
  // Bekapcsoláskor az adatbázis később is elindulhat, mint a weboldal.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await prepareDatabase();
      return;
    } catch (error) {
      if (attempt >= 30) throw error;
      console.error('Az adatbázis még nem érhető el:', (error as Error).message);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
