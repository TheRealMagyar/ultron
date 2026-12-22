// The Converter page: cuts and converts videos, and converts pictures. Everything happens on this computer.
i18n.add({
  'Konverter': 'Converter',
  'Fájl kiválasztása': 'Choose file',
  'Húzz ide egy videót vagy képeket': 'Drop a video or pictures here',
  'Videóból GIF, WebP vagy MP4 lesz, képből bármelyik ismert képformátum. A fájlok nem hagyják el ezt a gépet.': 'A video becomes a GIF, WebP or MP4, and a picture any common picture format. The files do not leave this computer.',
  'Ezeket ismeri': 'Works with',
  'Videó': 'Video',
  'Kép': 'Picture',
  'Kijelölt rész kezdete': 'Start of the selection',
  'Kijelölt rész vége': 'End of the selection',
  'Kezdete': 'Start',
  'Vége': 'End',
  'Itt kezdődjön': 'Start here',
  'Itt legyen vége': 'End here',
  'Kijelölt rész lejátszása': 'Play selection',
  'Hossza: {length}': 'Length: {length}',
  'Ezt a videót az ablak nem tudja lejátszani, de átalakítani lehet. A kép a kijelölés szélét mutatja.': 'The window cannot play this video, but it can be converted. The picture shows the edge of the selection.',
  'Mi legyen belőle?': 'Convert to',
  'Fájlméret': 'File size',
  'Kicsi': 'Small',
  'Közepes': 'Medium',
  'Szép': 'Best',
  'Leghosszabb oldal': 'Longest side',
  'Eredeti': 'Original',
  'Képkocka másodpercenként': 'Frames per second',
  'Színek száma': 'Number of colors',
  'Színátmenetek': 'Color transitions',
  'Csíkos (legkisebb fájl)': 'Banded (smallest file)',
  'Pontozott': 'Dotted',
  'Finom (nagyobb fájl)': 'Smooth (larger file)',
  'Minőség': 'Quality',
  'Hang megtartása': 'Keep the sound',
  'Átalakítás': 'Convert',
  'Átalakítás: {done}/{total}': 'Converting: {done}/{total}',
  'Átalakítás folyamatban…': 'Converting…',
  'Átalakítás: {percent}%': 'Converting: {percent}%',
  'Mentés ide': 'Save to',
  'Mind mentése': 'Save all',
  'Kivétel a listából: {name}': 'Remove from the list: {name}',
  'Mentve: {path}': 'Saved: {path}',
  'Eredmény': 'Result',
  'Kisebb méret, kevesebb képkocka vagy rövidebb rész kisebb fájlt ad.': 'A smaller size, fewer frames or a shorter part gives a smaller file.',
  'Az eredmény túl nagy ahhoz, hogy itt megjelenjen, de el tudod menteni.': 'The result is too large to show here, but you can save it.',
  'Ezt a fájltípust a konverter nem ismeri: {name}': 'The converter does not know this file type: {name}',
  'Egyszerre egy videót tudok átalakítani, vagy több képet.': 'I can convert one video or several pictures at a time.',
  'A kijelölt rész vége a kezdete után legyen.': 'The end of the selection must be after its start.',
  'Ez a fájl nem olvasható videóként. Lehet, hogy sérült.': 'This file cannot be read as a video. It may be damaged.',
  'Már folyamatban van egy átalakítás.': 'A conversion is already in progress.',
  'Nincs elég szabad hely a lemezen.': 'There is not enough free space on the disk.',
  'Ezt a fájlt nem sikerült átalakítani. Lehet, hogy sérült, vagy a formátuma nem támogatott.': 'This file could not be converted. It may be damaged, or its format is not supported.',
  'Ez az eredmény már nincs meg. Alakítsd át újra a fájlt.': 'This result no longer exists. Convert the file again.',
  'A HEIC kép nem olvasható.': 'The HEIC picture cannot be read.',
});

const converter = (() => {
  const VIDEO = /\.(mp4|m4v|mov|mkv|webm|avi|wmv|asf|mpe?g|ts|m2ts|mts|flv|ogv|3gp|3g2|gif)$/i;
  const IMAGE = /\.(jpe?g|jfif|png|apng|webp|avif|bmp|tiff?|ico|heic|heif)$/i;
  // A GIF of a whole film would be huge, so only the beginning is selected at first.
  const FIRST_SELECTION = 10;
  const MIN_LENGTH = 0.1;
  const PRESETS = {
    small: { size: 320, fps: 10, colors: 64, dither: 'pattern' },
    medium: { size: 480, fps: 15, colors: 128, dither: 'pattern' },
    best: { size: 720, fps: 20, colors: 256, dither: 'fine' },
  };
  // The fields of each format, with their first values. The choices are kept for each format.
  const videoFields = {
    gif: { ...PRESETS.medium },
    webp: { size: 480, fps: 15, quality: 70 },
    mp4: { size: 0, fps: 0, quality: 70, sound: true },
  };
  const imageFields = {
    jpg: { size: 0, quality: 85 },
    png: { size: 0 },
    webp: { size: 0, quality: 85 },
    avif: { size: 0, quality: 70 },
    bmp: { size: 0 },
    tiff: { size: 0 },
    ico: { size: 256 },
  };

  const byId = (id) => document.getElementById(`converter-${id}`);
  const main = byId('main');
  const sidebar = byId('sidebar');
  const picker = byId('picker');
  const error = byId('error');
  const video = byId('video');
  const still = byId('still');
  const fromSlider = byId('from');
  const toSlider = byId('to');
  const fromInput = byId('from-time');
  const toInput = byId('to-time');
  const playButton = byId('play');
  const list = byId('files');
  const form = byId('form');
  const fields = {
    size: byId('size'),
    fps: byId('fps'),
    colors: byId('colors'),
    dither: byId('dither'),
    quality: byId('quality'),
    sound: byId('sound'),
  };
  const convertButton = byId('convert');
  const saveAll = byId('save-all');
  const bar = byId('bar');
  const result = byId('result');
  const resultMedia = byId('result-media');
  const saved = byId('saved');

  let kind = null;
  // { file, path, name, size, state, output, note }
  let items = [];
  let formats = { video: 'gif', image: 'jpg' };
  let range = { start: 0, end: 0 };
  let duration = 0;
  let touched = false;
  let playable = false;
  let looping = false;
  let running = false;
  let opened = 0;
  let stillTimer = null;
  let mediaUrl = null;
  let resultUrl = null;

  const values = () => (kind === 'video' ? videoFields : imageFields)[formats[kind]];

  function showError(message = '') {
    if (message) i18n.setMessage(error, message);
    error.classList.toggle('hidden', !message);
  }

  // --- Time ---

  function formatTime(seconds) {
    const tenths = Math.round(seconds * 10);
    const rest = (tenths % 600) / 10;
    const minutes = Math.floor(tenths / 600);
    const hours = Math.floor(minutes / 60);
    const end = `${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
    return hours ? `${hours}:${String(minutes % 60).padStart(2, '0')}:${end}` : `${minutes}:${end}`;
  }

  // "1:02.5", "62,5" or "1:02:03"
  function parseTime(text) {
    const parts = text.trim().replace(',', '.').split(':');
    if (parts.length > 3 || parts.some((part) => !/^\d+(\.\d*)?$/.test(part))) return null;
    return parts.reduce((sum, part) => sum * 60 + Number(part), 0);
  }

  function showRange() {
    const { start, end } = range;
    for (const slider of [fromSlider, toSlider]) slider.max = duration || 1;
    fromSlider.value = start;
    toSlider.value = end;
    fromSlider.setAttribute('aria-valuetext', formatTime(start));
    toSlider.setAttribute('aria-valuetext', formatTime(end));
    fromInput.value = formatTime(start);
    toInput.value = formatTime(end);
    const line = byId('timeline');
    line.style.setProperty('--from', start / (duration || 1));
    line.style.setProperty('--to', end / (duration || 1));
    i18n.setText(byId('length'), 'Hossza: {length}', { length: formatTime(end - start) });
  }

  function showStill(time) {
    clearTimeout(stillTimer);
    const token = opened;
    stillTimer = setTimeout(async () => {
      const reply = await window.api.converter.frame(items[0].path, Math.min(time, Math.max(0, duration - MIN_LENGTH)));
      if (token !== opened || !reply.ok || !reply.data) return;
      URL.revokeObjectURL(still.src);
      still.src = URL.createObjectURL(new Blob([reply.data], { type: 'image/jpeg' }));
    }, 150);
  }

  function seek(time) {
    if (!playable) {
      showStill(time);
      return;
    }
    looping = false;
    video.pause();
    video.currentTime = time;
  }

  // The edge that was moved stops at the other one.
  function setRange(edge, time) {
    touched = true;
    const limit = duration || Infinity;
    if (edge === 'start') range.start = Math.max(0, Math.min(time, range.end - MIN_LENGTH));
    else range.end = Math.min(limit, Math.max(time, range.start + MIN_LENGTH));
    showRange();
    return range[edge];
  }

  function selectFirst() {
    range = { start: 0, end: formats.video === 'mp4' ? duration : Math.min(duration, FIRST_SELECTION) };
    showRange();
  }

  // --- Files ---

  function clearResult() {
    result.classList.add('hidden');
    saved.classList.add('hidden');
    resultMedia.replaceChildren();
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = null;
  }

  function closeFiles() {
    opened += 1;
    clearTimeout(stillTimer);
    looping = false;
    playable = false;
    video.removeAttribute('src');
    video.load();
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = null;
    still.removeAttribute('src');
    items = [];
    kind = null;
    clearResult();
  }

  function toItem(file) {
    return { file, name: file.name, size: file.size, path: window.api.converter.pathOf(file) };
  }

  async function openVideo(file) {
    closeFiles();
    const token = opened;
    const item = toItem(file);
    const info = await window.api.converter.probe(item.path);
    if (token !== opened) return;
    if (!info.ok) {
      showError(info.message);
      update();
      return;
    }
    kind = 'video';
    items = [item];
    duration = info.duration;
    touched = false;
    byId('sound-row').dataset.available = info.hasAudio;
    mediaUrl = URL.createObjectURL(file);
    video.src = mediaUrl;
    selectFirst();
    update();
  }

  function openImages(files) {
    if (kind !== 'image') closeFiles();
    kind = 'image';
    items.push(...files.map(toItem));
    update();
  }

  function open(files) {
    if (running || !files.length) return;
    showError();
    const unknown = files.find((file) => !VIDEO.test(file.name) && !IMAGE.test(file.name));
    if (unknown) {
      showError(`Ezt a fájltípust a konverter nem ismeri: ${unknown.name}`);
      return;
    }
    const videos = files.filter((file) => VIDEO.test(file.name));
    if (videos.length && files.length > 1) showError('Egyszerre egy videót tudok átalakítani, vagy több képet.');
    else if (videos.length) openVideo(videos[0]);
    else openImages(files);
  }

  video.addEventListener('loadedmetadata', () => {
    // Without a picture size only the sound could be played.
    playable = video.videoWidth > 0;
    if (!playable) showStill(range.start);
    updateStage();
  });
  video.addEventListener('error', () => {
    if (!video.hasAttribute('src')) return;
    playable = false;
    showStill(range.start);
    updateStage();
  });
  video.addEventListener('timeupdate', () => {
    if (looping && (video.currentTime >= range.end || video.currentTime < range.start - 0.3)) video.currentTime = range.start;
  });
  // A selection that lasts until the end of the video.
  video.addEventListener('ended', () => {
    if (!looping) return;
    video.currentTime = range.start;
    video.play();
  });

  // --- Appearance ---

  function updateStage() {
    video.classList.toggle('hidden', !playable);
    still.classList.toggle('hidden', playable);
    byId('unplayable').classList.toggle('hidden', playable);
    playButton.classList.toggle('hidden', !playable);
    byId('from-here').classList.toggle('hidden', !playable);
    byId('to-here').classList.toggle('hidden', !playable);
  }

  function button(icon, label, name, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'btn icon-only ghost';
    element.append(createIcon(icon));
    i18n.setText(element, label, { name }, 'title');
    i18n.setText(element, label, { name }, 'aria-label');
    element.addEventListener('click', action);
    return element;
  }

  function showFiles() {
    list.replaceChildren(...items.map((item) => {
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = item.output?.name || item.name;
      const size = document.createElement('span');
      size.className = 'meta';
      if (item.message) {
        size.classList.add('failed');
        i18n.setMessage(size, item.message);
      } else {
        const change = () => (item.output ? `${formatBytes(item.size)} → ${formatBytes(item.output.size)}` : formatBytes(item.size));
        size.textContent = change();
      }
      const copy = document.createElement('div');
      copy.append(name, size);
      row.append(createIcon('file'), copy);
      if (item.output) row.append(button('download', 'Mentés', item.name, () => save([item.output.id])));
      if (!running) {
        row.append(button('close', 'Kivétel a listából: {name}', item.name, () => {
          items = items.filter((other) => other !== item);
          if (!items.length) closeFiles();
          update();
        }));
      }
      return row;
    }));
  }

  function showFields() {
    const chosen = values();
    for (const [name, field] of Object.entries(fields)) {
      const row = byId(`${name}-row`);
      const available = name in chosen && row.dataset.available !== 'false';
      row.classList.toggle('hidden', !available);
      if (!available) continue;
      if (field.type === 'checkbox') field.checked = chosen[name];
      else field.value = chosen[name];
    }
    // Only a video can keep its own speed, and an icon is at most 256 pixels.
    fields.fps.querySelector('[value="0"]').hidden = formats[kind] !== 'mp4';
    for (const option of fields.size.options) {
      option.hidden = formats[kind] === 'ico' && (Number(option.value) > 256 || option.value === '0');
      if (Number(option.value) && Number(option.value) < 240) option.hidden = formats[kind] !== 'ico';
    }
    byId('quality-value').textContent = `${chosen.quality}%`;
    byId('preset-row').classList.toggle('hidden', formats[kind] !== 'gif');
    for (const input of form.elements['converter-preset']) {
      const preset = PRESETS[input.value];
      input.checked = Object.keys(preset).every((name) => preset[name] === chosen[name]);
    }
  }

  function update() {
    byId('drop').classList.toggle('hidden', Boolean(kind));
    byId('work').classList.toggle('hidden', !kind);
    byId('stage').classList.toggle('hidden', kind !== 'video');
    list.classList.toggle('hidden', kind !== 'image');
    byId('other').classList.toggle('hidden', !kind);
    byId('other').disabled = running;
    byId('settings').disabled = running;
    convertButton.classList.toggle('hidden', running);
    byId('progress').classList.toggle('hidden', !running);
    saveAll.classList.toggle('hidden', running || kind !== 'image' || items.filter((item) => item.output).length < 2);
    if (!kind) return;
    for (const input of form.elements['converter-format']) {
      input.closest('label').classList.toggle('hidden', !input.dataset.kinds.split(' ').includes(kind));
      input.checked = input.value === formats[kind];
    }
    if (kind === 'video') updateStage();
    else showFiles();
    showFields();
  }

  // --- Converting ---

  async function showResult({ id, name, size }) {
    byId('result-name').textContent = `${name} · ${formatBytes(size)}`;
    byId('save').onclick = () => save([id]);
    result.classList.remove('hidden');
    byId('result-hint').classList.toggle('hidden', formats.video === 'mp4');
    const reply = await window.api.converter.read(id);
    if (!reply.ok) return;
    let media;
    if (reply.data) {
      const isVideo = name.endsWith('.mp4');
      resultUrl = URL.createObjectURL(new Blob([reply.data], { type: isVideo ? 'video/mp4' : `image/${name.split('.').at(-1)}` }));
      media = document.createElement(isVideo ? 'video' : 'img');
      if (isVideo) media.controls = true;
      else media.alt = name;
      media.src = resultUrl;
      media.addEventListener(isVideo ? 'loadedmetadata' : 'load', () => result.scrollIntoView({ block: 'nearest' }), { once: true });
    } else {
      media = document.createElement('p');
      media.className = 'hint';
      i18n.setText(media, 'Az eredmény túl nagy ahhoz, hogy itt megjelenjen, de el tudod menteni.');
    }
    resultMedia.replaceChildren(media);
  }

  async function convert() {
    if (running || !kind) return;
    showError();
    clearResult();
    looping = false;
    video.pause();
    for (const item of items) {
      delete item.output;
      delete item.message;
    }
    running = true;
    showProgress({ index: 0, total: items.length, part: null });
    update();
    const options = { ...values(), ...(kind === 'video' ? { start: range.start, end: range.end } : {}) };
    const reply = await window.api.converter.run({
      kind, files: items.map((item) => item.path), format: formats[kind], options,
    });
    running = false;
    if (!reply.ok) showError(reply.message);
    else if (kind === 'video') {
      const [output] = reply.results;
      if (output?.message) showError(output.message);
      else if (output) await showResult(output);
    } else {
      reply.results.forEach((output, index) => {
        if (output.message) items[index].message = output.message;
        else items[index].output = output;
      });
    }
    update();
  }

  function showProgress({ index, total, part }) {
    const label = byId('progress-text');
    if (total > 1) {
      i18n.setText(label, 'Átalakítás: {done}/{total}', { done: index + 1, total });
      bar.value = index / total;
    } else if (part === null) {
      i18n.setText(label, 'Átalakítás folyamatban…');
      bar.removeAttribute('value');
    } else {
      i18n.setText(label, 'Átalakítás: {percent}%', { percent: Math.round(part * 100) });
      bar.value = part;
    }
  }

  async function save(ids) {
    const reply = await window.api.converter.save(ids, i18n.t('Mentés ide'));
    if (!reply.ok) showError(reply.message);
    if (!reply.saved) return;
    i18n.setText(saved, 'Mentve: {path}', { path: reply.saved });
    saved.classList.remove('hidden');
  }

  // --- Events ---

  picker.accept = 'video/*,image/*,.mkv,.avi,.wmv,.flv,.ts,.m2ts,.mts,.heic,.heif,.avif,.ico,.tif,.tiff';
  picker.addEventListener('change', () => {
    open([...picker.files]);
    picker.value = '';
  });
  byId('choose').addEventListener('click', () => picker.click());
  byId('other').addEventListener('click', () => picker.click());

  main.addEventListener('dragover', (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    main.classList.add('dropping');
  });
  main.addEventListener('dragleave', (event) => {
    if (!main.contains(event.relatedTarget)) main.classList.remove('dropping');
  });
  main.addEventListener('drop', (event) => {
    event.preventDefault();
    main.classList.remove('dropping');
    open([...event.dataTransfer.files]);
  });

  fromSlider.addEventListener('input', () => seek(setRange('start', Number(fromSlider.value))));
  toSlider.addEventListener('input', () => seek(setRange('end', Number(toSlider.value))));
  for (const [input, edge] of [[fromInput, 'start'], [toInput, 'end']]) {
    input.addEventListener('change', () => {
      const time = parseTime(input.value);
      if (time === null) showRange();
      else seek(setRange(edge, time));
    });
  }
  byId('from-here').addEventListener('click', () => {
    if (video.currentTime >= range.end) range.end = duration;
    setRange('start', video.currentTime);
  });
  byId('to-here').addEventListener('click', () => {
    if (video.currentTime <= range.start) range.start = 0;
    setRange('end', video.currentTime);
  });
  playButton.addEventListener('click', () => {
    looping = true;
    video.currentTime = range.start;
    video.play();
  });

  form.addEventListener('input', ({ target }) => {
    if (target.name === 'converter-format') {
      formats[kind] = target.value;
      if (kind === 'video' && !touched) selectFirst();
    } else if (target.name === 'converter-preset') {
      Object.assign(values(), PRESETS[target.value]);
    } else {
      const name = Object.keys(fields).find((key) => fields[key] === target);
      if (!name) return;
      const isText = name === 'dither';
      values()[name] = target.type === 'checkbox' ? target.checked : isText ? target.value : Number(target.value);
    }
    showFields();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    convert();
  });
  byId('cancel').addEventListener('click', () => window.api.converter.cancel());
  saveAll.addEventListener('click', () => save(items.flatMap((item) => (item.output ? [item.output.id] : []))));
  window.api.converter.onProgress((progress) => {
    if (running) showProgress(progress);
  });
  window.addEventListener('languagechange-app', () => {
    if (kind === 'image') showFiles();
  });

  function show(visible) {
    main.classList.toggle('hidden', !visible);
    if (!visible) video.pause();
  }

  update();
  return { sidebar, show };
})();
