// Registers the bridge in the Claude desktop app.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const mcp = require('./mcp');

const NAME = 'home-server-adatbazis';
const FILE = 'claude_desktop_config.json';

// Electron runs the bridge as Node, so no separate Node.js is needed on the machine.
function entry() {
  // An AppImage runs from a temporary folder with a different name each time, so Claude would not find the bridge.
  if (process.env.APPIMAGE) throw new Error('Ehhez a .deb csomagból telepített Home Server kell, az AppImage változattal nem működik.');
  return {
    command: process.execPath,
    args: [path.join(__dirname, 'mcp-bridge.js'), mcp.PIPE, mcp.toolsPath()],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  };
}

function configText() {
  return JSON.stringify({ mcpServers: { [NAME]: entry() } }, null, 2);
}

// On Windows, Claude reads its settings from one of two places, depending on how it was installed.
function findFolders() {
  const folders = [path.join(app.getPath('appData'), 'Claude')];
  const packages = path.join(process.env.LOCALAPPDATA || '', 'Packages');
  if (process.env.LOCALAPPDATA && fs.existsSync(packages)) {
    for (const name of fs.readdirSync(packages)) {
      if (name.startsWith('Claude_')) folders.push(path.join(packages, name, 'LocalCache', 'Roaming', 'Claude'));
    }
  }
  return folders.filter((folder) => fs.existsSync(folder));
}

function read(file) {
  if (!fs.existsSync(file)) return {};
  try {
    const config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (config && typeof config === 'object' && !Array.isArray(config)) return config;
  } catch {
    // Reported below.
  }
  throw new Error(`A Claude beállításfájlja hibás, ezért nem nyúltam hozzá: ${file}`);
}

function add() {
  const files = findFolders().map((folder) => path.join(folder, FILE));
  if (!files.length) throw new Error('Nem találom a Claude asztali alkalmazást ezen a gépen.');

  const updates = files.map((file) => {
    const config = read(file);
    return { file, config: { ...config, mcpServers: { ...config.mcpServers, [NAME]: entry() } } };
  });
  for (const { file, config } of updates) {
    const backup = `${file}.home-server-elott`;
    if (fs.existsSync(file) && !fs.existsSync(backup)) fs.copyFileSync(file, backup);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(config, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  }
  return {};
}

module.exports = { add, configText };
