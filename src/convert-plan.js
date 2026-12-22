// Turns the choices on the Converter page into ffmpeg commands.
// The desktop app and the website (web/converter.mjs copies it there) both use this file.
const convertPlan = (() => {
  const EXTENSIONS = { gif: 'gif', webp: 'webp', mp4: 'mp4', jpg: 'jpg', png: 'png', avif: 'avif', bmp: 'bmp', tiff: 'tiff', ico: 'ico' };
  const VIDEO_FORMATS = ['gif', 'webp', 'mp4'];
  const IMAGE_FORMATS = ['jpg', 'png', 'webp', 'avif', 'bmp', 'tiff', 'ico'];
  // The files can come from strangers: a playlist disguised as a video must not open another file or address.
  const INPUT_LIMITS = ['-protocol_whitelist', 'file', '-format_whitelist'];
  const VIDEO_INPUTS = 'matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,avi,asf,mpeg,mpegts,mpegvideo,flv,ogg,gif';
  const IMAGE_INPUTS = 'jpeg_pipe,png_pipe,apng,webp_pipe,webp,bmp_pipe,tiff_pipe,ico,gif,mov,mp4,m4a,3gp,3g2,mj2';
  const ICO_SIZE = 256;
  // Phones often record in HDR, which would look grey and faded without this.
  const HDR_TO_SDR = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';
  const DITHERS = { none: 'none', pattern: 'bayer:bayer_scale=3', fine: 'sierra2_4a' };

  function number(value, min, max, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
  }

  // The longest side is at most this many pixels, and nothing is enlarged.
  function shrink(size, even) {
    if (!size) return even ? ['scale=trunc(iw/2)*2:trunc(ih/2)*2'] : [];
    const divisible = even ? ':force_divisible_by=2' : '';
    return [`scale=w='min(${size},iw)':h='min(${size},ih)':force_original_aspect_ratio=decrease${divisible}:flags=lanczos`];
  }

  const videoInput = (file) => [...INPUT_LIMITS, VIDEO_INPUTS, '-i', file];

  function part({ start, end }) {
    const from = number(start, 0, 1e6, 0);
    const to = number(end, 0, 1e6, 0);
    return [...(from ? ['-ss', from.toFixed(3)] : []), ...(to > from ? ['-t', (to - from).toFixed(3)] : [])];
  }

  function videoSteps({ input, output, palette, format, options, info }) {
    const size = Math.round(number(options.size, 0, 8192, 0));
    const fps = number(options.fps, 0, 60, 0);
    const quality = number(options.quality, 1, 100, 75);
    const source = [...part(options), ...videoInput(input)];
    const picture = [
      ...(fps ? [`fps=${fps}`] : []),
      // Some videos have pixels that are not square.
      'scale=iw*sar:ih,setsar=1',
      ...shrink(size, format === 'mp4'),
      ...(info?.hdr ? [HDR_TO_SDR] : []),
    ].join(',');

    if (format === 'mp4') {
      return [[
        ...source, '-map', '0:V:0', ...(options.sound === false ? [] : ['-map', '0:a:0?']),
        '-vf', `${picture},format=yuv420p`,
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(Math.round(40 - quality * 0.24)),
        '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-map_metadata', '-1', '-movflags', '+faststart', output,
      ]];
    }
    if (format === 'webp') {
      return [[
        ...source, '-map', '0:V:0', '-vf', `${picture},format=yuva420p`,
        '-c:v', 'libwebp_anim', '-q:v', String(quality), '-loop', '0', output,
      ]];
    }
    // The colors are chosen in a separate run, so a long part does not have to fit in the memory.
    const colors = Math.round(number(options.colors, 4, 256, 256));
    const dither = Object.hasOwn(DITHERS, options.dither) ? DITHERS[options.dither] : DITHERS.pattern;
    return [
      [...source, '-map', '0:V:0', '-vf', `${picture},palettegen=max_colors=${colors}:stats_mode=diff`, '-frames:v', '1', '-update', '1', palette],
      [
        ...source, '-i', palette,
        '-filter_complex', `[0:V:0]${picture}[x];[x][1:v]paletteuse=dither=${dither}:diff_mode=rectangle`,
        '-loop', '0', output,
      ],
    ];
  }

  // raw: { width, height } if the input is already plain RGBA pixels.
  function imageSteps({ input, output, format, options, raw }) {
    const quality = number(options.quality, 1, 100, 85);
    const chosen = Math.round(number(options.size, 0, 16384, 0));
    const size = format === 'ico' ? Math.min(chosen || ICO_SIZE, ICO_SIZE) : chosen;
    const source = raw
      ? ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${raw.width}x${raw.height}`, '-i', input]
      : [...INPUT_LIMITS, IMAGE_INPUTS, '-i', input];
    // These are saved without transparency, so the picture gets a white background.
    const flat = ['jpg', 'bmp', 'avif'].includes(format)
      ? ['format=rgba,split[a][b];[a]drawbox=c=white:t=fill:replace=1[w];[w][b]overlay=format=gbrp']
      : [];
    const settings = {
      jpg: ['-c:v', 'mjpeg', '-q:v', String(Math.round(31 - quality * 0.29)), '-pix_fmt', quality >= 90 ? 'yuvj444p' : 'yuvj420p'],
      png: ['-c:v', 'png'],
      webp: ['-c:v', 'libwebp', '-q:v', String(quality)],
      avif: ['-c:v', 'libaom-av1', '-crf', String(Math.round(60 - quality * 0.5)), '-cpu-used', '6', '-still-picture', '1', '-pix_fmt', 'yuv420p'],
      bmp: ['-c:v', 'bmp', '-pix_fmt', 'bgr24'],
      tiff: ['-c:v', 'tiff', '-compression_algo', 'deflate', '-pix_fmt', 'rgba'],
      ico: ['-c:v', 'png', '-pix_fmt', 'rgba'],
    }[format];
    const filters = [...shrink(size, false), ...flat];
    return [[
      ...source, '-frames:v', '1', ...(filters.length ? ['-vf', filters.join(',')] : []),
      ...settings, '-map_metadata', '-1', ...(['avif', 'ico'].includes(format) ? [] : ['-update', '1']), output,
    ]];
  }

  /** The ffmpeg runs that make the output, one after the other. */
  function steps(job) {
    const formats = job.kind === 'video' ? VIDEO_FORMATS : IMAGE_FORMATS;
    if (!formats.includes(job.format)) throw new Error('Ismeretlen formátum.');
    return job.kind === 'video' ? videoSteps(job) : imageSteps(job);
  }

  /** One picture of the video, for formats that the window cannot play. */
  function frame({ input, output, time, info }) {
    const filters = [...shrink(960, false), ...(info?.hdr ? [HDR_TO_SDR] : [])].join(',');
    return [
      '-ss', number(time, 0, 1e6, 0).toFixed(3), ...videoInput(input),
      '-map', '0:V:0', '-frames:v', '1', '-vf', filters, '-c:v', 'mjpeg', '-q:v', '4', '-pix_fmt', 'yuvj420p', '-update', '1', output,
    ];
  }

  const probe = (input) => videoInput(input);
  // For files that do not say how long they are: goes through the whole file.
  const measure = (input) => [...videoInput(input), '-map', '0:V:0', '-c', 'copy', '-f', 'null', '-'];

  function lastTime(log) {
    const match = [...log.matchAll(/time=\s*(\d+):(\d+):([\d.]+)/g)].at(-1);
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
  }

  function parseInfo(log) {
    const duration = /Duration: (\d+):(\d+):([\d.]+)/.exec(log);
    const video = log.split('\n').find((line) => /Stream #0:\d+.*: Video: /.test(line) && !line.includes('(attached pic)'));
    return {
      duration: duration ? Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]) : 0,
      hasVideo: Boolean(video),
      hasAudio: /Stream #0:\d+.*: Audio: /.test(log),
      hdr: /smpte2084|arib-std-b67/.test(video || ''),
    };
  }

  // Phone photos are often HEIC, whatever their name is. ffmpeg would read only one tile of them.
  function isHeic(bytes) {
    const text = String.fromCharCode(...bytes.subarray(4, 32));
    return text.startsWith('ftyp') && /hei[cxms]|hev[cxms]/.test(text);
  }

  function decodeHeic(libheif, bytes) {
    const image = new libheif.HeifDecoder().decode(bytes)[0];
    if (!image) throw new Error('A HEIC kép nem olvasható.');
    const width = image.get_width();
    const height = image.get_height();
    return new Promise((resolve, reject) => {
      image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (result) => {
        if (result) resolve({ width, height, data: result.data });
        else reject(new Error('A HEIC kép nem olvasható.'));
      });
    });
  }

  return { EXTENSIONS, VIDEO_FORMATS, IMAGE_FORMATS, steps, frame, probe, measure, lastTime, parseInfo, isHeic, decodeHeic };
})();

if (typeof module !== 'undefined') module.exports = convertPlan;
