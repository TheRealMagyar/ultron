const { ipcMain } = require('electron');
const qrcode = require('qrcode-generator');
const connections = require('./connections');
const gateway = require('./gateway');

const ISSUER = 'Home Server';

function cleanCode(code) {
  const digits = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(digits)) throw new Error('A kód hat számjegyből áll.');
  return digits;
}

function createQr(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_row, y) => Array.from({ length: size }, (_cell, x) => qr.isDark(y, x)));
}

async function signIn(service, { code, remember }) {
  const { session } = await gateway.ask(connections.getGateway(), service, {
    code: cleanCode(code),
    remember: Boolean(remember),
  });
  connections.saveSession(session, remember);
}

async function setup() {
  const target = connections.getGateway();
  const { secret } = await gateway.ask(target, 'two-factor-setup');
  const label = encodeURIComponent(`${ISSUER}:${target.host}`);
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}`;
  return { key: secret.match(/.{1,4}/g).join(' '), qr: createQr(uri) };
}

async function disable({ code }) {
  await gateway.ask(connections.getGateway(), 'two-factor-disable', { code: cleanCode(code) });
  connections.saveSession(null);
}

function handle(channel, action) {
  ipcMain.handle(channel, async (_event, argument) => {
    try {
      return { ok: true, ...await action(argument) };
    } catch (error) {
      return { ok: false, message: error?.message || String(error) };
    }
  });
}

function register() {
  handle('twoFactor:login', (answer) => signIn('two-factor-login', answer));
  handle('twoFactor:setup', setup);
  handle('twoFactor:enable', (answer) => signIn('two-factor-enable', answer));
  handle('twoFactor:disable', disable);
}

module.exports = { register };
