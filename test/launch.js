// Starts the packaged app and checks that it works on this system: node test/launch.js <path of the program>
const assert = require('node:assert');
const { _electron } = require('playwright-core');

(async () => {
  const args = process.platform === 'linux' ? ['--no-sandbox'] : [];
  const app = await _electron.launch({ executablePath: process.argv[2], args });
  const problems = [];
  const page = await app.firstWindow();
  page.on('pageerror', (error) => problems.push(error.message));

  await page.waitForSelector('#window-close');
  await page.evaluate(() => localStorage.setItem('home-server-language', 'en'));
  await page.reload();
  await page.getByText('Settings', { exact: true }).first().waitFor();
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] });

  // Playback needs the ffmpeg of the same system and processor.
  const ffmpeg = await app.evaluate(({ app: electron }) => {
    const load = process.mainModule.require;
    const file = load('path').join(electron.getAppPath(), 'node_modules', 'ffmpeg-static');
    const program = load(file).replace('app.asar', 'app.asar.unpacked');
    return load('child_process').execFileSync(program, ['-version']).toString().split('\n')[0];
  });
  assert.match(ffmpeg, /^ffmpeg version/);
  assert.deepStrictEqual(problems, []);
  await app.close();
  console.log(`The app works on ${process.platform} ${process.arch}. ${ffmpeg}`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
