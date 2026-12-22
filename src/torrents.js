// The list of the torrent client running on the Pi, read through the gateway.
i18n.add({
  'Torrentek': 'Torrents',
  'Torrentek összesítése': 'Torrent summary',
  'Összesen': 'Total',
  'Letöltődik': 'Downloading',
  'Feltöltés sebessége': 'Upload speed',
  'Visszatöltve': 'Uploaded',
  'Ennyit töltöttél vissza ebből a torrentből': 'How much of this torrent you have uploaded back',
  'Letöltés sebessége': 'Download speed',
  'Szabad hely': 'Free space',
  'Beállítások': 'Settings',
  'Torrent beállítások': 'Torrent settings',
  'Feltöltési korlát': 'Upload limit',
  'Letöltési korlát': 'Download limit',
  'Egyszerre letöltődő torrentek': 'Torrents downloading at once',
  'Feltöltve összesen': 'Uploaded in total',
  'Letöltve összesen': 'Downloaded in total',
  'Összesített arány': 'Overall ratio',
  '{count} / {total}': '{count} of {total}',
  'Lefoglalt hely': 'Reserved space',
  'Lefoglalt hely gigabájtban': 'Reserved space in gigabytes',
  '{used} használt · ajánlott: {size} GB': '{used} used · recommended: {size} GB',
  'Szabad: {free}. A lefoglalt méret a Pi frissítése után látszik.': 'Free: {free}. The reserved size shows after the Pi is updated.',
  'Átméretezés {size} GB-ra. Közben a torrentek állhatnak, ne húzd ki a Pi-t.': 'Resizing to {size} GB. Torrents may pause meanwhile. Do not unplug the Pi.',
  'A lefoglalt hely mostantól {size} GB.': 'The reserved space is now {size} GB.',
  'Az átméretezés nem sikerült. A letöltések a korábbi tárhelyen maradtak.': 'Resizing failed. The downloads stayed in the previous space.',
  'Ajánlott: {size} GB': 'Recommended: {size} GB',
  '{min} és {max} GB között adható meg. Az ajánlott méret a torrentjeid teljes mérete és negyedével több, de legalább 15 GB.': 'Between {min} and {max} GB. The recommended size is the full size of your torrents plus a quarter, but at least 15 GB.',
  'Növeléskor a torrentek futnak tovább.': 'Torrents keep running while the space grows.',
  'Csökkentéskor a torrentek leállnak, amíg a Pi átmásolja a letöltéseket. Ez sok fájlnál hosszabb ideig tart.': 'When shrinking, torrents stop while the Pi copies the downloads. This takes longer with many files.',
  'Egész számot adj meg {min} és {max} között.': 'Enter a whole number between {min} and {max}.',
  'A tárhely átméretezéséhez frissíteni kell a Pi-n futó szolgáltatást.': 'To resize the space, the service on the Pi needs an update.',
  'Már folyamatban van egy átméretezés.': 'A resize is already in progress.',
  'Ekkora hely most nem foglalható le. Frissült a lehetséges legkisebb és legnagyobb méret.': 'This much space cannot be reserved now. The smallest and largest possible sizes were updated.',
  'A kisebbítéshez most nincs elég szabad hely a Pi-n, mert közben a réginek és az újnak is el kell férnie.': 'There is not enough free space on the Pi to shrink, because the old and the new space must both fit meanwhile.',
  'A Pi elutasította a kérést.': 'The Pi refused the request.',
  'Nincs korlát': 'No limit',
  'Egyéni: {speed}': 'Custom: {speed}',
  'Torrent hozzáadása': 'Add torrent',
  'Állapot': 'State',
  'Arány': 'Ratio',
  'Seedelve': 'Seeded for',
  'Seedel': 'Seeding',
  'Seedel, most senki nem kéri': 'Seeding, no one is asking now',
  'Letöltés, forrásra vár': 'Downloading, waiting for peers',
  'Sorban áll': 'Queued',
  'Leállítva': 'Stopped',
  'Ellenőrzés': 'Checking',
  'Hiányzó fájlok': 'Missing files',
  'Ismeretlen': 'Unknown',
  '{percent}% kész': '{percent}% done',
  '{count} perc': '{count} min',
  '{count} óra': '{count} h',
  '{count} nap': '{count} d',
  'Folytatás': 'Resume',
  'Leállítás': 'Stop',
  'Letöltés erre a gépre': 'Download to this computer',
  'Torrent és a letöltött fájlok törlése': 'Delete torrent and downloaded files',
  'Biztosan törlöd a torrentet és a letöltött fájljait a Pi-ről?': 'Delete the torrent and its downloaded files from the Pi?',
  'Az új .torrent fájlok automatikus átküldése a Letöltések mappából': 'Send new .torrent files from the Downloads folder automatically',
  'Csak akkor működik, amikor az alkalmazás fut. Csak olyasmit ossz meg, amihez jogod van.': 'Works only while the app is running. Only share what you have the right to share.',
  'Még nincs torrent. Húzz ide egy .torrent fájlt, vagy használd a Torrent hozzáadása gombot.': 'No torrents yet. Drop a .torrent file here or use the Add torrent button.',
  'A torrentekhez egytokenes kapcsolat kell.': 'Torrents need a connection with a token.',
  'A torrent kliens még nincs telepítve a szerverre.': 'The torrent client is not installed on the server yet.',
  'A torrent kliens most nem fut a szerveren.': 'The torrent client is not running on the server right now.',
  'Hozzáadva: {name}': 'Added: {name}',
  'Letöltve ide: {path}': 'Downloaded to: {path}',
  'Letöltés a gépre: {percent}%': 'Downloading to this computer: {percent}%',
  'Nem sikerült: {name}. {message}': 'Failed: {name}. {message}',
  'Hova mentsem?': 'Where should it be saved?',
  'Nincs kapcsolat a torrent klienssel.': 'There is no connection to the torrent client.',
  'A torrent kliens nem válaszolt.': 'The torrent client did not answer.',
  'A torrent kliens most nem érhető el.': 'The torrent client cannot be reached right now.',
  'A torrent kliens elutasította a belépést.': 'The torrent client refused the login.',
  'A torrent kliens elutasította a kérést.': 'The torrent client refused the request.',
  'Ez nem .torrent fájl.': 'This is not a .torrent file.',
  'A torrent kliens nem vette fel. Lehet, hogy már szerepel a listán.': 'The torrent client did not add it. It may already be on the list.',
  'A torrent kliens nem fogadta el ezt a fájlt.': 'The torrent client did not accept this file.',
  'Megszakadt a letöltés.': 'The download was interrupted.',
  'Még nincs kész fájl ebben a torrentben.': 'There is no finished file in this torrent yet.',
  'Ez a fájl már nincs meg a szerveren.': 'This file is no longer on the server.',
  'Már folyamatban van egy letöltés.': 'A download is already in progress.',
});

const torrents = (() => {
  const REFRESH_MS = 3000;
  const MB = 1024 * 1024;
  const GB = 1024 * MB;
  const LIMITS = [0, 1 * MB, 2 * MB, 5 * MB, 10 * MB];
  const ACTIVE = [1, 2, 3, 5];
  const LEAST_RECOMMENDED = 15;

  const STATES = {
    downloading: 'Letöltődik',
    forcedDL: 'Letöltődik',
    metaDL: 'Letöltődik',
    forcedMetaDL: 'Letöltődik',
    stalledDL: 'Letöltés, forrásra vár',
    queuedDL: 'Sorban áll',
    queuedUP: 'Sorban áll',
    uploading: 'Seedel',
    forcedUP: 'Seedel',
    stalledUP: 'Seedel, most senki nem kéri',
    stoppedDL: 'Leállítva',
    stoppedUP: 'Leállítva',
    checkingDL: 'Ellenőrzés',
    checkingUP: 'Ellenőrzés',
    checkingResumeData: 'Ellenőrzés',
    error: 'Hiba',
    missingFiles: 'Hiányzó fájlok',
  };

  const byId = (id) => document.getElementById(id);
  const main = byId('torrents-main');
  const sidebar = byId('torrents-sidebar');
  const rows = byId('torrents-rows');
  const table = byId('torrents-table');
  const empty = byId('torrents-empty');
  const error = byId('torrents-error');
  const notice = byId('torrents-notice');
  const addButton = byId('torrents-add');
  const settingsButton = byId('torrents-settings');
  const dialog = byId('torrents-dialog');
  const form = byId('torrents-form');
  const formError = byId('torrents-form-error');
  const saveButton = byId('torrents-dialog-save');
  const sizeField = byId('torrents-size-field');
  const sizeInput = byId('torrents-size');
  const sizeHint = byId('torrents-size-hint');
  const sizeEffect = byId('torrents-size-effect');
  const recommendedButton = byId('torrents-recommended');
  const upLimit = byId('torrents-up-limit');
  const downLimit = byId('torrents-down-limit');
  const active = byId('torrents-active');
  const stats = byId('torrents-stats');
  const watch = byId('torrents-watch');
  const cta = byId('torrents-connect');
  const progress = byId('torrents-progress');
  const progressText = byId('torrents-progress-text');
  const progressBar = byId('torrents-progress-bar');

  let connected = false;
  let connection = null;
  let visible = false;
  let timer = null;
  let run = 0;
  let downloading = false;
  let lastStatus = null;
  // The target of the resize that is running now, to report when it is done.
  let resizing = null;

  function formatSpeed(bytes) {
    return `${formatBytes(bytes)}/s`;
  }

  function formatDuration(seconds) {
    if (seconds < 3600) return i18n.t('{count} perc', { count: Math.floor(seconds / 60) });
    if (seconds < 86400) return i18n.t('{count} óra', { count: Math.floor(seconds / 3600) });
    return i18n.t('{count} nap', { count: Math.floor(seconds / 86400) });
  }

  function showError(message = '') {
    if (message) i18n.setMessage(error, message);
    error.classList.toggle('hidden', !message);
  }

  function showNotice(text, vars) {
    if (text) i18n.setText(notice, text, vars);
    notice.classList.toggle('hidden', !text);
  }

  function showEmpty(text) {
    table.classList.add('hidden');
    empty.classList.remove('hidden');
    i18n.setText(empty, text);
  }

  function cell(className, text = '') {
    const node = document.createElement('td');
    node.className = className;
    node.textContent = text;
    return node;
  }

  function actionButton(icon, label, handler, danger = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn icon-only${danger ? ' danger' : ''}`;
    button.title = i18n.t(label);
    button.setAttribute('aria-label', i18n.t(label));
    button.append(createIcon(icon));
    button.addEventListener('click', async () => {
      button.disabled = true;
      await handler();
      button.disabled = false;
    });
    return button;
  }

  async function act(action, hash) {
    const result = await window.api.torrents.act(action, hash);
    showError(result.ok ? '' : result.message);
    await refresh();
  }

  async function removeTorrent(torrent) {
    const confirmed = await askDelete(
      'Biztosan törlöd a torrentet és a letöltött fájljait a Pi-ről?',
      torrent.name,
    );
    if (confirmed) await act('remove', torrent.hash);
  }

  async function downloadTorrent(torrent) {
    if (downloading) return;
    downloading = true;
    showNotice();
    const result = await window.api.torrents.download(torrent.hash, i18n.t('Hova mentsem?'));
    downloading = false;
    progress.classList.add('hidden');
    showError(result.ok ? '' : result.message);
    if (result.ok && !result.canceled) showNotice('Letöltve ide: {path}', { path: result.path });
  }

  async function playTorrent(torrent) {
    showError(await player.openTorrent(torrent));
  }

  function createRow(torrent) {
    const row = document.createElement('tr');
    const stopped = torrent.state.startsWith('stopped');
    const done = torrent.progress === 1;

    const name = cell('torrent-name');
    const title = document.createElement('span');
    title.textContent = torrent.name;
    title.title = torrent.name;
    name.append(title);
    if (!done) {
      const bar = document.createElement('progress');
      bar.value = torrent.progress;
      bar.setAttribute('aria-label', i18n.t('{percent}% kész', { percent: Math.floor(torrent.progress * 100) }));
      name.append(bar);
    }

    const failed = torrent.state === 'error' || torrent.state === 'missingFiles';
    const state = cell(failed ? 'torrent-failed' : '');
    state.append(i18n.t(STATES[torrent.state] || 'Ismeretlen'));
    if (!done) {
      const detail = document.createElement('small');
      detail.textContent = `${Math.floor(torrent.progress * 100)}%${torrent.downloadSpeed ? ` · ${formatSpeed(torrent.downloadSpeed)}` : ''}`;
      state.append(detail);
    }
    state.title = state.textContent;

    const actions = cell('');
    const buttons = document.createElement('div');
    buttons.className = 'row-actions';
    if (done) buttons.append(actionButton('video', 'Lejátszás', () => playTorrent(torrent)));
    buttons.append(
      stopped
        ? actionButton('play', 'Folytatás', () => act('start', torrent.hash))
        : actionButton('pause', 'Leállítás', () => act('stop', torrent.hash)),
    );
    if (done) buttons.append(actionButton('download', 'Letöltés erre a gépre', () => downloadTorrent(torrent)));
    buttons.append(people.shareButton(() => ({ kind: 'torrent', path: torrent.hash }), torrent.name));
    buttons.append(actionButton('trash', 'Torrent és a letöltött fájlok törlése', () => removeTorrent(torrent), true));
    actions.append(buttons);

    const uploaded = cell('number', formatBytes(torrent.uploaded));
    uploaded.title = i18n.t('Ennyit töltöttél vissza ebből a torrentből');
    if (torrent.uploadSpeed) {
      const speed = document.createElement('small');
      speed.textContent = formatSpeed(torrent.uploadSpeed);
      uploaded.append(speed);
    }

    row.append(
      name,
      cell('number', formatBytes(torrent.size)),
      state,
      uploaded,
      cell('number', formatRatio(torrent.ratio)),
      cell('number', done ? formatDuration(torrent.seedingTime) : '–'),
      actions,
    );
    return row;
  }

  function fillSelect(select, values, value, describe) {
    const all = values.includes(value) ? values : [...values, value];
    select.replaceChildren(...all.map((item) => {
      const option = document.createElement('option');
      option.value = item;
      option.textContent = describe(item);
      return option;
    }));
    select.value = value;
  }

  function describeLimit(bytes) {
    if (!bytes) return i18n.t('Nincs korlát');
    return LIMITS.includes(bytes) ? formatSpeed(bytes) : i18n.t('Egyéni: {speed}', { speed: formatSpeed(bytes) });
  }

  // The full size of the torrents counts, not only what has been downloaded.
  function sizeRange({ torrents: list, space }) {
    const needed = list.reduce((sum, torrent) => sum + torrent.size, 0) / GB;
    const min = Math.min(space.size, Math.max(space.minimum, Math.ceil(needed) + (needed ? 1 : 0)));
    const wanted = Math.max(LEAST_RECOMMENDED, Math.ceil(needed * 1.25));
    return { min, max: space.maximum, recommended: Math.min(space.maximum, Math.max(min, wanted)) };
  }

  function formatRatio(ratio) {
    // Nothing has been downloaded yet.
    if (!Number.isFinite(ratio)) return '–';
    return ratio.toLocaleString(i18n.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function showStats(status) {
    const seeding = status.torrents.filter(({ state }) => ['uploading', 'stalledUP', 'forcedUP'].includes(state));
    byId('torrents-seeding').textContent = i18n.t('{count} / {total}', {
      count: seeding.length,
      total: status.torrents.length,
    });
    byId('torrents-uploaded').textContent = formatBytes(status.uploadedTotal);
    byId('torrents-downloaded').textContent = formatBytes(status.downloadedTotal);
    byId('torrents-ratio').textContent = formatRatio(status.ratio);

    const { space } = status;
    const known = Boolean(space?.size);
    byId('torrents-reserved').textContent = known ? `${space.size} GB` : '–';
    byId('torrents-space-bar').value = known ? space.used / (space.size * GB) : 0;
    byId('torrents-space-note').textContent = known
      ? i18n.t('{used} használt · ajánlott: {size} GB', {
        used: formatBytes(space.used),
        size: sizeRange(status).recommended,
      })
      : i18n.t('Szabad: {free}. A lefoglalt méret a Pi frissítése után látszik.', { free: formatBytes(status.free) });
    stats.classList.remove('hidden');
  }

  function showList(status) {
    lastStatus = status;
    byId('torrents-up').textContent = formatSpeed(status.uploadSpeed);
    byId('torrents-down').textContent = formatSpeed(status.downloadSpeed);
    byId('torrents-free').textContent = formatBytes(status.free);
    showStats(status);
    if (!status.torrents.length) {
      showEmpty('Még nincs torrent. Húzz ide egy .torrent fájlt, vagy használd a Torrent hozzáadása gombot.');
      return;
    }
    // After redrawing, the button that was focused should stay focused.
    const buttons = [...rows.querySelectorAll('button')];
    const focused = buttons.indexOf(document.activeElement);
    rows.replaceChildren(...status.torrents.map(createRow));
    if (focused >= 0) rows.querySelectorAll('button')[focused]?.focus();
    empty.classList.add('hidden');
    table.classList.remove('hidden');
  }

  async function refresh() {
    clearTimeout(timer);
    if (!connected || !visible) return;
    run += 1;
    const current = run;
    const result = await window.api.torrents.list();
    if (current !== run || !connected) return;
    const target = result.space?.target ?? null;
    if (target !== null) {
      showNotice('Átméretezés {size} GB-ra. Közben a torrentek állhatnak, ne húzd ki a Pi-t.', { size: target });
    } else if (resizing !== null && result.ok && result.space) {
      if (result.space.error) {
        showNotice();
        showError('Az átméretezés nem sikerült. A letöltések a korábbi tárhelyen maradtak.');
      } else {
        showNotice('A lefoglalt hely mostantól {size} GB.', { size: result.space.size });
      }
    }
    if (target !== null || result.space) resizing = target;
    addButton.disabled = target !== null;
    settingsButton.disabled = target !== null || !result.ok;

    if (target !== null) {
      showError();
    } else if (result.ok) {
      showList(result);
      if (error.dataset.source === 'list') showError();
    } else {
      showError(result.message);
    }
    error.dataset.source = result.ok ? '' : 'list';
    if (visible) timer = setTimeout(refresh, REFRESH_MS);
  }

  // result: the torrent part of the gateway.connect reply, or nothing.
  function setConnection(result) {
    run += 1;
    clearTimeout(timer);
    connected = Boolean(result?.ok);
    connection = result || null;
    lastStatus = null;
    addButton.disabled = !connected;
    settingsButton.disabled = true;
    stats.classList.add('hidden');
    resizing = null;
    if (dialog.open) dialog.close();
    cta.classList.toggle('hidden', Boolean(result));
    showError();
    showNotice();
    ['torrents-up', 'torrents-down', 'torrents-free'].forEach((id) => { byId(id).textContent = '–'; });
    if (!connected) {
      rows.replaceChildren();
      if (!result) showEmpty('A torrentekhez egytokenes kapcsolat kell.');
      else if (result.installed) showEmpty('A torrent kliens most nem fut a szerveren.');
      else showEmpty('A torrent kliens még nincs telepítve a szerverre.');
    }
    refresh();
  }

  function show(value) {
    visible = value;
    main.classList.toggle('hidden', !value);
    if (value) refresh();
    else clearTimeout(timer);
  }

  function reportAdded(results) {
    const failed = results.find((result) => !result.ok);
    const added = results.filter((result) => result.ok).map((result) => result.name);
    showNotice(added.length ? 'Hozzáadva: {name}' : '', { name: added.join(', ') });
    showError(failed
      ? i18n.t('Nem sikerült: {name}. {message}', { name: failed.name, message: i18n.message(failed.message) })
      : '');
    refresh();
  }

  cta.addEventListener('click', () => openSettings());
  addButton.addEventListener('click', async () => {
    const result = await window.api.torrents.add(i18n.t('Torrent hozzáadása'));
    if (!result.ok) showError(result.message);
    else if (result.results.length) reportAdded(result.results);
  });

  main.addEventListener('dragover', (event) => {
    if (!connected || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    main.classList.add('dropping');
  });
  main.addEventListener('dragleave', (event) => {
    if (!main.contains(event.relatedTarget)) main.classList.remove('dropping');
  });
  main.addEventListener('drop', async (event) => {
    event.preventDefault();
    main.classList.remove('dropping');
    if (!connected) return;
    const results = [];
    for (const file of [...event.dataTransfer.files]) {
      const result = await window.api.torrents.addData(file);
      results.push({ name: file.name, ...result });
    }
    if (results.length) reportAdded(results);
  });

  function showSizeEffect() {
    const { space } = lastStatus;
    const size = Number(sizeInput.value);
    const changed = space?.size && Number.isInteger(size) && size !== space.size;
    sizeEffect.classList.toggle('hidden', !changed);
    if (!changed) return;
    i18n.setText(sizeEffect, size > space.size
      ? 'Növeléskor a torrentek futnak tovább.'
      : 'Csökkentéskor a torrentek leállnak, amíg a Pi átmásolja a letöltéseket. Ez sok fájlnál hosszabb ideig tart.');
  }

  function showFormError(text, vars) {
    if (text) formError.textContent = i18n.message(i18n.t(text, vars));
    formError.classList.toggle('hidden', !text);
  }

  settingsButton.addEventListener('click', async () => {
    const values = await window.api.torrents.settings();
    if (!values.ok) {
      showError(values.message);
      return;
    }
    if (!lastStatus) return;
    const known = Boolean(lastStatus.space?.size);
    sizeField.disabled = !known;
    recommendedButton.classList.toggle('hidden', !known);
    if (known) {
      const { min, max, recommended } = sizeRange(lastStatus);
      sizeInput.min = min;
      sizeInput.max = max;
      sizeInput.value = lastStatus.space.size;
      i18n.setText(recommendedButton, 'Ajánlott: {size} GB', { size: recommended });
      recommendedButton.dataset.size = recommended;
      i18n.setText(sizeHint, '{min} és {max} GB között adható meg. Az ajánlott méret a torrentjeid teljes mérete és negyedével több, de legalább 15 GB.', { min, max });
    } else {
      sizeInput.value = '';
      i18n.setText(sizeHint, 'A tárhely átméretezéséhez frissíteni kell a Pi-n futó szolgáltatást.');
    }
    showSizeEffect();
    fillSelect(upLimit, LIMITS, lastStatus.uploadLimit, describeLimit);
    fillSelect(downLimit, LIMITS, lastStatus.downloadLimit, describeLimit);
    fillSelect(active, ACTIVE, values.activeDownloads, (count) => (count < 0 ? i18n.t('Nincs korlát') : String(count)));
    showFormError();
    dialog.showModal();
  });

  sizeInput.addEventListener('input', () => {
    showFormError();
    showSizeEffect();
  });
  recommendedButton.addEventListener('click', () => {
    sizeInput.value = recommendedButton.dataset.size;
    showSizeEffect();
  });
  byId('torrents-dialog-cancel').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const size = Number(sizeInput.value);
    const resizes = !sizeField.disabled && size !== lastStatus.space?.size;
    const [min, max] = [Number(sizeInput.min), Number(sizeInput.max)];
    if (resizes && (!Number.isInteger(size) || size < min || size > max)) {
      showFormError('Egész számot adj meg {min} és {max} között.', { min, max });
      return;
    }
    saveButton.disabled = true;
    let result = await window.api.torrents.saveSettings({
      uploadLimit: Number(upLimit.value),
      downloadLimit: Number(downLimit.value),
      activeDownloads: Number(active.value),
    });
    if (result.ok && resizes) {
      result = await window.api.torrents.resize(size);
      if (result.ok) resizing = size;
    }
    saveButton.disabled = false;
    if (result.ok) dialog.close();
    else showFormError(result.message);
    refresh();
  });

  watch.addEventListener('change', async () => {
    const result = await window.api.torrents.setWatching(watch.checked);
    watch.checked = result.watching;
    showFormError(result.ok ? '' : result.message);
  });
  window.api.torrents.getWatching().then(({ watching }) => { watch.checked = watching; });
  window.api.torrents.onAutoAdded((result) => reportAdded([result]));

  window.api.torrents.onDownloadProgress(({ done, total }) => {
    if (!downloading) return;
    progress.classList.remove('hidden');
    i18n.setText(progressText, 'Letöltés a gépre: {percent}%', { percent: total ? Math.floor((done / total) * 100) : 100 });
    progressBar.value = total ? done / total : 1;
  });
  byId('torrents-progress-cancel').addEventListener('click', () => window.api.torrents.cancelDownload());

  window.addEventListener('languagechange-app', () => {
    if (lastStatus) showList(lastStatus);
  });

  setConnection();
  return { main, sidebar, show, setConnection, formatSpeed, formatRatio, get connection() { return connection; } };
})();
