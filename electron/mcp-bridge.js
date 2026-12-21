// Ezt a Claude vagy más AI-program indítja el. Szabványos MCP szerver, amely minden kérést
// a nyitott Home Server alkalmazásnak ad tovább. Jelszót és tokent nem ismer.
const fs = require('fs');
const net = require('net');
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { CallToolRequestSchema, ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');

const [pipe, toolsPath] = process.argv.slice(2);
const NOT_OPEN = 'A Home Server alkalmazás nincs nyitva ezen a gépen, vagy a Beállításaiban ki van kapcsolva, '
  + 'hogy más AI-programok is használják. Nyisd meg, majd próbáld újra.';

function ask(method, params) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(pipe);
    let received = '';
    socket.setEncoding('utf8');
    socket.once('connect', () => socket.write(`${JSON.stringify({ method, params })}\n`));
    socket.on('data', (chunk) => { received += chunk; });
    socket.once('error', () => reject(new Error(NOT_OPEN)));
    socket.once('close', () => {
      try {
        const { result, error } = JSON.parse(received);
        if (error) reject(new Error(error));
        else resolve(result);
      } catch {
        reject(new Error(NOT_OPEN));
      }
    });
  });
}

const server = new Server(
  { name: 'home-server-adatbazis', version: '1.0.0' },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  try {
    return await ask('tools/list');
  } catch (error) {
    if (!fs.existsSync(toolsPath)) throw error;
    return { tools: JSON.parse(fs.readFileSync(toolsPath, 'utf8')) };
  }
});

server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  try {
    return await ask('tools/call', params);
  } catch (error) {
    return { content: [{ type: 'text', text: error.message }], isError: true };
  }
});

server.connect(new StdioServerTransport());
