// Databases for other applications: each has its own user, and can get its own address on the domain.
const net = require('net');
const { ipcMain, clipboard } = require('electron');
const { escapeIdentifier, escapeLiteral } = require('pg');
const connections = require('./connections');
const db = require('./db');
const gateway = require('./gateway');

const POSTGRES_PORT = 5432;
const PROBE_MS = 1500;
const NAME = /^[a-z][a-z0-9_]{0,62}$/;
// An address on the internet has no other protection, so an easy password is refused.
const MIN_PASSWORD = 20;
const MIN_DIFFERENT = 10;
const CONNECTION_LIMIT = 50;

const ERRORS = {
  '3D000': 'Ez az adatbázis már nem létezik.',
  42501: 'Ehhez az adatbázis felhasználójának nincs joga.',
  '42P04': 'Ilyen nevű adatbázis már van.',
  42710: 'Ilyen nevű felhasználó már van. Válassz másik nevet.',
  '55006': 'Az adatbázist most más használja. Próbáld újra kicsit később.',
};

function mainPool() {
  const pool = db.getPool();
  if (!pool) throw new Error('Nincs aktív adatbázis-kapcsolat.');
  return pool;
}

/** Asks the gateway, or gives null if the app is not connected through a gateway that knows this. */
async function askGateway(service, details) {
  if (connections.getSettings().mode !== 'token') return null;
  try {
    return await gateway.ask(connections.getGateway(), service, details);
  } catch (error) {
    if (error.reply === 'unknown') return null;
    throw error;
  }
}

function checkName(value, empty, wrong) {
  const name = String(value || '').trim();
  if (!name) throw new Error(empty);
  if (!NAME.test(name) || name.startsWith('pg_')) throw new Error(wrong);
  return name;
}

function checkPassword(value) {
  const password = String(value || '');
  if (password.length < MIN_PASSWORD || new Set(password).size < MIN_DIFFERENT) {
    throw new Error('A jelszó legalább 20 karakter legyen, és legalább 10 különböző karakter legyen benne. A frissítés gomb készít egy megfelelőt.');
  }
  if (!/^[\x21-\x7e]+$/.test(password)) throw new Error('A jelszóban csak ékezet nélküli betű, szám és írásjel lehet, szóköz nem.');
  return password;
}

function canReach(host) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: POSTGRES_PORT });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(PROBE_MS, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

/** Where the applications find the server on the home network, or null if the database is closed there. */
async function homeAddress() {
  const { mode, host, port } = connections.getSettings();
  if (mode !== 'token') {
    const { options } = mainPool();
    return { host: options.host, port: options.port };
  }
  if (port === 443 || !(await canReach(host))) return null;
  return { host, port: POSTGRES_PORT };
}

async function readAll() {
  const pool = mainPool();
  const { rows } = await pool.query(`
    SELECT d.datname AS name, r.rolname AS owner, pg_database_size(d.oid)::float8 AS bytes,
           NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb) AND r.rolcanlogin AS separate
      FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba
     WHERE d.datallowconn AND NOT d.datistemplate AND has_database_privilege(d.oid, 'CONNECT')
     ORDER BY d.datname <> current_database(), d.datname`);
  return rows.map(({ separate, ...item }) => ({
    ...item,
    main: item.name === pool.options.database,
    // Can be viewed, but not changed.
    system: db.isSystem(item.name),
    // Only a database that was made for an application can be changed or deleted here.
    managed: separate && item.name !== pool.options.database && !db.isSystem(item.name),
  }));
}

async function findManaged(name) {
  const found = (await readAll()).find((item) => item.name === name);
  if (!found) throw new Error(ERRORS['3D000']);
  if (found.system) throw new Error(db.READ_ONLY);
  if (!found.managed) throw new Error('Ezt az adatbázist itt nem lehet módosítani.');
  return found;
}

async function list() {
  let gate = null;
  let gateError = '';
  const [items, home] = await Promise.all([
    readAll(),
    homeAddress(),
    // Without the addresses the databases are still usable.
    askGateway('database-addresses').then((reply) => { gate = reply; }, (error) => { gateError = error.message; }),
  ]);
  return {
    databases: items.map((item) => ({
      ...item,
      address: gate?.addresses.find((entry) => entry.database === item.name)?.address || '',
    })),
    home,
    domain: gate?.domain || '',
    gateError,
  };
}

async function open({ name }) {
  const found = (await readAll()).find((item) => item.name === name);
  if (!found) throw new Error(ERRORS['3D000']);
  await db.browse(name, found.managed ? found.owner : null);
  return {};
}

async function setGatewayAddress(address, database, user) {
  const reply = await askGateway('database-address-set', { address, database, user });
  if (!reply && address) throw new Error('A szerveren futó átjárót frissíteni kell, mielőtt az adatbázisok saját címet kaphatnak.');
}

async function create({ name, user, password, address }) {
  const database = checkName(
    name,
    'Adj nevet az adatbázisnak.',
    'Az adatbázis neve kisbetűvel kezdődjön, és csak ékezet nélküli kisbetű, szám és aláhúzás legyen benne.',
  );
  const owner = checkName(
    user,
    'Adj nevet a felhasználónak.',
    'A felhasználó neve kisbetűvel kezdődjön, és csak ékezet nélküli kisbetű, szám és aláhúzás legyen benne.',
  );
  if (db.isSystem(database)) throw new Error('Ezt a nevet a szerver használja. Válassz másikat.');
  const secret = checkPassword(password);
  const pool = mainPool();
  const undo = [];
  try {
    await pool.query(`CREATE ROLE ${escapeIdentifier(owner)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION
      CONNECTION LIMIT ${CONNECTION_LIMIT} PASSWORD ${escapeLiteral(secret)}`);
    undo.unshift(`DROP ROLE ${escapeIdentifier(owner)}`);
    await pool.query(`CREATE DATABASE ${escapeIdentifier(database)} OWNER ${escapeIdentifier(owner)}`);
    undo.unshift(`DROP DATABASE ${escapeIdentifier(database)}`);
    // By default every user of the server could connect to it.
    await pool.query(`REVOKE CONNECT, TEMPORARY ON DATABASE ${escapeIdentifier(database)} FROM PUBLIC`);
    if (address) await setGatewayAddress(address, database, owner);
  } catch (error) {
    for (const step of undo) await pool.query(step).catch(() => {});
    throw error;
  }
  return { name: database };
}

async function setPassword({ name, password }) {
  const { owner } = await findManaged(name);
  await mainPool().query(`ALTER ROLE ${escapeIdentifier(owner)} PASSWORD ${escapeLiteral(checkPassword(password))}`);
  return {};
}

async function setAddress({ name, address }) {
  const { owner } = await findManaged(name);
  await setGatewayAddress(address || null, name, owner);
  return {};
}

async function remove({ name }) {
  const { owner } = await findManaged(name);
  const pool = mainPool();
  await db.browse(null);
  // First the address, so that it can never lead to a later database with the same name.
  await setGatewayAddress(null, name, owner);
  await pool.query(`DROP DATABASE ${escapeIdentifier(name)} WITH (FORCE)`);
  // The user stays if it still has something in another database.
  await pool.query(`DROP ROLE ${escapeIdentifier(owner)}`).catch(() => {});
  return {};
}

function copy({ text }) {
  clipboard.writeText(String(text));
  return {};
}

const HANDLERS = { list, open, create, setPassword, setAddress, remove, copy };

function register() {
  for (const [name, handler] of Object.entries(HANDLERS)) {
    ipcMain.handle(`databases:${name}`, async (_event, request) => {
      try {
        return { ok: true, ...(await handler(request)) };
      } catch (error) {
        return { ok: false, message: ERRORS[error?.code] || error?.message || String(error) };
      }
    });
  }
}

module.exports = { register };
