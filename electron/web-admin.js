// A weboldal (web/) admin fiókja. A weboldal felhasználói ugyanabban a PostgreSQL-ben, külön
// adatbázisban vannak, így a meglévő kapcsolaton elérhetők. A jelszó ezt a gépet csak ujjlenyomatként hagyja el.
const { randomBytes, scrypt } = require('crypto');
const { promisify } = require('util');
const { ipcMain } = require('electron');
const db = require('./db');

const DATABASE = 'home_server_web';
// Ugyanezekkel ellenőriz a weboldal, lásd web/lib/crypto.ts.
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

// Az alapértelmezett admin az elsőként létrehozott, nem letiltott admin.
const DEFAULT_ADMIN = `
  SELECT u.id, u.username FROM users u JOIN ranks r ON r.id = u.rank_id
  WHERE r.admin ORDER BY u.disabled, u.id LIMIT 1`;

const ERRORS = {
  '3D000': 'A weboldal még nincs telepítve a szerverre.',
  '42P01': 'A weboldal még nincs telepítve a szerverre.',
  23505: 'Ez a felhasználónév már foglalt.',
};

// Ugyanazok a szabályok, mint a weboldalon, lásd web/lib/validate.ts.
function checkUsername(value) {
  const name = String(value || '').normalize('NFC').trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{2,31}$/u.test(name)) {
    throw new Error('A felhasználónév 3–32 karakter: betű, szám, pont, kötőjel vagy aláhúzás, betűvel vagy számmal kezdve.');
  }
  return name;
}

function checkPassword(password, username) {
  if (password.length < 10) throw new Error('A jelszó legalább 10 karakter legyen.');
  if (password.length > 200) throw new Error('A jelszó legfeljebb 200 karakter lehet.');
  if (password.toLowerCase().includes(username.toLowerCase())) throw new Error('A jelszóban ne legyen benne a felhasználónév.');
  if (new Set(password).size < 5) throw new Error('Ez a jelszó túl könnyen kitalálható.');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await promisify(scrypt)(password.normalize('NFC'), salt, KEY_LENGTH, COST);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function get() {
  const username = await db.withDatabase(DATABASE, async (client) => (
    (await client.query(DEFAULT_ADMIN)).rows[0]?.username
  ));
  return { username: username || '' };
}

async function save(values) {
  const username = checkUsername(values.username);
  const password = String(values.password || '');
  if (password !== String(values.again || '')) throw new Error('A két jelszó nem egyezik.');
  if (password) checkPassword(password, username);
  const passwordHash = password ? await hashPassword(password) : null;

  const created = await db.withDatabase(DATABASE, async (client) => {
    await client.query('BEGIN');
    // Ugyanezt zárolja a weboldal az első admin regisztrációjánál, így nem lehet belőle kettő.
    const { rows: [rank] } = await client.query('SELECT id FROM ranks WHERE admin ORDER BY id LIMIT 1 FOR UPDATE');
    if (!rank) throw new Error('A weboldalon nincs admin rang.');
    const { rows: [admin] } = await client.query(DEFAULT_ADMIN);
    if (!admin) {
      if (!passwordHash) throw new Error('Adj meg egy jelszót is.');
      await client.query(
        'INSERT INTO users (username, password_hash, rank_id) VALUES ($1, $2, $3)',
        [username, passwordHash, rank.id],
      );
    } else {
      await client.query('UPDATE users SET username = $1, disabled = false WHERE id = $2', [username, admin.id]);
      if (passwordHash) {
        await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, admin.id]);
        await client.query('DELETE FROM sessions WHERE user_id = $1', [admin.id]);
        await client.query('DELETE FROM resets WHERE user_id = $1', [admin.id]);
      }
    }
    // Lezárás COMMIT nélkül: hibánál a PostgreSQL mindent visszavon.
    await client.query('COMMIT');
    return !admin;
  });
  return { username, created, passwordChanged: Boolean(password) };
}

function handle(channel, action) {
  ipcMain.handle(channel, async (_event, argument) => {
    try {
      return { ok: true, ...await action(argument) };
    } catch (error) {
      return { ok: false, message: ERRORS[error?.code] || error?.message || String(error) };
    }
  });
}

function register() {
  handle('webAdmin:get', get);
  handle('webAdmin:save', save);
}

module.exports = { register };
