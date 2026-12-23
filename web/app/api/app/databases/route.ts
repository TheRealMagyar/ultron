import { record } from '@/lib/activity';
import { forProtectedAdmin, readBody, refuse, reply } from '@/lib/app-api';
import { changeRow, isOwnSchema, listDatabases, listTables, readPage, readRow, runQuery, type RowKey, type Table } from '@/lib/databases';

// The databases for the phone app: looking at tables, changing single rows, and queries that only read.
const MAX_BODY = 1024 ** 2;
const isName = (value: unknown): value is string => typeof value === 'string' && value !== '' && value.length <= 100 && !value.includes('\0');
const tableOf = ({ schema, table }: Record<string, unknown>): Table | null => (
  isName(schema) && isOwnSchema(schema) && isName(table) ? { schema, name: table } : null
);

function keyOf(value: unknown): RowKey | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [table, place, version] = value as unknown[];
  const isKey = /^\d{1,10}$/.test(String(table)) && /^\(\d{1,10},\d{1,5}\)$/.test(String(place)) && /^\d{1,10}$/.test(String(version));
  return isKey ? value.map(String) as RowKey : null;
}

function cellsOf(value: unknown): Record<string, string | null> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const cells = Object.entries(value);
  return cells.every(([name, cell]) => isName(name) && (cell === null || typeof cell === 'string')) ? value as Record<string, string | null> : null;
}

/** The databases, the tables of one, or a page of a table. */
export const GET = (request: Request) => forProtectedAdmin(async () => {
  const values = Object.fromEntries(new URL(request.url).searchParams);
  if (!isName(values.database)) return reply({ databases: await listDatabases() });
  const table = tableOf(values);
  if (!table && values.table) return refuse(404, 'missing');
  if (!table) return reply({ tables: await listTables(values.database) });
  const from = /^\d{1,9}$/.test(values.from ?? '') ? Number(values.from) : 0;
  return reply(await readPage(values.database, table, { search: (values.q ?? '').slice(0, 200), from }));
});

/** { database, sql }, or { database, schema, table, act, key, cells }. */
export const POST = (request: Request) => forProtectedAdmin(async (user) => {
  const { database, sql, act, key: givenKey, cells: givenCells, ...place } = await readBody(request, MAX_BODY);
  if (!isName(database)) return refuse(400, 'unknown');
  if (typeof sql === 'string') return reply(await runQuery(database, sql.slice(0, 100_000)));
  const table = tableOf(place);
  const key = keyOf(givenKey);
  const cells = cellsOf(givenCells);
  if (!table) return refuse(400, 'unknown');
  if (act === 'read') return reply(await readRow(database, table, key));

  const target = `${database}: ${table.schema}.${table.name}`;
  if (act === 'insert' && cells) {
    await changeRow(database, table, { insert: cells });
    await record('database.inserted', { user, target });
  } else if (act === 'update' && cells && key) {
    await changeRow(database, table, { update: cells, key });
    await record('database.updated', { user, target });
  } else if (act === 'delete' && key) {
    await changeRow(database, table, { remove: true, key });
    await record('database.deleted', { user, target });
  } else return refuse(400, 'unknown');
  return reply({});
});
