// The Node.js projects running on the Pi, controlled through the gateway.
i18n.add({
  'Projektek': 'Projects',
  'Fut': 'Running',
  'Memória': 'Memory',
  'Fut ideje': 'Running for',
  'Projekt feltöltése': 'Upload project',
  'Melyik mappát töltsem fel?': 'Which folder should be uploaded?',
  'Csomagok telepítése': 'Installing packages',
  'Újraindításra vár': 'Waiting to restart',
  'Befejeződött': 'Finished',
  'Leállt hibával': 'Stopped with an error',
  'Nem sikerült telepíteni a csomagokat.': 'The packages could not be installed.',
  'Nem sikerült a build parancs.': 'The build command failed.',
  'Többször egymás után leállt.': 'It stopped several times in a row.',
  'Nem sikerült a fájlok másolása.': 'The files could not be copied.',
  '{count}. újraindulás': 'Restart no. {count}',
  '{count} mp': '{count} s',
  'Elindítás': 'Start',
  'Újraindítás': 'Restart',
  'Frissítés: új változat feltöltése': 'Update: upload a new version',
  'Projekt törlése': 'Delete project',
  'Biztosan törlöd a projektet a Pi-ről, az adataival együtt?': 'Delete the project from the Pi, along with its data?',
  'Napló: {name}': 'Log: {name}',
  'Napló megnyitása: {name}': 'Open log: {name}',
  'Napló bezárása': 'Close log',
  'Napló': 'Log',
  'Még nincs mit mutatni.': 'Nothing to show yet.',
  'Csomagok telepítése…': 'Installing packages…',
  'Build futtatása…': 'Running build…',
  'Elindult.': 'Started.',
  'Leállítva.': 'Stopped.',
  'Túl sok memóriát használt, ezért leállt.': 'It used too much memory, so it was stopped.',
  'Kilépett, kód: {code}': 'Exited, code: {code}',
  'Újraindítás {count} másodperc múlva.': 'Restarting in {count} seconds.',
  'A projektekhez egytokenes kapcsolat kell.': 'Projects need a connection with a token.',
  'A projektek futtatója még nincs telepítve a szerverre.': 'The project runner is not installed on the server yet.',
  'A projektek futtatója most nem fut a szerveren.': 'The project runner is not running on the server right now.',
  'Még nincs projekt. Tölts fel egy mappát, amelyben Node.js program van, például egy Discord bot.': 'No projects yet. Upload a folder with a Node.js program in it, for example a Discord bot.',
  'A node_modules mappa kimarad, a csomagokat a Pi telepíti. A .env fájl is átkerül.': 'The node_modules folder is left out, the Pi installs the packages. The .env file is uploaded too.',
  'Feltöltés a Pi-re: {percent}%': 'Uploading to the Pi: {percent}%',
  'Feltöltve. A napló mutatja, hogyan indul.': 'Uploaded. The log shows how it starts.',
  'A program által módosított fájlok a Pi-n lévő változatban maradtak: {files}': 'Files changed by the program kept their version on the Pi: {files}',
  'Kimaradt: {files}': 'Left out: {files}',
  '{files} és még {count}': '{files} and {count} more',
  'A futtató elutasította a belépést. Kapcsolódj újra a szerverhez.': 'The runner refused the login. Connect to the server again.',
  'Ezen a projekten éppen dolgozik a Pi, próbáld újra egy kicsit később.': 'The Pi is working on this project, try again a little later.',
  'Ez a projekt már nincs meg a Pi-n.': 'This project is no longer on the Pi.',
  'Ez a mappanév nem használható projektnévnek.': 'This folder name cannot be used as a project name.',
  'Már van ilyen nevű projekt. Az újabb változatot a sorában lévő Frissítés gombbal töltsd fel.': 'A project with this name already exists. Upload a newer version with the Update button in its row.',
  'Ez a projekt túl nagy. Legfeljebb 1 GB és 20 000 fájl lehet, a node_modules mappa nélkül.': 'This project is too large. The limit is 1 GB and 20,000 files, without the node_modules folder.',
  'Nincs elég szabad hely a Pi-n ehhez a projekthez.': 'There is not enough free space on the Pi for this project.',
  'A package.json hibás, ezért nem olvasható.': 'The package.json file is invalid and cannot be read.',
  'Nem derül ki, mit kell elindítani. Legyen a package.json fájlban „start” parancs, vagy a mappában egy index.js.': 'It is not clear what to start. Add a "start" command to package.json or an index.js to the folder.',
  'A feltöltés hibás vagy félbeszakadt.': 'The upload was invalid or interrupted.',
  'A Pi nem tudta a helyére tenni a feltöltött fájlokat.': 'The Pi could not put the uploaded files in place.',
  'A futtató hibát jelzett.': 'The runner reported an error.',
  'A futtató most nem érhető el a Pi-n.': 'The runner cannot be reached on the Pi right now.',
  'A futtató nem válaszolt.': 'The runner did not answer.',
  'Nincs kapcsolat a futtatóval.': 'There is no connection to the runner.',
  'Ebben a mappában nincs feltölthető fájl.': 'There is no file to upload in this folder.',
  'Feltöltés közben megváltozott egy fájl. Próbáld újra.': 'A file changed during the upload. Try again.',
  'Már folyamatban van egy feltöltés.': 'An upload is already in progress.',
});

const projects = (() => {
  const REFRESH_MS = 2000;
  const MAX_LINES = 1000;
  const PHASES = {
    running: 'Fut',
    installing: 'Csomagok telepítése',
    waiting: 'Újraindításra vár',
    stopped: 'Leállítva',
    finished: 'Befejeződött',
    failed: 'Leállt hibával',
  };
  const REASONS = {
    install: 'Nem sikerült telepíteni a csomagokat.',
    build: 'Nem sikerült a build parancs.',
    crash: 'Többször egymás után leállt.',
    copy: 'Nem sikerült a fájlok másolása.',
  };
  const ACTIVE = ['running', 'installing', 'waiting'];

  const byId = (id) => document.getElementById(id);
  const main = byId('projects-main');
  const sidebar = byId('projects-sidebar');
  const table = byId('projects-table');
  const rows = byId('projects-rows');
  const empty = byId('projects-empty');
  const hint = byId('projects-hint');
  const error = byId('projects-error');
  const notice = byId('projects-notice');
  const cta = byId('projects-connect');
  const uploadButton = byId('projects-upload');
  const progress = byId('projects-progress');
  const progressText = byId('projects-progress-text');
  const progressBar = byId('projects-progress-bar');
  const logPanel = byId('projects-log');
  const logTitle = byId('projects-log-title');
  const logLines = byId('projects-log-lines');

  let connected = false;
  let connection = null;
  let visible = false;
  let uploading = false;
  let timer = null;
  let run = 0;
  let list = [];
  let selected = null;
  let lastLine = 0;

  function showError(message = '') {
    if (message) i18n.setMessage(error, message);
    error.classList.toggle('hidden', !message);
  }

  function showNotice(text = '') {
    notice.textContent = text;
    notice.classList.toggle('hidden', !text);
  }

  function showEmpty(text) {
    table.classList.add('hidden');
    empty.classList.remove('hidden');
    i18n.setText(empty, text);
  }

  function formatDuration(seconds) {
    if (seconds < 60) return i18n.t('{count} mp', { count: seconds });
    if (seconds < 3600) return i18n.t('{count} perc', { count: Math.floor(seconds / 60) });
    if (seconds < 86400) return i18n.t('{count} óra', { count: Math.floor(seconds / 3600) });
    return i18n.t('{count} nap', { count: Math.floor(seconds / 86400) });
  }

  function shorten(files) {
    const shown = files.slice(0, 5).join(', ');
    return files.length > 5
      ? i18n.t('{files} és még {count}', { files: shown, count: files.length - 5 })
      : shown;
  }

  // --- Log ---

  function describeLine({ kind, text }) {
    if (kind !== 'info') return text;
    const [name, value] = text.split(':');
    switch (name) {
      case 'install': return i18n.t('Csomagok telepítése…');
      case 'build': return i18n.t('Build futtatása…');
      case 'start': return i18n.t('Elindult.');
      case 'stopped': return i18n.t('Leállítva.');
      case 'memory': return i18n.t('Túl sok memóriát használt, ezért leállt.');
      case 'exit': return i18n.t('Kilépett, kód: {code}', { code: value });
      case 'retry': return i18n.t('Újraindítás {count} másodperc múlva.', { count: value });
      case 'failed': return i18n.t(REASONS[value] || 'Leállt hibával');
      default: return text;
    }
  }

  function createLine(line) {
    const node = document.createElement('div');
    node.className = `log-${line.kind}`;
    const time = document.createElement('time');
    time.textContent = new Date(line.time).toLocaleTimeString(i18n.locale);
    node.append(time, describeLine(line));
    return node;
  }

  function clearLog() {
    lastLine = 0;
    logLines.replaceChildren();
  }

  async function refreshLog(current) {
    const id = selected;
    if (!id) return;
    const result = await window.api.projects.log(id, lastLine);
    if (current !== run || id !== selected || !result.ok) return;
    if (result.reset) clearLog();
    const { lines } = result;
    byId('projects-log-empty').classList.toggle('hidden', lines.length > 0 || lastLine > 0);
    if (!lines.length) return;
    lastLine = lines.at(-1).n;
    // New lines must not pull someone who scrolled back down to the end.
    const atEnd = logLines.scrollHeight - logLines.scrollTop - logLines.clientHeight < 30;
    logLines.append(...lines.map(createLine));
    while (logLines.childElementCount > MAX_LINES) logLines.firstElementChild.remove();
    if (atEnd) logLines.scrollTop = logLines.scrollHeight;
  }

  function openLog(id) {
    selected = id;
    clearLog();
    logPanel.classList.toggle('hidden', !id);
    if (id) i18n.setText(logTitle, 'Napló: {name}', { name: list.find((project) => project.id === id)?.name || '' });
    refresh();
  }

  // --- List ---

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

  async function act(action, id) {
    const result = await window.api.projects.act(action, id);
    showError(result.ok ? '' : result.message);
    await refresh();
  }

  async function removeProject(project) {
    const confirmed = await askDelete(
      'Biztosan törlöd a projektet a Pi-ről, az adataival együtt?',
      project.name,
    );
    if (!confirmed) return;
    if (selected === project.id) openLog(null);
    await act('remove', project.id);
  }

  function createRow(project) {
    const row = document.createElement('tr');
    row.classList.toggle('selected', project.id === selected);

    const name = cell('project-name');
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = project.name;
    open.title = i18n.t('Napló megnyitása: {name}', { name: project.name });
    open.addEventListener('click', () => openLog(project.id));
    name.append(open);

    const state = cell(`project-state ${project.phase}`);
    const dot = document.createElement('span');
    dot.className = 'project-dot';
    state.append(dot, i18n.t(PHASES[project.phase] || 'Ismeretlen'));
    const detail = project.phase === 'failed' ? REASONS[project.reason] : null;
    if (detail || (project.restarts && ACTIVE.includes(project.phase))) {
      const small = document.createElement('small');
      small.textContent = detail ? i18n.t(detail) : i18n.t('{count}. újraindulás', { count: project.restarts });
      state.append(small);
    }
    state.title = state.textContent;

    const active = ACTIVE.includes(project.phase);
    const buttons = document.createElement('div');
    buttons.className = 'row-actions';
    buttons.append(
      active
        ? actionButton('pause', 'Leállítás', () => act('stop', project.id))
        : actionButton('play', 'Elindítás', () => act('start', project.id)),
      actionButton('refresh', 'Újraindítás', () => act('restart', project.id)),
      actionButton('upload', 'Frissítés: új változat feltöltése', () => upload(project.id)),
      actionButton('trash', 'Projekt törlése', () => removeProject(project), true),
    );
    const actions = cell('');
    actions.append(buttons);

    row.append(
      name,
      state,
      cell('number', project.seconds === null ? '–' : formatDuration(project.seconds)),
      cell('number', active ? formatBytes(project.memory) : '–'),
      actions,
    );
    return row;
  }

  function showList() {
    const running = list.filter((project) => project.phase === 'running');
    byId('projects-running').textContent = i18n.t('{count} / {total}', { count: running.length, total: list.length });
    byId('projects-memory').textContent = formatBytes(list.reduce((sum, project) => sum + project.memory, 0));
    hint.classList.toggle('hidden', list.length > 0);
    if (!list.length) {
      rows.replaceChildren();
      showEmpty('Még nincs projekt. Tölts fel egy mappát, amelyben Node.js program van, például egy Discord bot.');
      return;
    }
    // After redrawing, the button that was focused should stay focused.
    const buttons = [...rows.querySelectorAll('button')];
    const focused = buttons.indexOf(document.activeElement);
    rows.replaceChildren(...list.map(createRow));
    if (focused >= 0) rows.querySelectorAll('button')[focused]?.focus();
    empty.classList.add('hidden');
    table.classList.remove('hidden');
  }

  async function refresh() {
    clearTimeout(timer);
    if (!connected || !visible) return;
    run += 1;
    const current = run;
    const result = await window.api.projects.list();
    if (current !== run || !connected) return;
    if (result.ok) {
      list = result.projects;
      showList();
      if (error.dataset.source === 'list') showError();
      await refreshLog(current);
      if (current !== run) return;
    } else {
      showError(result.message);
    }
    error.dataset.source = result.ok ? '' : 'list';
    if (visible) timer = setTimeout(refresh, REFRESH_MS);
  }

  async function upload(id = null) {
    if (uploading) return;
    uploading = true;
    uploadButton.disabled = true;
    showNotice();
    showError();
    const result = await window.api.projects.upload(id, i18n.t('Melyik mappát töltsem fel?'));
    uploading = false;
    uploadButton.disabled = !connected;
    progress.classList.add('hidden');
    if (!result.ok) {
      showError(result.message);
      return;
    }
    if (result.canceled) return;
    const parts = [i18n.t('Feltöltve. A napló mutatja, hogyan indul.')];
    if (result.kept.length) {
      parts.push(i18n.t('A program által módosított fájlok a Pi-n lévő változatban maradtak: {files}', { files: shorten(result.kept) }));
    }
    if (result.skipped.length) parts.push(i18n.t('Kimaradt: {files}', { files: shorten(result.skipped) }));
    showNotice(parts.join(' '));
    await refresh();
    openLog(result.id);
  }

  // result: the project part of the gateway.connect reply, or nothing.
  function setConnection(result) {
    run += 1;
    clearTimeout(timer);
    connected = Boolean(result?.ok);
    connection = result || null;
    list = [];
    openLog(null);
    uploadButton.disabled = !connected || uploading;
    cta.classList.toggle('hidden', Boolean(result));
    hint.classList.add('hidden');
    showError();
    showNotice();
    ['projects-running', 'projects-memory'].forEach((id) => { byId(id).textContent = '–'; });
    if (!connected) {
      rows.replaceChildren();
      if (!result) showEmpty('A projektekhez egytokenes kapcsolat kell.');
      else if (result.installed) showEmpty('A projektek futtatója most nem fut a szerveren.');
      else showEmpty('A projektek futtatója még nincs telepítve a szerverre.');
    }
    refresh();
  }

  function show(value) {
    visible = value;
    main.classList.toggle('hidden', !value);
    if (value) refresh();
    else clearTimeout(timer);
  }

  cta.addEventListener('click', () => openSettings());
  uploadButton.addEventListener('click', () => upload());
  byId('projects-progress-cancel').addEventListener('click', () => window.api.projects.cancelUpload());
  byId('projects-log-close').addEventListener('click', () => openLog(null));
  window.addEventListener('languagechange-app', () => {
    if (!connected) return;
    clearLog();
    refresh();
  });
  window.api.projects.onUploadProgress(({ done, total }) => {
    if (!uploading) return;
    progress.classList.remove('hidden');
    progressBar.value = total ? done / total : 1;
    progressText.textContent = i18n.t('Feltöltés a Pi-re: {percent}%', { percent: Math.floor(progressBar.value * 100) });
  });

  setConnection();
  return { sidebar, show, setConnection, formatDuration, describePhase: (phase) => PHASES[phase] || 'Ismeretlen', get connection() { return connection; } };
})();
