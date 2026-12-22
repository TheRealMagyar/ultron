// Elkészíti a weboldal telepíthető csomagját: dist/home-server-web.tgz
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = import.meta.dirname;
const BUILT = path.join(ROOT, '.next', 'standalone');
const DIST = path.join(ROOT, '..', 'dist');
const FOLDER = 'home-server-web';
const TARGET = path.join(DIST, FOLDER);
const PACKAGE = `${FOLDER}.tgz`;
const BINARY = /\.(node|so|dll|dylib|exe)(\.\d+)*$/;

const run = (command, options, cwd) => execFileSync(command, options, { cwd, stdio: 'inherit' });

rmSync(path.join(ROOT, '.next'), { recursive: true, force: true });
run(process.execPath, [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'], ROOT);

rmSync(TARGET, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
cpSync(BUILT, TARGET, {
  recursive: true,
  dereference: true,
  // Helyi beállítás vagy jelszó ne kerülhessen a csomagba.
  filter: (source) => !path.basename(source).startsWith('.env'),
});
cpSync(path.join(ROOT, '.next', 'static'), path.join(TARGET, '.next', 'static'), { recursive: true });
if (existsSync(path.join(ROOT, 'public'))) cpSync(path.join(ROOT, 'public'), path.join(TARGET, 'public'), { recursive: true });
cpSync(path.join(ROOT, 'indit.mjs'), path.join(TARGET, 'indit.mjs'));

// A csomag Windowson készül és ARM-os Linuxon fut, ezért gépfüggő fájl nem lehet benne.
const binaries = readdirSync(TARGET, { recursive: true }).filter((name) => BINARY.test(name));
if (binaries.length) {
  rmSync(TARGET, { recursive: true, force: true });
  throw new Error(`Gépfüggő fájl került a csomagba:\n${binaries.join('\n')}`);
}

// Csak relatív név: a meghajtó betűjelét egyes tar változatok távoli gépnek vennék.
run('tar', ['-czf', PACKAGE, FOLDER], DIST);
rmSync(TARGET, { recursive: true, force: true });
console.log(`Kész: dist/${PACKAGE} (${Math.round(statSync(path.join(DIST, PACKAGE)).size / 1024)} KB)`);
