// Kapcsolódás saját domainen, Cloudflare Tunnelen át. A Cloudflare csak WebSocketet enged át, ezért
// abban megy az átjáró saját TLS-e. Az a Pi-ig titkosít, így a tokent a Cloudflare sem látja.
const { BrowserWindow, session } = require('electron');
const WebSocket = require('ws');

const PORT = 443;
const CODE_SETTINGS = 'https://dash.cloudflare.com/?to=/:account/one/access/apps';
const TIMEOUT_MS = 10000;
// A Cloudflare a 100 másodpercig néma kapcsolatot bontja.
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

// A Cloudflare belépőoldala saját ablakban. A kódot ott kell megadni, az alkalmazás nem látja.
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
    // Sikeres belépés után az oldal hibát ad, mert a címen nem weboldal van.
    window.loadURL(`https://${host}/`).catch(() => {});
  });
}

module.exports = { PORT, CODE_SETTINGS, dial, login };
