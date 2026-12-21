const fs = require('fs');
const http = require('http');
const { once } = require('events');
const { collectFolder } = require('./uploads');

const TIMEOUT_MS = 30000;
// Ezeket a Pi maga állítja elő, vagy nem kellenek a futáshoz.
const IGNORED = new Set(['node_modules', '.git']);

const ERRORS = {
  token: 'A futtató elutasította a belépést. Kapcsolódj újra a szerverhez.',
  busy: 'Ezen a projekten éppen dolgozik a Pi, próbáld újra egy kicsit később.',
  missing: 'Ez a projekt már nincs meg a Pi-n.',
  name: 'Ez a mappanév nem használható projektnévnek.',
  exists: 'Már van ilyen nevű projekt. Az újabb változatot a sorában lévő Frissítés gombbal töltsd fel.',
  size: 'Ez a projekt túl nagy. Legfeljebb 1 GB és 20 000 fájl lehet, a node_modules mappa nélkül.',
  space: 'Nincs elég szabad hely a Pi-n ehhez a projekthez.',
  package: 'A package.json hibás, ezért nem olvasható.',
  nostart: 'Nem derül ki, mit kell elindítani. Legyen a package.json fájlban „start” parancs, vagy a mappában egy index.js.',
  upload: 'A feltöltés hibás vagy félbeszakadt.',
  copy: 'A Pi nem tudta a helyére tenni a feltöltött fájlokat.',
};

let service = null;

function connect(details) {
  disconnect();
  if (!details?.reachable || !details.port) return { ok: false, installed: Boolean(details) };
  service = details;
  return { ok: true };
}

function disconnect() {
  service = null;
}

function open(method, path, agent = false) {
  if (!service) throw new Error('Nincs kapcsolat a futtatóval.');
  const request = http.request({
    host: '127.0.0.1',
    port: service.port,
    method,
    path,
    agent,
    headers: { Authorization: `Bearer ${service.password}` },
  });
  const reply = new Promise((resolve, reject) => {
    request.on('response', (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        let content = {};
        try {
          content = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          // Lent hibaként kezeljük.
        }
        if (response.statusCode === 200) resolve(content);
        else reject(new Error(ERRORS[content.error] || 'A futtató hibát jelzett.'));
      });
    });
    request.on('error', (error) => reject(
      error.code ? new Error('A futtató most nem érhető el a Pi-n.') : error,
    ));
  });
  return { request, reply };
}

function call(method, path) {
  const { request, reply } = open(method, path);
  request.setTimeout(TIMEOUT_MS, () => request.destroy(new Error('A futtató nem válaszolt.')));
  request.end();
  return reply;
}

const list = () => call('GET', '/projects');
const log = (id, after) => call('GET', `/projects/${id}/log?after=${after}`);
const start = (id) => call('POST', `/projects/${id}/start`);
const stop = (id) => call('POST', `/projects/${id}/stop`);
const restart = (id) => call('POST', `/projects/${id}/restart`);
const remove = (id) => call('DELETE', `/projects/${id}`);

async function collect(folder) {
  const { items, failed } = await collectFolder(folder, '', IGNORED);
  if (!items.length) throw new Error('Ebben a mappában nincs feltölthető fájl.');
  // A kulcsok a mappa nevével kezdődnek, a Pi-n erre nincs szükség.
  const strip = (key) => key.slice(key.indexOf('/') + 1);
  return {
    items: items.map((item) => ({ ...item, key: strip(item.key) })),
    skipped: failed.map(({ key }) => strip(key) || key),
  };
}

// Egyetlen kérésben megy át minden: fájlonként egy fejléc sor, utána a fájl tartalma.
async function send(request, items, total, { signal, onProgress }) {
  const write = async (data) => {
    if (!request.write(data)) await once(request, 'drain', { signal });
  };
  let done = 0;
  for (const { filePath, key, size } of items) {
    await write(`${JSON.stringify({ path: key, size })}\n`);
    let sent = 0;
    if (size) {
      for await (const chunk of fs.createReadStream(filePath, { end: size - 1, signal })) {
        await write(chunk);
        sent += chunk.length;
        done += chunk.length;
        onProgress({ done, total });
      }
    }
    if (sent !== size) throw new Error('Feltöltés közben megváltozott egy fájl. Próbáld újra.');
  }
  request.end('{"end":true}\n');
}

// id nélkül új projekt lesz, különben a meglévő frissül.
async function upload({ id, name, folder }, { signal, onProgress }) {
  const { items, skipped } = await collect(folder);
  const total = items.reduce((sum, item) => sum + item.size, 0);
  const path = id
    ? `/projects/${id}/upload?size=${total}`
    : `/projects?size=${total}&name=${encodeURIComponent(name)}`;

  const settled = new AbortController();
  // Nyitva maradó kapcsolat kell: különben a Pi korai elutasítása elveszhetne.
  const agent = new http.Agent({ keepAlive: true });
  const { request, reply } = open('POST', path, agent);
  const onAbort = () => request.destroy(new Error('Megszakítva.'));
  signal.addEventListener('abort', onAbort, { once: true });
  // Ha a Pi előbb válaszol (például elutasítja), a küldést is abba kell hagyni.
  const answer = reply.finally(() => settled.abort());
  answer.catch(() => {});
  try {
    if (signal.aborted) onAbort();
    await send(request, items, total, { signal: settled.signal, onProgress });
  } catch (error) {
    request.destroy(error);
    if (!settled.signal.aborted) throw error;
  }
  try {
    return { ...await answer, skipped };
  } finally {
    signal.removeEventListener('abort', onAbort);
    agent.destroy();
  }
}

module.exports = { connect, disconnect, list, log, start, stop, restart, remove, upload };
