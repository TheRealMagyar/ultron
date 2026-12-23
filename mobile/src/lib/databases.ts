import { call } from './api';

// Looking into the databases of the server and changing single rows. The website opens this only with two-factor sign-in.
export type Database = { name: string; bytes: number };
export type Table = { schema: string; name: string; rows: number; bytes: number };
export type Column = {
  name: string; type: string; required: boolean; hasDefault: boolean; readonly: boolean; primaryKey: boolean; options: string[] | null;
};
export type Cell = string | null;
export type RowKey = [string, string, string];
export type TableRow = { key: RowKey; values: Cell[] };
export type TablePage = { columns: Column[]; total: number; hasMore: boolean; rows: TableRow[] };
export type Found = { columns: string[]; rows: Cell[][]; hasMore: boolean };
export type Place = { database: string; schema: string; table: string };

const PATH = '/api/app/databases';
export const listDatabases = () => call<{ databases: Database[] }>('GET', PATH);
export const listTables = (database: string) => call<{ tables: Table[] }>('GET', PATH, { database });
export const readPage = (place: Place, q: string, from = 0) => call<TablePage>('GET', PATH, { ...place, q, from });
export const readRow = (place: Place, key: RowKey | null) => (
  call<{ columns: Column[]; values: Cell[] }>('POST', PATH, {}, { ...place, act: 'read', key })
);
export const insertRow = (place: Place, cells: Record<string, Cell>) => call('POST', PATH, {}, { ...place, act: 'insert', cells });
export const updateRow = (place: Place, key: RowKey, cells: Record<string, Cell>) => call('POST', PATH, {}, { ...place, act: 'update', key, cells });
export const deleteRow = (place: Place, key: RowKey) => call('POST', PATH, {}, { ...place, act: 'delete', key });
export const runQuery = (database: string, sql: string) => call<Found>('POST', PATH, {}, { database, sql });

export const keyOfTable = ({ database, schema, table }: Place) => `table ${database}/${schema}/${table}`;
