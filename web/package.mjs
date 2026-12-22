// Builds the installable package of the website: dist/home-server-web.tgz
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

run(process.execPath, [path.join(ROOT, 'converter.mjs')], ROOT);
rmSync(path.join(ROOT, '.next'), { recursive: true, force: true });
run(process.execPath, [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'], ROOT);

rmSync(TARGET, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
cpSync(BUILT, TARGET, {
  recursive: true,
  dereference: true,
  // Local settings or passwords must not get into the package.
  filter: (source) => !path.basename(source).startsWith('.env'),
});
cpSync(path.join(ROOT, '.next', 'static'), path.join(TARGET, '.next', 'static'), { recursive: true });
if (existsSync(path.join(ROOT, 'public'))) cpSync(path.join(ROOT, 'public'), path.join(TARGET, 'public'), { recursive: true });
cpSync(path.join(ROOT, 'indit.mjs'), path.join(TARGET, 'indit.mjs'));

// The package is built on Windows and runs on ARM Linux, so it must not hold platform-specific files.
const binaries = readdirSync(TARGET, { recursive: true }).filter((name) => BINARY.test(name));
if (binaries.length) {
  rmSync(TARGET, { recursive: true, force: true });
  throw new Error(`Platform-specific files got into the package:\n${binaries.join('\n')}`);
}

// Relative names only: some versions of tar would take the drive letter for a remote host.
run('tar', ['-czf', PACKAGE, FOLDER], DIST);
rmSync(TARGET, { recursive: true, force: true });
console.log(`Done: dist/${PACKAGE} (${Math.round(statSync(path.join(DIST, PACKAGE)).size / 1024)} KB)`);
