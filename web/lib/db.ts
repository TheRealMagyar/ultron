import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { env } from './env';
import { SCHEMA } from './schema';

// Fejlesztéskor a modul újratöltődik, a kapcsolatok viszont maradjanak meg.
const store = globalThis as { homeServerPool?: Pool };

export function pool(): Pool {
  if (!store.homeServerPool) {
    store.homeServerPool = new Pool({ connectionString: env.databaseUrl, max: 8 });
    // Ha az adatbázis újraindul, a tétlen kapcsolat hibája ne állítsa le az oldalt.
    store.homeServerPool.on('error', (error) => console.error('Adatbázis:', error.message));
  }
  return store.homeServerPool;
}

export async function query<Row extends QueryResultRow>(text: string, values: unknown[] = []): Promise<Row[]> {
  return (await pool().query<Row>(text, values)).rows;
}

export async function transaction<Result>(work: (client: PoolClient) => Promise<Result>): Promise<Result> {
  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function prepareDatabase() {
  await pool().query(SCHEMA);
}

export function isDuplicate(error: unknown): error is { constraint?: string } {
  return (error as { code?: string } | null)?.code === '23505';
}
