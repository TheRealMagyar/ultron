const net = require('net');
const tls = require('tls');
const { pipeline } = require('stream');
const cloudflare = require('./cloudflare');

const DEFAULT_PORT = 8443;
const TIMEOUT_MS = 10000;
const MAX_REPLY = 64 * 1024;

const NETWORK_ERRORS = {
  ECONNREFUSED: 'A szerver elérhető, de ezen a porton nem fut az átjáró.',
  EHOSTUNREACH: 'Ez a cím nem érhető el. Ellenőrizd a címet, és hogy van-e hálózati kapcsolat.',
  ENETUNREACH: 'Ez a cím nem érhető el. Ellenőrizd a címet, és hogy van-e hálózati kapcsolat.',
  ENOTFOUND: 'Ez a cím nem található. Ellenőrizd a címet.',
  ETIMEDOUT: 'A szerver nem válaszolt. Ellenőrizd a címet, és hogy be van-e kapcsolva.',
};

const REPLY_ERRORS = {
  token: 'A szerver nem fogadta el a tokent. Lehet, hogy azóta új készült.',
  missing: 'Ez a fájl már nincs meg a szerveren.',
  unavailable: 'Ez a szolgáltatás most nem fut a szerveren.',
  unknown: 'A szerveren futó szolgáltatás ezt még nem ismeri, frissíteni kell.',
  code: 'A belépéshez add meg a hitelesítő alkalmazás kódját is.',
  'code-wrong': 'Ez a kód nem jó, vagy már felhasználtad. Várd meg a következőt, és nézd meg, hogy a telefonod és a szerver órája pontos-e.',
  'address-invalid': 'Ez a cím nem jó. Csak kisbetű, szám és kötőjel lehet benne.',
  'address-taken': 'Ezt a címet már más használja.',
  'address-no-domain': 'A szerveren még nincs bekapcsolva, hogy az adatbázisok saját címet kapjanak.',
  'code-expired': 'Lejárt a beállítás. Kezdd elölről.',
  'code-on': 'A kétlépcsős belépés már be van kapcsolva. Kapcsolódj újra.',
};

let tunnels = [];

function describeRefusal({ error, seconds }) {
  if (error === 'code-wait') return `Túl sok hibás kód volt. Próbáld újra ${Math.ceil(seconds / 60)} perc múlva.`;
  return REPLY_ERRORS[error] || 'A szerver elutasította a kérést.';
}

// The token consists of the fingerprint of the server certificate and a secret.
function parseToken(token) {
  const match = /^hs1_([\w-]{75})$/.exec(String(token || '').replace(/\s+/g, ''));
  if (!match) throw new Error('Ez nem érvényes token. Másold be újra, a hs1_ kezdettel együtt.');
  const bytes = Buffer.from(match[1], 'base64url');
  return {
    fingerprint: bytes.subarray(0, 32).toString('hex'),
    secret: bytes.subarray(32).toString('hex'),
  };
}

async function dial(host) {
  try {
    return await cloudflare.dial(host);
  } catch (error) {
    if (NETWORK_ERRORS[error.code]) throw new Error(NETWORK_ERRORS[error.code]);
    throw error;
  }
}

// Opens a connection to the gateway and asks for the given service.
async function open({ host, port, token, session }, service, details = {}) {
  const { fingerprint, secret } = parseToken(token);
  const route = port === cloudflare.PORT ? { socket: await dial(host) } : { host, port };

  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      ...route,
      minVersion: 'TLSv1.3',
      // Instead of an authority, the fingerprint in the token identifies the server, see below.
      rejectUnauthorized: false,
    });
    const fail = (error) => {
      socket.destroy();
      reject(Object.assign(new Error(NETWORK_ERRORS[error.code] || error.message), { reply: error.reply }));
    };
    const onClose = () => fail(new Error('A szerver bontotta a kapcsolatot.'));

    socket.setTimeout(TIMEOUT_MS, () => fail({ code: 'ETIMEDOUT' }));
    socket.once('error', fail);
    socket.once('close', onClose);
    socket.once('secureConnect', () => {
      const actual = socket.getPeerX509Certificate()?.fingerprint256.replaceAll(':', '').toLowerCase();
      if (actual !== fingerprint) {
        fail(new Error('Nem az a szerver válaszolt, amelyikhez a token készült, ezért nem küldtük el a tokent.'));
        return;
      }
      socket.write(`${JSON.stringify({ ...details, token: secret, session, service })}\n`);
    });

    let received = Buffer.alloc(0);
    const onData = (chunk) => {
      received = Buffer.concat([received, chunk]);
      const end = received.indexOf(0x0a);
      if (end < 0) {
        if (received.length > MAX_REPLY) fail(new Error('A szerver válasza nem értelmezhető.'));
        return;
      }

      let reply;
      try {
        reply = JSON.parse(received.toString('utf8', 0, end));
      } catch {
        fail(new Error('A szerver válasza nem értelmezhető.'));
        return;
      }
      if (!reply.ok) {
        fail(Object.assign(new Error(describeRefusal(reply)), {
          reply: reply.error,
        }));
        return;
      }

      socket.pause();
      socket.off('data', onData);
      socket.off('error', fail);
      socket.off('close', onClose);
      socket.setTimeout(0);
      socket.setNoDelay(true);
      socket.setKeepAlive(true, 30000);
      if (end + 1 < received.length) socket.unshift(received.subarray(end + 1));
      resolve({ socket, reply });
    };
    socket.on('data', onData);
  });
}

// A port that only this machine can reach, leading to the service through the gateway.
function openTunnel(target, service) {
  const active = new Set();
  const server = net.createServer({ pauseOnConnect: true }, async (local) => {
    active.add(local);
    local.once('close', () => active.delete(local));
    local.on('error', () => {});
    try {
      const { socket } = await open(target, service);
      pipeline(local, socket, local, () => {
        local.destroy();
        socket.destroy();
      });
    } catch {
      local.destroy();
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        close: () => {
          server.close();
          for (const local of active) local.destroy();
        },
      });
    });
  });
}

// A request that gets a single reply.
async function ask(target, service, details) {
  const { socket, reply } = await open(target, service, details);
  socket.on('error', () => {});
  socket.destroy();
  return reply;
}

async function status(target) {
  return (await ask(target, 'status')).status;
}

async function connect(target) {
  disconnect();
  const reply = await ask(target, 'info').catch(async (error) => {
    if (!error.needsLogin) throw error;
    await cloudflare.login(target.host);
    return ask(target, 'info');
  });

  const services = {};
  for (const [name, details] of Object.entries(reply.services)) {
    services[name] = details;
    // The MCP has no password, the other services cannot be used without one.
    if (!details.reachable || (!details.password && name !== 'mcp')) continue;
    const tunnel = await openTunnel(target, name);
    tunnels.push(tunnel);
    services[name].port = tunnel.port;
  }
  // An older gateway does not send two_factor.
  return { services, twoFactor: reply.two_factor };
}

function disconnect() {
  for (const tunnel of tunnels) tunnel.close();
  tunnels = [];
}

module.exports = { DEFAULT_PORT, parseToken, open, ask, connect, disconnect, status };
