// Runs ffmpeg in the visitor's browser, so the server does no work and the files stay on their computer.
/* global importScripts, convertPlan, createFFmpegCore, libheif */
importScripts('convert-plan.js');

const LOG_LIMIT = 200000;
let core = null;
let heic = null;
let log = '';
let onTime = null;

async function load() {
  if (core) return core;
  importScripts('ffmpeg-core.js');
  core = await createFFmpegCore({ locateFile: (name) => new URL(name, self.location.href).href });
  core.setLogger(({ message }) => {
    log = `${log}${message}\n`.slice(-LOG_LIMIT);
  });
  core.setProgress(({ time }) => {
    if (time > 0) onTime?.(time / 1e6);
  });
  core.FS.mkdir('/in');
  return core;
}

function ffmpeg(args) {
  log = '';
  core.setTimeout(-1);
  core.exec('-hide_banner', ...args);
  const code = core.ret;
  core.reset();
  return code;
}

const remove = (file) => {
  if (core.FS.analyzePath(file).exists) core.FS.unlink(file);
};

// The file is read in parts from the disk, so a long video does not have to fit in the memory.
async function withFile(file, action) {
  await load();
  core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: [{ name: 'input', data: file }] }, '/in');
  try {
    return await action('/in/input');
  } finally {
    core.FS.unmount('/in');
  }
}

function probe(input) {
  ffmpeg(convertPlan.probe(input));
  const info = convertPlan.parseInfo(log);
  if (info.hasVideo && !info.duration) {
    ffmpeg(convertPlan.measure(input));
    info.duration = convertPlan.lastTime(log) || 0;
  }
  return info;
}

function read(file) {
  const data = core.FS.readFile(file);
  core.FS.unlink(file);
  return data;
}

async function convert({ file, kind, format, options }, report) {
  let source = file;
  let details = {};
  if (kind === 'image') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (convertPlan.isHeic(bytes)) {
      if (!self.libheif) importScripts('libheif-bundle.js');
      heic ||= libheif();
      const { data, ...raw } = await convertPlan.decodeHeic(heic, bytes);
      source = new Blob([data]);
      details = { raw };
    }
  }
  return withFile(source, (input) => {
    if (kind === 'video') details = { info: probe(input) };
    const output = `/output.${convertPlan.EXTENSIONS[format]}`;
    const palette = '/palette.png';
    const steps = convertPlan.steps({ kind, input, output, palette, format, options, ...details });
    const length = (options.end || details.info?.duration || 0) - (options.start || 0);
    try {
      steps.forEach((args, index) => {
        onTime = index === steps.length - 1 && length > 0 ? (time) => report(Math.min(1, time / length)) : null;
        if (ffmpeg(args)) throw new Error('unreadable');
      });
      return read(output);
    } finally {
      onTime = null;
      remove(output);
      remove(palette);
    }
  });
}

const ACTIONS = {
  probe: ({ file }) => withFile(file, probe),
  frame: ({ file, time, info }) => withFile(file, (input) => (
    ffmpeg(convertPlan.frame({ input, output: '/frame.jpg', time, info })) ? null : read('/frame.jpg')
  )),
  convert,
};

// One job at a time, in the order they arrive.
let queue = Promise.resolve();
self.onmessage = ({ data: { id, action, ...job } }) => {
  queue = queue.then(async () => {
    try {
      const result = await ACTIONS[action](job, (part) => self.postMessage({ id, part }));
      self.postMessage({ id, result }, result instanceof Uint8Array ? [result.buffer] : []);
    } catch (error) {
      console.warn('Converter:', error, log.slice(-2000));
      self.postMessage({ id, error: error?.message === 'unreadable' ? 'unreadable' : 'failed' });
    }
  });
};
