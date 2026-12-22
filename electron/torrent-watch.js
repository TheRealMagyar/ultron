const fs = require('fs');
const path = require('path');

const SETTLE_MS = 1000;

let watcher = null;

// Watches the Downloads folder and reports new .torrent files. The old ones are skipped.
function start(folder, onFile) {
  stop();
  const known = new Set(fs.readdirSync(folder));
  const timers = new Map();
  const current = fs.watch(folder, (_event, name) => {
    if (!name || !name.toLowerCase().endsWith('.torrent')) return;
    const filePath = path.join(folder, name);
    if (!fs.existsSync(filePath)) {
      known.delete(name);
      return;
    }
    if (known.has(name)) return;
    // The browser writes in several steps, so wait until it is done.
    clearTimeout(timers.get(name));
    timers.set(name, setTimeout(() => {
      timers.delete(name);
      if (watcher !== current || !fs.existsSync(filePath)) return;
      known.add(name);
      onFile(filePath);
    }, SETTLE_MS));
  });
  current.on('error', stop);
  watcher = current;
}

function stop() {
  watcher?.close();
  watcher = null;
}

module.exports = { start, stop };
