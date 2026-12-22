// Playing films in the app: from the buckets and from the downloaded torrents.
i18n.add({
  'Lejátszás': 'Play',
  '{name} lejátszása': 'Play {name}',
  'Szünet': 'Pause',
  'Hang': 'Audio',
  'Hangerő': 'Volume',
  'Felirat': 'Subtitles',
  'Nincs felirat': 'No subtitles',
  'Videó': 'Video',
  'Lejátszás helye': 'Playback position',
  '10 másodperccel vissza': 'Back 10 seconds',
  '10 másodperccel előre': 'Forward 10 seconds',
  'Teljes képernyő': 'Full screen',
  'Kilépés a teljes képernyőből': 'Exit full screen',
  '{number}. hangsáv': 'Audio track {number}',
  '{number}. felirat': 'Subtitle {number}',
  'Film megnyitása…': 'Opening the film…',
  'A kép átalakítása menet közben zajlik, ez jobban terheli a gépet.': 'The picture is being converted while playing, which uses more of this computer.',
  'Megszakadt a lejátszás. Ellenőrizd a kapcsolatot, majd indítsd újra a filmet.': 'Playback was interrupted. Check the connection, then start the film again.',
  'A lejátszáshoz hiányzik az ffmpeg. Futtasd az npm install parancsot az alkalmazás mappájában.': 'Playback needs ffmpeg, which is missing. Run npm install in the app folder.',
  'A torrentek lejátszásához frissíteni kell a Pi-n futó szolgáltatást.': 'To play torrents, the service on the Pi needs an update.',
  'Ebben a torrentben nincs lejátszható videó.': 'There is no playable video in this torrent.',
  'Ez a fájl nem játszható le. Lehet, hogy sérült.': 'This file cannot be played. It may be damaged.',
  'Ez a film már nincs megnyitva.': 'This film is no longer open.',
});

ICONS.volume = '<path class="tone" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9.3c1.3 1.6 1.3 3.8 0 5.4M18.3 6.8c2.7 3 2.7 7.4 0 10.4"/>';

const player = (() => {
  const VIDEO = /\.(mp4|m4v|mov|mkv|webm|avi|wmv|mpe?g)$/i;
  const LANGUAGES = { hu: ['hu', 'hun'], en: ['en', 'eng'] };
  const POSITIONS_KEY = 'home-server-positions';
  const VOLUME_KEY = 'home-server-volume';
  const MAX_POSITIONS = 200;
  const STEP = 10;
  const HIDE_MS = 3000;
  const RETRY_MS = 15000;
  // This many seconds are loaded ahead, and kept from what was already played.
  const AHEAD = 45;
  const BEHIND = 30;

  let dialog = null;
  let ui = null;
  // The open film, and the playback that is running now.
  let film = null;
  let stream = null;
  let run = 0;
  let hideTimer = null;
  let dragging = false;

  function isVideo(name) {
    return VIDEO.test(name);
  }

  function readPositions() {
    try {
      return JSON.parse(localStorage.getItem(POSITIONS_KEY)) || {};
    } catch {
      return {};
    }
  }

  function savePosition(time) {
    if (!film?.opened) return;
    const { [film.key]: _old, ...positions } = readPositions();
    // At the very beginning and during the credits there is nothing to resume.
    if (time > 30 && time < film.duration * 0.95) positions[film.key] = Math.floor(time);
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(Object.fromEntries(
      Object.entries(positions).slice(-MAX_POSITIONS),
    )));
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const [hours, minutes, rest] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
    const two = (value) => String(value).padStart(2, '0');
    return hours ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
  }

  function currentTime() {
    return stream ? stream.offset + ui.video.currentTime : film?.startAt || 0;
  }

  function showMessage(text, isError = false) {
    if (text) i18n.setMessage(ui.message, text);
    ui.message.classList.toggle('hidden', !text);
    ui.message.classList.toggle('error', isError);
  }

  function showTime(time = currentTime()) {
    const duration = film?.duration || 0;
    ui.seek.max = duration || 1;
    if (!dragging) ui.seek.value = time;
    ui.seek.style.setProperty('--done', `${duration ? (Math.min(time, duration) / duration) * 100 : 0}%`);
    ui.seek.setAttribute('aria-valuetext', formatTime(time));
    ui.time.textContent = `${formatTime(time)} / ${duration ? formatTime(duration) : '–'}`;
  }

  function setButton(button, icon, label) {
    button.replaceChildren(createIcon(icon));
    i18n.setText(button, label, null, 'title');
    i18n.setText(button, label, null, 'aria-label');
  }

  function showPlaying() {
    const paused = ui.video.paused;
    setButton(ui.play, paused ? 'play' : 'pause', paused ? 'Lejátszás' : 'Szünet');
    wake();
  }

  // During playback the controls disappear while the mouse does not move.
  function wake() {
    clearTimeout(hideTimer);
    setIdle(false);
    hideTimer = setTimeout(() => {
      if (!ui.video.paused && !ui.bar.contains(document.activeElement?.closest('select'))) setIdle(true);
    }, HIDE_MS);
  }

  // --- Subtitles ------------------------------------------------------------------

  function toSeconds(text) {
    return text.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  }

  // The single paragraphs of an SRT or WebVTT subtitle.
  function parseCue(block) {
    const match = /((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n([\s\S]+)/.exec(block);
    if (!match) return null;
    const text = match[3].replace(/\{\\[^}]*\}/g, '').replace(/<(?!\/?[ibu]>)[^>]*>/gi, '').trim();
    return text ? { from: toSeconds(match[1]), to: toSeconds(match[2]), text } : null;
  }

  // While the controls are visible, the subtitles go above them.
  function cueLine() {
    return dialog.classList.contains('idle') ? -2 : -4;
  }

  function setIdle(idle) {
    if (dialog.classList.contains('idle') === idle) return;
    dialog.classList.toggle('idle', idle);
    // A subtitle that is already visible moves to its new place only when it is added again.
    for (const cue of [...(ui.track.cues || [])]) {
      ui.track.removeCue(cue);
      cue.line = cueLine();
      ui.track.addCue(cue);
    }
  }

  function addCues(blocks, shift) {
    for (const block of blocks) {
      const cue = parseCue(block);
      if (!cue || cue.to + shift <= 0 || cue.to <= cue.from) continue;
      const shown = new VTTCue(Math.max(0, cue.from + shift), cue.to + shift, cue.text);
      shown.line = cueLine();
      ui.track.addCue(shown);
    }
  }

  function clearCues() {
    [...(ui.track.cues || [])].forEach((cue) => ui.track.removeCue(cue));
  }

  async function loadSubtitleFile(index) {
    const { id } = film;
    film.files[index] ??= window.api.player.subtitle(id, index);
    const result = await film.files[index];
    if (film?.id !== id || film.subtitle !== `file:${index}`) return;
    if (!result.ok) {
      delete film.files[index];
      showMessage(result.message, true);
      return;
    }
    clearCues();
    addCues(result.text.replace(/\r\n?/g, '\n').split(/\n{2,}/), -stream.offset);
  }

  window.api.player.onCues(({ stream: id, text }) => {
    if (stream?.id !== id) return;
    stream.cues += text;
    // ffmpeg sends a subtitle in one piece, with a line break at the end. An empty line comes only before the next one.
    if (!stream.cues.endsWith('\n')) return;
    addCues(stream.cues.split('\n\n'), stream.cueShift);
    stream.cues = '';
  });

  // --- Playback -------------------------------------------------------------------

  const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

  function once(target, name) {
    return new Promise((resolve) => { target.addEventListener(name, resolve, { once: true }); });
  }

  function bufferedEnd() {
    const { buffered } = ui.video;
    return buffered.length ? buffered.end(buffered.length - 1) : 0;
  }

  async function dropPlayed(buffer) {
    const { buffered, currentTime: now } = ui.video;
    if (!buffered.length || now - buffered.start(0) < BEHIND * 2) return;
    buffer.remove(0, now - BEHIND);
    await once(buffer, 'updateend');
  }

  async function append(target, buffer, data) {
    while (target === stream) {
      try {
        buffer.appendBuffer(data);
        await once(buffer, 'updateend');
        return;
      } catch (error) {
        // At high resolutions the buffer can fill up earlier: wait until some of it is used.
        if (error.name !== 'QuotaExceededError') throw error;
        await sleep(500);
        if (target === stream) await dropPlayed(buffer);
      }
    }
  }

  // Loads the film in pieces, always just a little ahead of the playback.
  async function feed(target, { url, type }) {
    const media = new MediaSource();
    const address = URL.createObjectURL(media);
    ui.video.src = address;
    await once(media, 'sourceopen');
    URL.revokeObjectURL(address);
    if (target !== stream) return;
    if (film.duration) media.duration = film.duration - target.offset;
    const buffer = media.addSourceBuffer(type);
    const response = await fetch(url, { signal: target.abort.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const reader = response.body.getReader();
    let placed = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (target !== stream) return;
      if (done) break;
      await append(target, buffer, value);
      if (target !== stream) return;
      if (!placed && ui.video.buffered.length) {
        // The stream starts at the keyframe before the requested place, then jumps to the exact place.
        ui.video.currentTime = Math.max(target.skip, ui.video.buffered.start(0));
        placed = true;
      }
      while (target === stream && bufferedEnd() - ui.video.currentTime > AHEAD) await sleep(500);
      if (target !== stream) return;
      await dropPlayed(buffer);
    }
    if (target === stream && media.readyState === 'open') media.endOfStream();
  }

  function leaveStream() {
    stream?.abort.abort();
    stream = null;
  }

  async function start(time) {
    if (!film?.opened) return;
    run += 1;
    const token = run;
    const limit = film.duration ? Math.max(0, film.duration - 2) : 0;
    const target = Math.min(Math.max(0, time), limit);
    film.startAt = target;
    leaveStream();
    ui.video.pause();
    showTime(target);
    dialog.classList.add('loading');

    const embedded = film.subtitle.startsWith('track:') ? Number(film.subtitle.slice(6)) : null;
    const result = await window.api.player.start({
      id: film.id,
      time: target,
      audio: Number(ui.audio.value) || 0,
      subtitle: embedded,
      convert: film.convert,
    });
    if (token !== run) return;
    if (!result.ok) {
      dialog.classList.remove('loading');
      showMessage(result.message, true);
      return;
    }
    if (!MediaSource.isTypeSupported(result.type) && convertInstead()) return;
    const next = {
      id: result.stream,
      offset: result.offset,
      cueShift: result.cueShift,
      skip: target - result.offset,
      startedAt: Date.now(),
      cues: '',
      abort: new AbortController(),
    };
    stream = next;
    clearCues();
    feed(next, result).catch((error) => {
      if (next !== stream) return;
      console.warn('Playback:', error.message);
      onFailure();
    });
    if (film.subtitle.startsWith('file:')) loadSubtitleFile(Number(film.subtitle.slice(5)));
    ui.video.play().catch(() => {});
  }

  // If this machine cannot draw the picture of the film, try again converted to H.264.
  function convertInstead() {
    if (!film?.opened || film.convert) return false;
    film.convert = true;
    start(stream ? currentTime() : film.startAt);
    return true;
  }

  function onFailure() {
    if (!stream || !ui.video.getAttribute('src')) return;
    dialog.classList.remove('loading');
    if (ui.video.error?.code >= MediaError.MEDIA_ERR_DECODE && convertInstead()) return;
    savePosition(currentTime());
    // The server can close the connection during a long pause, then playback resumes by itself.
    if (Date.now() - stream.startedAt > RETRY_MS) {
      start(currentTime());
      return;
    }
    showMessage('Megszakadt a lejátszás. Ellenőrizd a kapcsolatot, majd indítsd újra a filmet.', true);
  }

  function onEnded() {
    // If it ran out well before the end, the connection was lost.
    if (film?.duration && currentTime() < film.duration - 30) onFailure();
    else if (film?.opened) savePosition(film.duration);
  }

  function togglePlay() {
    if (!stream) return;
    if (ui.video.ended) start(0);
    else if (ui.video.paused) ui.video.play().catch(() => {});
    else ui.video.pause();
  }

  // Jumps at once within what is loaded, anywhere else starts a new playback.
  function seek(time) {
    if (!film?.opened) return;
    if (stream) {
      const local = time - stream.offset;
      const { buffered } = ui.video;
      for (let index = 0; index < buffered.length; index += 1) {
        if (local >= buffered.start(index) && local < buffered.end(index) - 1) {
          ui.video.currentTime = local;
          showTime(time);
          return;
        }
      }
    }
    start(time);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else ui.stage.requestFullscreen();
  }

  // --- Audio tracks, subtitles ----------------------------------------------------

  function languageName(code) {
    if (!code || code === 'und') return '';
    try {
      const name = new Intl.DisplayNames([i18n.locale], { type: 'language' }).of(code);
      return name.charAt(0).toUpperCase() + name.slice(1);
    } catch {
      return code;
    }
  }

  function trackLabel(track, position, fallback) {
    const parts = [languageName(track.language), track.title].filter(Boolean);
    return parts.join(' · ') || i18n.t(fallback, { number: position + 1 });
  }

  function isOwnLanguage(track) {
    return LANGUAGES[i18n.language].includes(track.language.toLowerCase());
  }

  function fillTracks({ audio, subtitles, subtitleFiles }) {
    ui.audio.replaceChildren(...audio.map((track, position) => (
      new Option(trackLabel(track, position, '{number}. hangsáv'), track.index)
    )));
    ui.audioLabel.classList.toggle('hidden', audio.length < 2);
    const chosen = audio.find(isOwnLanguage) || audio.find((track) => track.isDefault) || audio[0];
    if (chosen) ui.audio.value = chosen.index;

    ui.subtitle.replaceChildren(
      new Option(i18n.t('Nincs felirat'), ''),
      ...subtitleFiles.map((name, index) => new Option(name, `file:${index}`)),
      ...subtitles.map((track, position) => (
        new Option(trackLabel(track, position, '{number}. felirat'), `track:${track.index}`)
      )),
    );
    ui.subtitleLabel.classList.toggle('hidden', ui.subtitle.options.length < 2);

    // For a film in a foreign language, subtitles in the user's language turn on by themselves.
    film.subtitle = '';
    if (!chosen || !isOwnLanguage(chosen)) {
      const own = subtitles.find((track) => isOwnLanguage(track) && !/forced/i.test(track.title));
      if (subtitleFiles.length) film.subtitle = 'file:0';
      else if (own) film.subtitle = `track:${own.index}`;
    }
    ui.subtitle.value = film.subtitle;
  }

  async function changeSubtitle() {
    const before = film.subtitle;
    film.subtitle = ui.subtitle.value;
    showMessage('');
    // ffmpeg sends the subtitles inside the film together with the picture, so it has to be restarted for them.
    if (film.subtitle.startsWith('track:') || (before.startsWith('track:') && film.subtitle)) {
      start(currentTime());
      return;
    }
    clearCues();
    if (film.subtitle && stream) await loadSubtitleFile(Number(film.subtitle.slice(5)));
  }

  // --- Window ---------------------------------------------------------------------

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'player';
    dialog.innerHTML = `
      <div class="player-stage">
        <video></video>
        <div class="player-spinner" aria-hidden="true"></div>
        <div class="player-top">
          <strong class="player-title"></strong>
          <button type="button" class="btn icon-only" data-ui="close"></button>
        </div>
        <p class="player-message hidden" role="status"></p>
        <div class="player-bar">
          <input type="range" class="player-seek" min="0" max="1" step="1" value="0" />
          <div class="player-controls">
            <button type="button" class="btn icon-only primary" data-ui="play"></button>
            <button type="button" class="btn" data-ui="back">−10</button>
            <button type="button" class="btn" data-ui="forward">+10</button>
            <span class="player-time"></span>
            <span class="spacer"></span>
            <label class="hidden"><span></span><select data-ui="video"></select></label>
            <label class="hidden"><span></span><select data-ui="audio"></select></label>
            <label class="hidden"><span></span><select data-ui="subtitle"></select></label>
            <label class="player-volume"><input type="range" min="0" max="1" step="0.05" /></label>
            <button type="button" class="btn icon-only" data-ui="fullscreen"></button>
          </div>
        </div>
      </div>
    `;
    const find = (selector) => dialog.querySelector(selector);
    // A dialog cannot be full screen, but its content can.
    ui = {
      stage: find('.player-stage'),
      video: find('video'),
      title: find('.player-title'),
      message: find('.player-message'),
      bar: find('.player-bar'),
      seek: find('.player-seek'),
      time: find('.player-time'),
      play: find('[data-ui="play"]'),
      videos: find('[data-ui="video"]'),
      audio: find('[data-ui="audio"]'),
      subtitle: find('[data-ui="subtitle"]'),
      volume: find('.player-volume input'),
      fullscreen: find('[data-ui="fullscreen"]'),
    };
    ui.videosLabel = ui.videos.closest('label');
    ui.audioLabel = ui.audio.closest('label');
    ui.subtitleLabel = ui.subtitle.closest('label');
    ui.track = ui.video.addTextTrack('subtitles');
    ui.track.mode = 'showing';

    i18n.setText(ui.videosLabel.firstElementChild, 'Videó');
    i18n.setText(ui.audioLabel.firstElementChild, 'Hang');
    i18n.setText(ui.subtitleLabel.firstElementChild, 'Felirat');
    i18n.setText(ui.seek, 'Lejátszás helye', null, 'aria-label');
    i18n.setText(ui.volume, 'Hangerő', null, 'aria-label');
    i18n.setText(ui.volume, 'Hangerő', null, 'title');
    ui.volume.before(createIcon('volume'));
    setButton(find('[data-ui="close"]'), 'close', 'Bezárás');
    setButton(ui.play, 'play', 'Lejátszás');
    setButton(ui.fullscreen, 'maximize', 'Teljes képernyő');
    for (const [name, label] of [['back', '10 másodperccel vissza'], ['forward', '10 másodperccel előre']]) {
      i18n.setText(find(`[data-ui="${name}"]`), label, null, 'title');
      i18n.setText(find(`[data-ui="${name}"]`), label, null, 'aria-label');
    }

    find('[data-ui="close"]').addEventListener('click', () => dialog.close());
    find('[data-ui="back"]').addEventListener('click', () => seek(currentTime() - STEP));
    find('[data-ui="forward"]').addEventListener('click', () => seek(currentTime() + STEP));
    ui.play.addEventListener('click', togglePlay);
    ui.fullscreen.addEventListener('click', toggleFullscreen);
    ui.video.addEventListener('click', togglePlay);
    ui.video.addEventListener('dblclick', toggleFullscreen);
    ui.videos.addEventListener('change', () => {
      savePosition(currentTime());
      openVideo(film.list[ui.videos.selectedIndex], film.list);
    });
    ui.audio.addEventListener('change', () => start(currentTime()));
    ui.subtitle.addEventListener('change', changeSubtitle);

    ui.seek.addEventListener('input', () => {
      dragging = true;
      showTime(Number(ui.seek.value));
    });
    ui.seek.addEventListener('change', () => {
      dragging = false;
      seek(Number(ui.seek.value));
    });

    const volume = Number(localStorage.getItem(VOLUME_KEY) ?? 1);
    ui.video.volume = volume >= 0 && volume <= 1 ? volume : 1;
    ui.volume.value = ui.video.volume;
    ui.volume.addEventListener('input', () => {
      ui.video.volume = Number(ui.volume.value);
      localStorage.setItem(VOLUME_KEY, ui.volume.value);
    });

    let lastSaved = 0;
    ui.video.addEventListener('timeupdate', () => {
      if (!stream) return;
      if (!dragging) showTime();
      if (Date.now() - lastSaved > 5000) {
        lastSaved = Date.now();
        savePosition(currentTime());
      }
    });
    ui.video.addEventListener('playing', () => {
      dialog.classList.remove('loading');
      showMessage('');
    });
    ui.video.addEventListener('waiting', () => dialog.classList.add('loading'));
    ui.video.addEventListener('play', showPlaying);
    ui.video.addEventListener('pause', showPlaying);
    ui.video.addEventListener('error', onFailure);
    ui.video.addEventListener('ended', onEnded);

    dialog.addEventListener('pointermove', wake);
    dialog.addEventListener('keydown', onKey);
    dialog.addEventListener('close', release);
    document.addEventListener('fullscreenchange', () => {
      const full = Boolean(document.fullscreenElement);
      setButton(ui.fullscreen, full ? 'restore' : 'maximize', full ? 'Kilépés a teljes képernyőből' : 'Teljes képernyő');
    });
    document.body.append(dialog);
  }

  function onKey(event) {
    wake();
    if (event.ctrlKey || event.altKey || event.metaKey || event.target.closest('select')) return;
    const actions = {
      ArrowLeft: () => seek(currentTime() - STEP),
      ArrowRight: () => seek(currentTime() + STEP),
      f: toggleFullscreen,
    };
    // On a button, the space key presses the button itself.
    if (!event.target.closest('button')) actions[' '] = togglePlay;
    if (event.target === ui.volume) return;
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  function stopVideo() {
    run += 1;
    leaveStream();
    ui.video.pause();
    ui.video.removeAttribute('src');
    ui.video.load();
    clearCues();
  }

  function release() {
    clearTimeout(hideTimer);
    savePosition(currentTime());
    const id = film?.id;
    film = null;
    stopVideo();
    if (document.fullscreenElement) document.exitFullscreen();
    if (id) window.api.player.close(id);
  }

  async function openVideo(item, list) {
    if (!dialog) build();
    stopVideo();
    const token = run;
    film = {
      key: item.key, list, opened: false, duration: 0, subtitle: '', files: {}, startAt: 0,
    };
    ui.title.textContent = item.title;
    ui.videos.replaceChildren(...list.map((other) => new Option(other.title, other.key)));
    ui.videos.selectedIndex = list.indexOf(item);
    ui.videosLabel.classList.toggle('hidden', list.length < 2);
    ui.audioLabel.classList.add('hidden');
    ui.subtitleLabel.classList.add('hidden');
    showTime(0);
    showMessage('Film megnyitása…');
    dialog.classList.add('loading');
    if (!dialog.open) dialog.showModal();
    wake();
    ui.play.focus();

    const result = await window.api.player.open(item.source);
    if (token !== run) {
      if (result.ok) window.api.player.close(result.id);
      return;
    }
    if (!result.ok) {
      dialog.classList.remove('loading');
      showMessage(result.message, true);
      return;
    }
    Object.assign(film, { id: result.id, duration: result.duration, convert: result.mustConvert, opened: true });
    fillTracks(result);
    showMessage(film.convert ? 'A kép átalakítása menet közben zajlik, ez jobban terheli a gépet.' : '');
    await start(readPositions()[film.key] || 0);
  }

  function openObject(bucket, obj) {
    const item = {
      key: `minio:${bucket}/${obj.key}`,
      title: obj.name,
      source: { bucket, key: obj.key, size: obj.size },
    };
    return openVideo(item, [item]);
  }

  // Returns an error message if there is nothing to play in the torrent.
  async function openTorrent({ hash }) {
    const result = await window.api.player.videos(hash);
    if (!result.ok) return result.message;
    const list = result.videos.map(({ name, title }) => ({
      key: `torrent:${hash}/${name}`,
      title,
      source: { hash, name },
    }));
    openVideo(list[0], list);
    return '';
  }

  function close() {
    if (dialog?.open) dialog.close();
  }

  // The button in the list of files, in place of the film's picture.
  function createThumb(bucket, obj) {
    if (!isVideo(obj.name) || !obj.size) return null;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thumb play-thumb';
    button.append(createIcon('video'));
    button.title = i18n.t('Lejátszás');
    button.setAttribute('aria-label', i18n.t('{name} lejátszása', { name: obj.name }));
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openObject(bucket, obj);
    });
    return button;
  }

  return { isVideo, createThumb, openTorrent, close };
})();
