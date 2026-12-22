// Puts the parts that the Converter page loads into public/converter: ffmpeg, the HEIC reader and the shared commands.
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = import.meta.dirname;
const TARGET = path.join(ROOT, 'public', 'converter');
const FILES = [
  'node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.js',
  'node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.wasm',
  'node_modules/libheif-js/libheif-wasm/libheif-bundle.js',
  '../src/convert-plan.js',
  'converter-worker.js',
];

mkdirSync(TARGET, { recursive: true });
for (const file of FILES) copyFileSync(path.join(ROOT, file), path.join(TARGET, path.basename(file)));
