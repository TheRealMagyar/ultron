// The PostgreSQL MCP running on the Pi. Both the chat and the bridge for other AI programs query through it.
const { app } = require('electron');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { SSEClientTransport } = require('@modelcontextprotocol/sdk/client/sse.js');
const { McpError, ErrorCode } = require('@modelcontextprotocol/sdk/types.js');

const MAX_REQUEST = 1024 * 1024;
const PIPE = process.platform === 'win32'
  ? '\\\\.\\pipe\\home-server-mcp'
  : path.join(app.getPath('userData'), 'mcp.sock');

let port = null;
let client = null;
let shareServer = null;
const sharedSockets = new Set();

function toolsPath() {
  return path.join(app.getPath('userData'), 'mcp-tools.json');
}

function connect(service) {
  disconnect();
  if (!service) return { ok: false, installed: false };
  if (!service.port) return { ok: false, installed: true };
  port = service.port;
  return { ok: true };
}

function drop() {
  const old = client;
  client = null;
  old?.then((connected) => connected.close()).catch(() => {});
}

function disconnect() {
  port = null;
  drop();
}

function getClient() {
  if (!port) throw new Error('Az adatbázis MCP-je most nem érhető el. Kapcsolódj a szerverhez a Beállításokban.');
  if (client) return client;

  const created = new Client({ name: 'home-server', version: app.getVersion() });
  const pending = created
    .connect(new SSEClientTransport(new URL(`http://127.0.0.1:${port}/sse`)))
    .then(() => created);
  created.onclose = () => { if (client === pending) client = null; };
  pending.catch(() => { if (client === pending) client = null; });
  client = pending;
  return pending;
}

// Tries once more after a lost connection: the MCP only reads, so this can do no harm.
async function withClient(action, signal) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await action(await getClient());
    } catch (error) {
      if (signal?.aborted) throw error;
      const answered = error instanceof McpError && error.code !== ErrorCode.ConnectionClosed;
      if (answered || !port) throw error;
      drop();
      if (attempt === 2) throw new Error('Az adatbázis MCP-je nem válaszolt.');
    }
  }
}

async function listTools() {
  const { tools } = await withClient((connected) => connected.listTools());
  // From this, the bridge can give a list even when this app is not open.
  fs.writeFile(toolsPath(), JSON.stringify(tools), () => {});
  return tools;
}

function callTool(name, args, signal) {
  return withClient((connected) => connected.callTool({ name, arguments: args }, undefined, { signal }), signal);
}

async function answer(line) {
  try {
    const { method, params } = JSON.parse(line);
    if (method === 'tools/list') return { result: { tools: await listTools() } };
    if (method === 'tools/call') return { result: await callTool(params.name, params.arguments) };
    throw new Error('Ismeretlen kérés.');
  } catch (error) {
    return { error: error?.message || String(error) };
  }
}

// A channel only this machine can reach, without a network port. The other end is mcp-bridge.js.
function startSharing() {
  if (shareServer) return Promise.resolve();
  if (process.platform !== 'win32') fs.rmSync(PIPE, { force: true });

  const server = net.createServer((socket) => {
    sharedSockets.add(socket);
    socket.once('close', () => sharedSockets.delete(socket));
    socket.on('error', () => {});
    socket.setEncoding('utf8');
    let received = '';
    socket.on('data', async (chunk) => {
      received += chunk;
      if (received.length > MAX_REQUEST) {
        socket.destroy();
        return;
      }
      const end = received.indexOf('\n');
      if (end < 0) return;
      const line = received.slice(0, end);
      received = '';
      socket.end(`${JSON.stringify(await answer(line))}\n`);
    });
  });
  shareServer = server;
  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      shareServer = null;
      reject(new Error(error.code === 'EADDRINUSE'
        ? 'Már fut egy másik Home Server ablak, az szolgálja ki a többi AI-programot.'
        : error.message));
    });
    server.listen(PIPE, resolve);
  });
}

function stopSharing() {
  shareServer?.close();
  shareServer = null;
  for (const socket of sharedSockets) socket.destroy();
}

module.exports = { PIPE, toolsPath, connect, disconnect, listTools, callTool, startSharing, stopSharing };
