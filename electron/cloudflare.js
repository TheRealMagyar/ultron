// Connecting on your own domain through a Cloudflare Tunnel. Cloudflare lets only WebSocket through,
// so the gateway's own TLS runs inside it. It encrypts all the way to the Pi, so Cloudflare cannot see the token.
const { BrowserWindow, session } = require('electron');
const WebSocket = require('ws');

const PORT = 443;
const CODE_SETTINGS = 'https://dash.cloudflare.com/?to=/:account/one/access/apps';
const TIMEOUT_MS = 10000;
// Cloudflare closes a connection that is silent for 100 seconds.
const PING_MS = 30000;
const LOGIN_COOKIE = 'CF_Authorization';
const LOGIN_PARTITION = 'persist:cloudflare';

const loginSession = () => session.fromPartition(LOGIN_PARTITION);

async function loginCookie(host) {
  const [cookie] = await loginSession().cookies.get({ url: `https://${host}/`, name: LOGIN_COOKIE });
  return cookie?.value;
}

function refusal({ statusCode, headers }) {
  const toLogin = statusCode === 302 && /^https:\/\/[\w-]+\.cloudflareaccess\.com\//.test(headers.location || '');
  if (toLogin || statusCode === 401 || statusCode === 403) {
    return Object.assign(new Error('Lejárt a Cloudflare-belépés. Kapcsolódj újra a Beállításokban.'), { needsLogin: true });
  }
  if (statusCode >= 500) return new Error('A Cloudflare elérhető, de a szerver most nem csatlakozik hozzá.');
  return new Error('Ezen a címen nem a szerver átjárója válaszolt.');
}

async function dial(host) {
  const login = await loginCookie(host);
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`wss://${host}/`, {
      handshakeTimeout: TIMEOUT_MS,
      perMessageDeflate: false,
      headers: { 'User-Agent': 'HomeServer', ...(login && { 'Cf-Access-Token': login }) },
    });
    socket.once('error', reject);
    socket.once('unexpected-response', (request, response) => {
      reject(refusal(response));
      request.destroy();
    });
    socket.once('open', () => {
      socket.off('error', reject);
      const timer = setInterval(() => socket.ping(), PING_MS);
      socket.once('close', () => clearInterval(timer));
      resolve(WebSocket.createWebSocketStream(socket));
    });
  });
}

// The Cloudflare login page in its own window. The code is entered there, the app does not see it.
async function login(host) {
  const { cookies } = loginSession();
  await cookies.remove(`https://${host}/`, LOGIN_COOKIE);

  const window = new BrowserWindow({
    width: 520,
    height: 700,
    title: 'Belépés',
    autoHideMenuBar: true,
    webPreferences: { partition: LOGIN_PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  return new Promise((resolve, reject) => {
    const onCookie = (_event, cookie, _cause, removed) => {
      if (removed || cookie.name !== LOGIN_COOKIE || cookie.domain.replace(/^\./, '') !== host.toLowerCase()) return;
      resolve();
      window.close();
    };
    cookies.on('changed', onCookie);
    window.once('closed', () => {
      cookies.off('changed', onCookie);
      reject(new Error('A Cloudflare-belépés megszakadt.'));
    });
    // After a successful login the page shows an error, because there is no website at this address.
    window.loadURL(`https://${host}/`).catch(() => {});
  });
}

module.exports = { PORT, CODE_SETTINGS, dial, login };
