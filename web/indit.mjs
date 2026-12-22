// Starts the built website, together with the network limits.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const MAX_CONNECTIONS = 256;
const REQUEST_SECONDS = 30;
const UPLOAD_IDLE_SECONDS = 60;

// The passwords come from a file, so docker inspect does not show them.
if (process.env.SETTINGS_FILE) {
  Object.assign(process.env, JSON.parse(readFileSync(process.env.SETTINGS_FILE, 'utf8')));
}

const isUpload = (request) => request.method === 'PUT' && request.url.startsWith('/api/upload?');

// A slowly sent request must not hold memory for long. An uploaded part, however,
// can take minutes on a slow connection, so there it only matters whether data still arrives.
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

// Only a proxy on this machine may tell where the visitor came from and which address they used.
function setAddress(request) {
  const address = request.socket.remoteAddress ?? '';
  const isProxy = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
  const forwarded = request.headers['x-forwarded-for'];
  if (!isProxy) {
    for (const name of ['cf-connecting-ip', 'x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'forwarded']) {
      delete request.headers[name];
    }
  }
  // Cloudflare puts the visitor's address in its own header and overwrites whatever the visitor sent there.
  // Other proxies add it at the end of the list; the visitor may have filled in the start.
  const reported = isProxy && (request.headers['cf-connecting-ip'] || forwarded?.split(',').at(-1).trim());
  request.headers['x-forwarded-for'] = reported || address;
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
