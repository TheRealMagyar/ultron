const { Client, Pool } = require('pg');
const net = require('net');
const tls = require('tls');

const TIMEOUT_MS = 8000;
// The parts of the home server keep their data in these: they can be viewed on the database page, but not changed.
const SYSTEM_DATABASES = ['postgres', 'template0', 'template1', 'home_server_web'];
const READ_ONLY = 'Ez rendszer-adatbázis, ezért csak megtekinthető, módosítani nem lehet.';
const READ_ONLY_QUERY = 'Rendszer-adatbázisban csak olvasó lekérdezés futtatható: SELECT, WITH, TABLE, VALUES, SHOW vagy EXPLAIN.';
const READING = ['select', 'with', 'table', 'values', 'show', 'explain'];

const CERTIFICATE_ERRORS = new Set([
  'CERT_CHAIN_TOO_LONG',
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'CERT_REJECTED',
  'CERT_SIGNATURE_FAILURE',
  'CERT_UNTRUSTED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'INVALID_CA',
  'INVALID_PURPOSE',
  'PINNED_CERTIFICATE_MISMATCH',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

let pool = null;
// The database that the database page shows, if it is not the one of the connection.
let browsed = null;

function getPool() {
  return pool;
}

/** The connection of the database page. Everything else in the app stays with the original database. */
function getBrowserPool() {
  return browsed || pool;
}

/** The database of the connection holds the tables of the person, so it is never a system one. */
function isSystem(name) {
  return SYSTEM_DATABASES.includes(name) && name !== pool?.options.database;
}

/** Asked about the pool that will do the work, so switching databases meanwhile cannot mislead it. */
function isReadOnlyPool(item) {
  return item !== pool && SYSTEM_DATABASES.includes(item?.options.database);
}

function firstWord(sql) {
  let rest = sql;
  for (;;) {
    rest = rest.replace(/^[\s(]+/, '');
    if (rest.startsWith('--')) {
      rest = rest.replace(/^[^\r\n]*/, '');
    } else if (rest.startsWith('/*')) {
      let depth = 0;
      let end = 0;
      do {
        const mark = rest.slice(end, end + 2);
        if (!mark) return '';
        if (mark === '/*') depth += 1;
        if (mark === '*/') depth -= 1;
        end += mark === '/*' || mark === '*/' ? 2 : 1;
      } while (depth);
      rest = rest.slice(end);
    } else {
      return (/^[a-z]+/i.exec(rest)?.[0] || '').toLowerCase();
    }
  }
}

/**
 * Runs hand-written SQL without letting it change anything. The extended protocol accepts a single statement,
 * so the text cannot end the read-only transaction and then go on writing.
 */
async function queryReadOnly(from, sql) {
  if (!READING.includes(firstWord(String(sql)))) throw new Error(READ_ONLY_QUERY);
  const client = await from.connect();
  try {
    await client.query('BEGIN READ ONLY');
    return await client.query({ text: String(sql), queryMode: 'extended' });
  } finally {
    // Closing the connection rolls back, and leaves no setting or lock behind.
    client.release(true);
  }
}

/**
 * Switches the database page to another database of the server. With a role, everything made there belongs
 * to that role, so the applications that sign in with it can use it.
 */
async function browse(database, role = null) {
  if (!pool) throw new Error('Nincs aktív adatbázis-kapcsolat.');
  const main = pool;
  let next = null;
  if (database && database !== main.options.database) {
    const { host, port, user, password, ssl } = main.options;
    next = new Pool({
      host,
      port,
      user,
      password,
      ssl,
      database,
      // In this setting a backslash protects the spaces.
      options: isSystem(database)
        ? '-c default_transaction_read_only=on'
        : role ? `-c role=${role.replace(/[\\\s]/g, '\\$&')}` : undefined,
      connectionTimeoutMillis: TIMEOUT_MS,
      // An idle connection would be in the way when the database is deleted or copied.
      idleTimeoutMillis: 5000,
      max: 3,
    });
    next.on('error', () => {});
    try {
      await next.query('SELECT 1');
    } catch (error) {
      await next.end().catch(() => {});
      throw error;
    }
  }
  if (pool !== main) {
    await next?.end().catch(() => {});
    throw new Error('Nincs aktív adatbázis-kapcsolat.');
  }
  const previous = browsed;
  browsed = next;
  await previous?.end().catch(() => {});
}

// The accepted certificate is the only trusted one, and its fingerprint must match too.
// Otherwise the usual check runs: authority, expiry and server name.
function sslOptions(trusted) {
  if (!trusted) return { rejectUnauthorized: true };
  return {
    rejectUnauthorized: true,
    ca: trusted.pem,
    allowPartialTrustChain: true,
    checkServerIdentity: (_host, certificate) => {
      if (certificate.fingerprint256 === trusted.fingerprint) return undefined;
      const error = new Error('A szerver tanúsítványa nem egyezik az elfogadottal.');
      error.code = 'PINNED_CERTIFICATE_MISMATCH';
      return error;
    },
  };
}

// Only fetches the certificate; it sends no user name or password.
function fetchServerCertificate(host, port) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    const fail = (error) => {
      socket.destroy();
      reject(error);
    };

    socket.setTimeout(TIMEOUT_MS, () => fail(new Error('A szerver nem válaszolt időben.')));
    socket.once('error', fail);
    socket.once('connect', () => {
      // The SSLRequest message of PostgreSQL: length (8), then the code of the request (80877103).
      const request = Buffer.alloc(8);
      request.writeInt32BE(8, 0);
      request.writeInt32BE(80877103, 4);
      socket.write(request);
    });
    socket.once('data', (reply) => {
      if (reply.toString('latin1', 0, 1) !== 'S') {
        fail(new Error('A szerver nem támogatja az SSL-t.'));
        return;
      }
      const secure = tls.connect({
        socket,
        servername: net.isIP(host) ? undefined : host,
        rejectUnauthorized: false,
      });
      secure.once('error', fail);
      secure.once('secureConnect', () => {
        const certificate = secure.getPeerX509Certificate();
        secure.destroy();
        if (!certificate) {
          reject(new Error('A szerver nem küldött tanúsítványt.'));
          return;
        }
        resolve({
          fingerprint: certificate.fingerprint256,
          pem: certificate.toString(),
          subject: certificate.subject || '',
          validFrom: new Date(certificate.validFrom).toISOString(),
          validTo: new Date(certificate.validTo).toISOString(),
        });
      });
    });
  });
}

async function explainConnectError(error, { host, port, trusted }) {
  if (error.message === 'The server does not support SSL connections') {
    return new Error('A szerver nem támogatja az SSL-t, ezért nem jött létre kapcsolat. Kapcsold be az SSL-t a szerveren, vagy ha megbízol a hálózatban, vedd ki a pipát az SSL mellől.');
  }
  if (!CERTIFICATE_ERRORS.has(error.code)) return error;

  const certificate = await fetchServerCertificate(host, port);
  const changed = Boolean(trusted) && trusted.fingerprint !== certificate.fingerprint;
  const now = Date.now();
  if (!changed && (now > Date.parse(certificate.validTo) || now < Date.parse(certificate.validFrom))) {
    return new Error('A szerver tanúsítványa lejárt vagy még nem érvényes. Ellenőrizd a gépek óráját, vagy készíts új tanúsítványt a szerveren.');
  }

  const result = new Error(changed
    ? 'A szerver tanúsítványa megváltozott, ezért nem jött létre kapcsolat.'
    : 'A szerver tanúsítványa még nincs elfogadva, ezért nem jött létre kapcsolat.');
  result.certificate = {
    ...certificate,
    host,
    port,
    changed,
    previousFingerprint: changed ? trusted.fingerprint : null,
  };
  return result;
}

async function connect(config, trusted = null) {
  await disconnect();

  const host = config.host || 'localhost';
  const port = Number(config.port) || 5432;

  const nextPool = new Pool({
    host,
    port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl ? sslOptions(trusted) : false,
    connectionTimeoutMillis: TIMEOUT_MS,
    max: 5,
  });

  // A lost idle connection: the pool opens a new one by itself, the app must not stop.
  nextPool.on('error', () => {});

  let client;
  try {
    client = await nextPool.connect();
  } catch (error) {
    await nextPool.end().catch(() => {});
    throw config.ssl ? await explainConnectError(error, { host, port, trusted }) : error;
  }

  try {
    const result = await client.query('SELECT current_database() AS database, current_user AS user, version() AS version');
    pool = nextPool;
    return {
      ok: true,
      database: result.rows[0].database,
      user: result.rows[0].user,
      version: result.rows[0].version,
    };
  } catch (error) {
    await nextPool.end().catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function disconnect() {
  if (!pool) return { ok: true, disconnected: false };
  const closing = [pool, browsed];
  pool = null;
  browsed = null;
  await Promise.all(closing.map((item) => item?.end()));
  return { ok: true, disconnected: true };
}

/** A connection to another database on the same server, using the current login. The caller has to close it. */
async function openDatabase(database) {
  if (!pool) {
    throw new Error('Nincs aktív adatbázis-kapcsolat.');
  }
  const { host, port, user, password, ssl } = pool.options;
  const client = new Client({ host, port, user, password, ssl, database, connectionTimeoutMillis: TIMEOUT_MS });
  client.on('error', () => {});
  try {
    await client.connect();
    return client;
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }
}

/** Works with another database on the same server, using the current login. */
async function withDatabase(database, work) {
  const client = await openDatabase(database);
  try {
    return await work(client);
  } finally {
    await client.end().catch(() => {});
  }
}

async function query(sql, params = []) {
  if (!pool) {
    throw new Error('Nincs aktív adatbázis-kapcsolat.');
  }

  const started = Date.now();
  const target = getBrowserPool();
  const result = isReadOnlyPool(target) ? await queryReadOnly(target, sql) : await target.query(sql, params);
  return {
    ok: true,
    command: result.command,
    rowCount: result.rowCount,
    fields: (result.fields || []).map((field) => ({
      name: field.name,
      dataTypeID: field.dataTypeID,
    })),
    rows: result.rows,
    durationMs: Date.now() - started,
  };
}

async function listTables() {
  if (!pool) {
    throw new Error('Nincs aktív adatbázis-kapcsolat.');
  }

  const result = await getBrowserPool().query(`
    SELECT table_schema, table_name
    FROM information_schema.tables
    WHERE table_type = 'BASE TABLE'
      AND table_schema NOT IN ('pg_catalog', 'information_schema')
    ORDER BY table_schema, table_name
  `);

  return {
    ok: true,
    tables: result.rows,
  };
}

module.exports = {
  READ_ONLY,
  isSystem,
  isReadOnlyPool,
  getPool,
  getBrowserPool,
  browse,
  connect,
  disconnect,
  query,
  openDatabase,
  withDatabase,
  listTables,
};
