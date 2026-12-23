import 'server-only';
import { Client, escapeIdentifier, type QueryArrayConfig } from 'pg';
import { env } from './env';
import { Explained } from './explained';
import { firstWord, isReading } from './sql';

// The databases of the server for the phone app, with the login of the main user, except for queries typed by hand. The rules are those of the desktop app:
// a row is found by its place and version, so a row that changed meanwhile is never overwritten. The databases of the
// server's own parts cannot be opened here, because one of them holds the users of this website.
const SYSTEM = ['postgres', 'home_server_web'];
const PAGE = 50;
const CELL = 300;
const COUNT_LIMIT = 100_000;
const RESULT_ROWS = 200;
const TIMEOUT = 8_000;
const STATEMENT_TIMEOUT = 15_000;
const MAX_CONNECTIONS = 4;

const CHANGED = 'This row was changed or deleted in the meantime. Refresh the list and try again.';
const ERRORS: Record<string, string> = {
  22001: 'One of the values is too long for its column.',
  22003: 'One of the numbers is too large or too small for its column.',
  22007: 'One of the dates or times cannot be understood.',
  22008: 'One of the dates or times cannot be understood.',
  '22P02': 'One of the values does not fit the type of its column.',
  23502: 'This column has to be filled in.',
  23503: 'A link from another table does not allow this change.',
  23505: 'There is a row with this value already, and it cannot be there twice.',
  23514: 'The value breaks a rule of the table.',
  25006: 'Only queries that read can be run here.',
  42501: 'This is not allowed here.',
  42601: 'The SQL is not written correctly.',
  42703: 'There is no such column.',
  '3D000': 'This database no longer exists.',
  '42P01': 'There is no such table.',
  '55P03': 'Something else is using the table now. Try again a little later.',
  57014: 'It took too long, so it was stopped.',
};

function explain(error: unknown): never {
  const { code = '', message = '', detail, column } = error as { code?: string; message?: string; detail?: string; column?: string };
  const known = ERRORS[code];
  if (known) throw new Explained(known, column ?? detail ?? message);
  // Every error of PostgreSQL has a code of five characters. The others mean that it cannot be reached.
  if (/^[0-9A-Z]{5}$/.test(code)) throw new Explained('The database refused this.', message);
  if (error instanceof Explained) throw error;
  console.error('Databases:', message);
  throw new Explained('The database cannot be reached right now.');
}

let open = 0;

/** Every part of the server has its own database. The app does not show them, and they cannot be opened by name either. */
function checkDatabase(database: string) {
  if (!env.databases) throw new Explained('The databases are not set up for the website.');
  if (SYSTEM.includes(database)) throw new Explained('This database belongs to the server itself.');
}

/** One connection and one transaction for each request, so nothing stays open on the server. */
async function transaction<Result>(
  database: string, isReadOnly: boolean, work: (client: Client) => Promise<Result>, login: 'main' | 'reader' = 'main',
): Promise<Result> {
  checkDatabase(database);
  return connected(login, database, async (client) => {
    await client.query(isReadOnly ? 'BEGIN READ ONLY' : 'BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  });
}

async function connected<Result>(login: 'main' | 'reader', database: string, work: (client: Client) => Promise<Result>) {
  if (!env.databases) throw new Explained('The databases are not set up for the website.');
  if (open >= MAX_CONNECTIONS) throw new Explained('The server is busy. Try again a little later.');
  open += 1;
  const { host, port } = env.databases;
  const client = new Client({
    host, port, ...env.databases[login], database, connectionTimeoutMillis: TIMEOUT, statement_timeout: STATEMENT_TIMEOUT, lock_timeout: 5_000,
    application_name: 'Ultron phone app',
  });
  client.on('error', () => {});
  try {
    await client.connect();
    return await work(client);
  } catch (error) {
    return explain(error);
  } finally {
    // Closing the connection also rolls back what was not finished.
    await client.end().catch(() => {});
    open -= 1;
  }
}

export type Database = { name: string; bytes: number };

export async function listDatabases(): Promise<Database[]> {
  return connected('main', 'postgres', async (client) => (await client.query<Database>(
    `SELECT datname AS name, pg_database_size(oid)::float8 AS bytes FROM pg_database
     WHERE datallowconn AND NOT datistemplate AND datname <> ALL ($1) ORDER BY datname`,
    [SYSTEM],
  )).rows);
}

export type Table = { schema: string; name: string };
/** The catalogs of PostgreSQL hold the password hashes of every user, so only the tables of the person can be opened. */
export const isOwnSchema = (schema: string) => schema !== 'information_schema' && !schema.startsWith('pg_');

const tableSql = ({ schema, name }: Table) => `${escapeIdentifier(schema)}.${escapeIdentifier(name)}`;

/** The number of rows is the estimate of the server, because counting a big table is slow. -1: not known yet. */
export const listTables = (database: string) => transaction(database, true, async (client) => (
  await client.query<Table & { rows: number; bytes: number }>(
    `SELECT n.nspname AS schema, c.relname AS name, c.reltuples::float8 AS rows, pg_total_relation_size(c.oid)::float8 AS bytes
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p') AND n.nspname <> 'information_schema' AND n.nspname !~ '^pg_'
     ORDER BY n.nspname, c.relname LIMIT 1000`,
  )).rows);

export type Column = {
  name: string; type: string; required: boolean; hasDefault: boolean; readonly: boolean; primaryKey: boolean; options: string[] | null;
};

async function columnsOf(client: Client, { schema, name }: Table): Promise<Column[]> {
  const { rows } = await client.query<Column>(
    `SELECT a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull AS required,
       a.atthasdef OR a.attidentity <> '' AS "hasDefault",
       a.attgenerated <> '' OR a.attidentity = 'a' OR a.atttypid = 'bytea'::regtype AS readonly,
       coalesce(a.attnum = ANY (i.indkey), false) AS "primaryKey",
       (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid = a.atttypid) AS options
     FROM pg_attribute a
     JOIN pg_class c ON c.oid = a.attrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     LEFT JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary
     WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
     ORDER BY a.attnum`,
    [schema, name],
  );
  if (!rows.length) throw new Explained('There is no such table.');
  return rows;
}

const valueSql = ({ name, type }: Column) => (type === 'bytea' ? `octet_length(${escapeIdentifier(name)})::text` : `${escapeIdentifier(name)}::text`);

const KEY = 'tableoid::text, ctid::text, xmin::text';
export type RowKey = [table: string, place: string, version: string];
const whereKey = 'tableoid = $1::oid AND ctid = $2::tid AND xmin::text = $3';

type Cell = string | null;
export type TablePage = { columns: Column[]; total: number; hasMore: boolean; rows: { key: RowKey; values: Cell[] }[] };

export const readPage = (database: string, table: Table, { search, from }: { search: string; from: number }) => (
  transaction(database, true, async (client): Promise<TablePage> => {
    const columns = await columnsOf(client, table);
    const values = search ? [`%${search.replace(/[\\%_]/g, '\\$&')}%`] : [];
    const where = search ? `WHERE ${columns.map((column) => `${valueSql(column)} ILIKE $1`).join(' OR ')}` : '';
    const order = columns.filter(({ primaryKey }) => primaryKey).map(({ name }) => escapeIdentifier(name));
    const { rows: [count] } = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM (SELECT 1 FROM ${tableSql(table)} ${where} LIMIT ${COUNT_LIMIT + 1}) s`, values,
    );
    const { rows } = await client.query<Cell[]>({
      rowMode: 'array',
      text: `SELECT ${[KEY, ...columns.map((column) => `left(${valueSql(column)}, ${CELL})`)].join(', ')} FROM ${tableSql(table)} ${where}
        ORDER BY ${(order.length ? order : ['tableoid', 'ctid']).join(', ')} LIMIT ${PAGE} OFFSET ${from}`,
      values,
    });
    return {
      columns,
      total: Math.min(count!.count, COUNT_LIMIT),
      hasMore: count!.count > COUNT_LIMIT,
      rows: rows.map((row) => ({ key: row.slice(0, 3) as RowKey, values: row.slice(3) })),
    };
  })
);

/** The list shows only the beginning of long values, so editing needs the whole row. Without a key only the columns. */
export const readRow = (database: string, table: Table, key: RowKey | null) => transaction(database, true, async (client) => {
  const columns = await columnsOf(client, table);
  if (!key) return { columns, values: columns.map(() => null) as Cell[] };
  const { rows } = await client.query<Cell[]>({
    rowMode: 'array', text: `SELECT ${columns.map(valueSql).join(', ')} FROM ${tableSql(table)} WHERE ${whereKey}`, values: key,
  });
  if (!rows[0]) throw new Explained(CHANGED);
  return { columns, values: rows[0] };
});

export type RowChange = { insert: Record<string, Cell> } | { update: Record<string, Cell>; key: RowKey } | { remove: true; key: RowKey };

export const changeRow = (database: string, table: Table, change: RowChange) => transaction(database, false, async (client) => {
  const place = tableSql(table);
  if ('insert' in change) {
    const names = Object.keys(change.insert);
    await client.query(names.length
      ? `INSERT INTO ${place} (${names.map(escapeIdentifier).join(', ')}) VALUES (${names.map((_, index) => `$${index + 1}`).join(', ')})`
      : `INSERT INTO ${place} DEFAULT VALUES`, Object.values(change.insert));
    return;
  }
  const names = 'update' in change ? Object.keys(change.update) : [];
  if ('update' in change && !names.length) return;
  const { rowCount } = 'update' in change
    ? await client.query(
      `UPDATE ${place} SET ${names.map((name, index) => `${escapeIdentifier(name)} = $${index + 4}`).join(', ')} WHERE ${whereKey}`,
      [...change.key, ...Object.values(change.update)],
    )
    : await client.query(`DELETE FROM ${place} WHERE ${whereKey}`, change.key);
  if (rowCount !== 1) throw new Explained(CHANGED);
});

// The types of the pg package do not know "queryMode" yet.
const single = (text: string) => ({ text, rowMode: 'array', queryMode: 'extended' }) as QueryArrayConfig;

/**
 * A query typed by hand can only read. It runs with a login of its own that has no other right, because the main user
 * could take back any limit from inside the query. The extended protocol accepts a single statement.
 */
export async function runQuery(database: string, sql: string) {
  if (!isReading(sql)) throw new Explained('Only queries that read can be run here.');
  await letReaderIn(database);
  return transaction(database, true, async (client) => {
    // A cursor brings only the first rows, so a big table does not fill the memory. SHOW and EXPLAIN are always short.
    const isShort = ['show', 'explain'].includes(firstWord(sql));
    if (!isShort) await client.query(single(`DECLARE found NO SCROLL CURSOR FOR ${sql}`));
    const result = await client.query<unknown[]>(single(isShort ? sql : `FETCH ${RESULT_ROWS + 1} FROM found`));
    return {
      columns: result.fields.map(({ name }) => name),
      hasMore: result.rows.length > RESULT_ROWS,
      rows: result.rows.slice(0, RESULT_ROWS).map((row) => row.map(asText)),
    };
  }, 'reader');
}

/** A database made for one application lets nobody else in by default. */
async function letReaderIn(database: string) {
  checkDatabase(database);
  const reader = env.databases!.reader.user;
  await connected('main', 'postgres', async (client) => {
    const { rows } = await client.query<{ allowed: boolean }>('SELECT has_database_privilege($1, $2, $3) AS allowed', [reader, database, 'CONNECT']);
    if (!rows[0]!.allowed) await client.query(`GRANT CONNECT ON DATABASE ${escapeIdentifier(database)} TO ${escapeIdentifier(reader)}`);
  });
}

function asText(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  const text = value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return text.slice(0, CELL);
}
