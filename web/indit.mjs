// A kész weboldal indítása, a hálózati korlátokkal együtt.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const MAX_CONNECTIONS = 256;
const REQUEST_SECONDS = 30;
const UPLOAD_IDLE_SECONDS = 60;

// A jelszavak fájlból jönnek, így a docker inspect nem mutatja őket.
if (process.env.SETTINGS_FILE) {
  Object.assign(process.env, JSON.parse(readFileSync(process.env.SETTINGS_FILE, 'utf8')));
}

const isUpload = (request) => request.method === 'PUT' && request.url.startsWith('/api/upload?');

// Egy lassan küldött kérés ne foglalhassa sokáig a memóriát. Egy feltöltött darab viszont
// lassú neten percekig is jöhet, ezért ott csak az számít, hogy érkezik-e még adat.
function limitTime(request) {
  const { socket } = request;
  const seconds = isUpload(request) ? UPLOAD_IDLE_SECONDS : REQUEST_SECONDS;
  const stop = () => {
    if (!request.complete) socket.destroy();
  };
  let timer = setTimeout(stop, seconds * 1000);
  if (isUpload(request)) {
    let received = socket.bytesRead;
    clearTimeout(timer);
    timer = setInterval(() => {
      if (request.complete) clearInterval(timer);
      else if (socket.bytesRead === received) stop();
      received = socket.bytesRead;
    }, seconds * 1000);
  }
  const clear = () => clearInterval(timer);
  request.once('end', clear);
  request.once('close', clear);
}

// Csak az ezen a gépen futó proxy mondhatja meg, honnan és milyen címen jött a látogató.
function setAddress(request) {
  const address = request.socket.remoteAddress ?? '';
  const isProxy = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
  const forwarded = request.headers['x-forwarded-for'];
  if (!isProxy) {
    for (const name of ['x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'forwarded']) {
      delete request.headers[name];
    }
  }
  // A proxy a lista végére írja a címet, az elejét a látogató is kitölthette.
  request.headers['x-forwarded-for'] = isProxy && forwarded ? forwarded.split(',').at(-1).trim() : address;
}

const { createServer } = http;
http.createServer = (...options) => {
  const server = createServer(...options);
  server.maxConnections = MAX_CONNECTIONS;
  server.requestTimeout = 0;
  server.prependListener('request', (request) => {
    setAddress(request);
    limitTime(request);
  });
  return server;
};

await import('./server.js');
