const { ipcMain } = require('electron');
const { escapeIdentifier, escapeLiteral } = require('pg');
const db = require('./db');

const PAGE_SIZE = 100;
const CELL_LENGTH = 300;
const COUNT_LIMIT = 100000;
const OVERVIEW_COUNT_LIMIT = 1000;
const STATEMENT_TIMEOUT_MS = 20000;
const LOCK_TIMEOUT_MS = 5000;
const NAME_BYTES = 63;

// The types offered in the form. "auto" is a default value that the server fills in.
const TYPES = {
  text: { sql: 'text' },
  integer: { sql: 'bigint' },
  decimal: { sql: 'numeric' },
  boolean: { sql: 'boolean' },
  date: { sql: 'date', auto: 'CURRENT_DATE' },
  datetime: { sql: 'timestamp with time zone', auto: 'now()' },
  time: { sql: 'time without time zone' },
  json: { sql: 'jsonb' },
  uuid: { sql: 'uuid', auto: 'gen_random_uuid()' },
};

const CHANGED_ROW = 'Ez a sor közben megváltozott vagy törölték. Frissítsd a listát, és próbáld újra.';

const ERRORS = {
  22001: () => 'Az egyik érték túl hosszú ehhez az oszlophoz.',
  22003: () => 'Az egyik szám túl nagy vagy túl kicsi ehhez az oszlophoz.',
  22007: (error) => `Az egyik dátum vagy idő nem értelmezhető. ${error.message}`,
  22008: (error) => `Az egyik dátum vagy idő nem értelmezhető. ${error.message}`,
  '22P02': (error) => `Az egyik érték nem illik az oszlop típusához. ${error.message}`,
  23502: (error) => (error.routine === 'ATRewriteTable'
    ? 'A táblában már vannak sorok, ezért a kötelező oszlophoz alapérték is kell.'
    : `Ezt az oszlopot kötelező kitölteni: ${error.column}`),
  23503: (error) => `Egy másik tábla kapcsolata nem engedi ezt a módosítást. ${error.detail || error.message}`,
  23505: (error) => `Ilyen értékű sor már van, és itt nem lehet kettő. ${error.detail || error.message}`,
  23514: (error) => `Az érték nem felel meg a tábla szabályának: ${error.constraint}`,
  '2BP01': (error) => `Nem törölhető, mert más is használja. ${error.detail || error.message}`,
  42501: () => 'Ehhez az adatbázis felhasználójának nincs joga.',
  42804: () => 'A két oszlop típusa nem egyezik, ezért nem köthetők össze.',
  42830: () => 'A másik tábla oszlopában ismétlődhetnek értékek, ezért nem lehet hozzá kötni.',
  42701: () => 'Két oszlopnak nem lehet ugyanaz a neve.',
  '42P01': () => 'Ez a tábla már nem létezik. Frissítsd a táblák listáját.',
  '42P07': () => 'Ilyen nevű tábla már van.',
  '55P03': () => 'A táblát most más használja. Próbáld újra kicsit később.',
  57014: () => 'A művelet túl sokáig tartott, ezért leállt.',
};

function friendlyError(error) {
  const explain = ERRORS[error?.code];
  return explain ? explain(error) : error?.message || String(error);
}

// An explanation is added to the error of a hand-written query, the original message stays.
const QUERY_ERRORS = {
  42601: 'Hibás az SQL írásmódja.',
  42703: 'Nincs ilyen oszlop.',
  '42P01': 'Nincs ilyen tábla.',
};

function explainQueryError(error) {
  const explanation = QUERY_ERRORS[error?.code];
  return explanation ? new Error(`${explanation}\n${error.message}`) : error;
}

// One transaction: nothing is left half done after an error. Times come and go in the time zone of this machine.
async function transaction(work, { reads = false } = {}) {
  const pool = db.getBrowserPool();
  if (!pool) throw new Error('Nincs aktív adatbázis-kapcsolat.');
  const readOnly = db.isReadOnlyPool(pool);
  if (readOnly && !reads) throw new Error(db.READ_ONLY);
  const client = await pool.connect();
  let broken = null;
  try {
    await client.query(readOnly ? 'BEGIN READ ONLY' : 'BEGIN');
    await client.query(
      `SELECT set_config('TimeZone', $1, true), set_config('DateStyle', 'ISO', true),
              set_config('statement_timeout', $2, true), set_config('lock_timeout', $3, true)`,
      [Intl.DateTimeFormat().resolvedOptions().timeZone, String(STATEMENT_TIMEOUT_MS), String(LOCK_TIMEOUT_MS)],
    );
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError) => { broken = rollbackError; });
    throw error;
  } finally {
    client.release(broken);
  }
}

function tableSql({ schema, name }) {
  return `${escapeIdentifier(schema)}.${escapeIdentifier(name)}`;
}

function checkedName(value) {
  const name = String(value ?? '').trim();
  if (!name) throw new Error('A név nem lehet üres.');
  if (name.includes('\0') || Buffer.byteLength(name) > NAME_BYTES) throw new Error('Ez a név túl hosszú.');
  return name;
}

function columnSql(column) {
  const type = Object.hasOwn(TYPES, column.type) ? TYPES[column.type] : null;
  if (!type) throw new Error('Ismeretlen oszloptípus.');
  const parts = [escapeIdentifier(checkedName(column.name)), type.sql];
  if (column.auto) {
    if (!type.auto) throw new Error('Ennél a típusnál nincs automatikus érték.');
    parts.push(`DEFAULT ${type.auto}`);
  } else if (column.default) {
    parts.push(`DEFAULT ${escapeLiteral(String(column.default))}::${type.sql}`);
  }
  if (column.required) parts.push('NOT NULL');
  return parts.join(' ');
}

async function readColumns(client, { schema, name }) {
  const { rows } = await client.query(`
    SELECT a.attname AS name,
           format_type(a.atttypid, a.atttypmod) AS type,
           a.attnotnull AS required,
           pg_get_expr(d.adbin, d.adrelid) AS "default",
           a.attidentity <> '' AS identity,
           a.attgenerated <> '' OR a.attidentity = 'a' AS readonly,
           COALESCE(a.attnum = ANY (i.indkey), false) AS "primaryKey",
           t.typcategory = 'S' AS textual,
           (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder)
              FROM pg_enum e WHERE e.enumtypid = a.atttypid) AS options,
           EXISTS (SELECT 1 FROM pg_opclass o JOIN pg_am m ON m.oid = o.opcmethod
                    WHERE m.amname = 'btree' AND o.opcdefault
                      AND (o.opcintype = a.atttypid OR o.opcintype = t.typbasetype))
             OR t.typcategory IN ('S', 'E', 'A') AS sortable
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_type t ON t.oid = a.atttypid
      LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
      LEFT JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary
     WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind IN ('r', 'p')
       AND a.attnum > 0 AND NOT a.attisdropped
     ORDER BY a.attnum`, [schema, name]);
  if (!rows.length) {
    const exists = await client.query(
      'SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2',
      [schema, name],
    );
    if (!exists.rowCount) throw new Error(ERRORS['42P01']());
  }
  return rows.map((column) => ({ ...column, binary: column.type === 'bytea' }));
}

// The place and the version of a row identify it together, even in a table without a primary key.
const ROW_KEY = 'tableoid::text, ctid::text, xmin::text';

function rowCondition(firstParameter) {
  return `tableoid = $${firstParameter}::oid AND ctid = $${firstParameter + 1}::tid AND xmin::text = $${firstParameter + 2}`;
}

function valueSql(column) {
  const name = escapeIdentifier(column.name);
  return column.binary ? `octet_length(${name})::text` : `${name}::text`;
}

function overview() {
  return transaction(async (client) => {
    const { rows } = await client.query(`
      SELECT n.nspname AS schema, c.relname AS name, c.reltuples::float8 AS estimate,
             pg_total_relation_size(c.oid)::float8 AS bytes,
             has_table_privilege(c.oid, 'SELECT') AS readable,
             (SELECT count(*)::int FROM pg_attribute a
               WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS columns
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p') AND n.nspname <> 'information_schema' AND n.nspname !~ '^pg_'
       ORDER BY n.nspname, c.relname`);
    const readable = rows.filter((table) => table.readable);
    // The estimate is inaccurate for new or small tables, so the first thousand rows are counted.
    if (readable.length) {
      const counts = await client.query({
        rowMode: 'array',
        text: `SELECT ${readable.map((table) => (
          `(SELECT count(*)::int FROM (SELECT 1 FROM ${tableSql(table)} LIMIT ${OVERVIEW_COUNT_LIMIT + 1}) s)`
        )).join(', ')}`,
      });
      readable.forEach((table, index) => { table.count = counts.rows[0][index]; });
    }
    return {
      tables: rows.map(({ schema, name, estimate, bytes, columns, count }) => {
        const many = count > OVERVIEW_COUNT_LIMIT;
        return {
          schema,
          name,
          bytes,
          columns,
          rows: many ? Math.max(OVERVIEW_COUNT_LIMIT, Math.round(estimate)) : count ?? null,
          approximate: many,
        };
      }),
    };
  }, { reads: true });
}

function readPage({ table, search, sort, offset }) {
  return transaction(async (client) => {
    const columns = await readColumns(client, table);
    const params = [];
    let where = '';
    const searched = columns.filter((column) => !column.binary);
    if (search && searched.length) {
      params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
      where = `WHERE ${searched.map((column) => `${escapeIdentifier(column.name)}::text ILIKE $1`).join(' OR ')}`;
    }

    const order = columns.filter((column) => column.primaryKey).map((column) => escapeIdentifier(column.name));
    if (!order.length) order.push('tableoid', 'ctid');
    const sorted = columns.find((column) => column.name === sort?.column && column.sortable);
    if (sorted) order.unshift(`${escapeIdentifier(sorted.name)} ${sort.descending ? 'DESC' : 'ASC'} NULLS LAST`);

    const count = await client.query(
      `SELECT count(*)::int AS count FROM (SELECT 1 FROM ${tableSql(table)} ${where} LIMIT ${COUNT_LIMIT + 1}) s`,
      params,
    );
    const total = count.rows[0].count;
    // After a deletion the last page can become empty, then the one before it is shown.
    const lastOffset = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1) * PAGE_SIZE;
    const wanted = Math.max(0, Math.trunc(Number(offset)) || 0);
    const start = total > COUNT_LIMIT ? wanted : Math.min(wanted, lastOffset);
    const { rows } = await client.query({
      rowMode: 'array',
      text: `SELECT ${[ROW_KEY, ...columns.map((column) => `left(${valueSql(column)}, ${CELL_LENGTH + 1})`)].join(', ')}
               FROM ${tableSql(table)} ${where}
              ORDER BY ${order.join(', ')} LIMIT ${PAGE_SIZE} OFFSET ${start}`,
      values: params,
    });
    return {
      columns,
      offset: start,
      pageSize: PAGE_SIZE,
      total: Math.min(total, COUNT_LIMIT),
      more: total > COUNT_LIMIT,
      rows: rows.map((row) => ({
        key: row.slice(0, 3),
        values: row.slice(3).map((value) => (value?.length > CELL_LENGTH ? `${value.slice(0, CELL_LENGTH)}…` : value)),
      })),
    };
  }, { reads: true });
}

function readColumnsOf({ table }) {
  return transaction(async (client) => ({ columns: await readColumns(client, table) }), { reads: true });
}

// Editing needs the whole, fresh row, because the list shows only the beginning of long values.
function readRow({ table, key }) {
  return transaction(async (client) => {
    const columns = await readColumns(client, table);
    const { rows } = await client.query({
      rowMode: 'array',
      text: `SELECT ${columns.map(valueSql).join(', ')} FROM ${tableSql(table)} WHERE ${rowCondition(1)}`,
      values: key,
    });
    if (rows.length !== 1) throw new Error(CHANGED_ROW);
    return { columns, values: rows[0] };
  }, { reads: true });
}

function insertRow({ table, values }) {
  return transaction(async (client) => {
    const names = Object.keys(values);
    const target = names.length
      ? `(${names.map(escapeIdentifier).join(', ')}) VALUES (${names.map((_, index) => `$${index + 1}`).join(', ')})`
      : 'DEFAULT VALUES';
    await client.query(`INSERT INTO ${tableSql(table)} ${target}`, Object.values(values));
    return {};
  });
}

function updateRow({ table, key, values }) {
  return transaction(async (client) => {
    const names = Object.keys(values);
    if (!names.length) return {};
    const changes = names.map((name, index) => `${escapeIdentifier(name)} = $${index + 4}`);
    const result = await client.query(
      `UPDATE ${tableSql(table)} SET ${changes.join(', ')} WHERE ${rowCondition(1)}`,
      [...key, ...Object.values(values)],
    );
    if (result.rowCount !== 1) throw new Error(CHANGED_ROW);
    return {};
  });
}

function deleteRow({ table, key }) {
  return transaction(async (client) => {
    const result = await client.query(`DELETE FROM ${tableSql(table)} WHERE ${rowCondition(1)}`, key);
    if (result.rowCount !== 1) throw new Error(CHANGED_ROW);
    return {};
  });
}

function createTable({ name, withId, columns }) {
  const table = { schema: 'public', name: checkedName(name) };
  const parts = columns.map(columnSql);
  if (withId) parts.unshift('"id" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY');
  if (!parts.length) throw new Error('Legalább egy oszlop kell.');
  return transaction(async (client) => {
    await client.query(`CREATE TABLE ${tableSql(table)} (${parts.join(', ')})`);
    return { table };
  });
}

// Links between tables. A column can point only to a column whose values are unique.

const ON_DELETE = { restrict: 'NO ACTION', empty: 'SET NULL', cascade: 'CASCADE' };

function readLinks({ table }) {
  return transaction(async (client) => {
    const { rows } = await client.query(`
      SELECT c.conname AS name, c.confdeltype AS "onDelete",
             fn.nspname AS "fromSchema", f.relname AS "fromTable",
             tn.nspname AS "toSchema", t.relname AS "toTable",
             (SELECT array_agg(a.attname::text ORDER BY k.n) FROM unnest(c.conkey) WITH ORDINALITY k(num, n)
                JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.num) AS "fromColumns",
             (SELECT array_agg(a.attname::text ORDER BY k.n) FROM unnest(c.confkey) WITH ORDINALITY k(num, n)
                JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.num) AS "toColumns"
        FROM pg_constraint c
        JOIN pg_class f ON f.oid = c.conrelid JOIN pg_namespace fn ON fn.oid = f.relnamespace
        JOIN pg_class t ON t.oid = c.confrelid JOIN pg_namespace tn ON tn.oid = t.relnamespace
       WHERE c.contype = 'f' AND c.conparentid = 0
         AND ((fn.nspname = $1 AND f.relname = $2) OR (tn.nspname = $1 AND t.relname = $2))
       ORDER BY f.relname, c.conname`, [table.schema, table.name]);
    return { links: rows };
  }, { reads: true });
}

/** The columns that a link can point to: the ones with a primary key or a unique index of their own. */
function linkTargets() {
  return transaction(async (client) => {
    const { rows } = await client.query(`
      SELECT n.nspname AS schema, c.relname AS name, a.attname AS column,
             format_type(a.atttypid, a.atttypmod) AS type, bool_or(i.indisprimary) AS "primaryKey"
        FROM pg_index i
        JOIN pg_class c ON c.oid = i.indrelid AND c.relkind IN ('r', 'p')
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = i.indkey[0]
       WHERE i.indisunique AND i.indisvalid AND i.indimmediate AND i.indnkeyatts = 1
         AND i.indpred IS NULL AND i.indexprs IS NULL
         AND n.nspname <> 'information_schema' AND n.nspname !~ '^pg_'
       GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 5 DESC, 3`);
    return { targets: rows };
  }, { reads: true });
}

function addLink({ table, column, newColumn, target, onDelete }) {
  if (!Object.hasOwn(ON_DELETE, onDelete)) throw new Error('Ismeretlen beállítás.');
  return transaction(async (client) => {
    const name = newColumn ? checkedName(newColumn) : column;
    if (newColumn) {
      const other = (await readColumns(client, target)).find((item) => item.name === target.column);
      if (!other) throw new Error('A másik tábla közben megváltozott. Próbáld újra.');
      // The type comes from the catalog of the server, so it is already in SQL form.
      await client.query(`ALTER TABLE ${tableSql(table)} ADD COLUMN ${escapeIdentifier(name)} ${other.type}`);
    }
    await client.query(`ALTER TABLE ${tableSql(table)} ADD FOREIGN KEY (${escapeIdentifier(name)})
      REFERENCES ${tableSql(target)} (${escapeIdentifier(target.column)}) ON DELETE ${ON_DELETE[onDelete]}`);
    return {};
  });
}

function alterTable(table, change) {
  return transaction(async (client) => {
    await client.query(`ALTER TABLE ${tableSql(table)} ${change}`);
    return {};
  });
}

const HANDLERS = {
  overview,
  readPage,
  readColumns: readColumnsOf,
  readRow,
  insertRow,
  updateRow,
  deleteRow,
  createTable,
  renameTable: ({ table, name }) => alterTable(table, `RENAME TO ${escapeIdentifier(checkedName(name))}`),
  addColumn: ({ table, column }) => alterTable(table, `ADD COLUMN ${columnSql(column)}`),
  renameColumn: ({ table, column, name }) => alterTable(
    table,
    `RENAME COLUMN ${escapeIdentifier(column)} TO ${escapeIdentifier(checkedName(name))}`,
  ),
  readLinks,
  linkTargets,
  addLink,
  removeLink: ({ table, name }) => alterTable(table, `DROP CONSTRAINT ${escapeIdentifier(name)}`),
  // Without CASCADE: the server does not let you delete what something else depends on.
  dropColumn: ({ table, column }) => alterTable(table, `DROP COLUMN ${escapeIdentifier(column)}`),
  dropTable: ({ table }) => transaction(async (client) => {
    await client.query(`DROP TABLE ${tableSql(table)}`);
    return {};
  }),
};

function register() {
  for (const [name, handler] of Object.entries(HANDLERS)) {
    ipcMain.handle(`dbBrowser:${name}`, async (_event, request) => {
      try {
        return { ok: true, ...(await handler(request)) };
      } catch (error) {
        return { ok: false, message: friendlyError(error) };
      }
    });
  }
}

module.exports = { register, explainQueryError, HANDLERS };
