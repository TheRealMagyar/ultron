const { t, setMessage } = i18n;
const PLANET_COLORS = ['#ffb27a', '#b69cff', '#74e4ff', '#ff86b8', '#8ef0b4', '#ffe08a'];

const state = {
  service: 'home',
  pgConnected: false,
  minioConnected: false,
  currentBucket: null,
  currentPrefix: '',
  uploading: false,
  objects: [],
  buckets: [],
  bucketsLoaded: false,
  tables: [],
  currentTable: null,
  result: null,
  host: '',
  view: localStorage.getItem('home-server-view') === 'list' ? 'list' : 'grid',
};

const els = {
  tabs: [...document.querySelectorAll('.tab')],
  postgresSidebar: document.getElementById('postgres-sidebar'),
  minioSidebar: document.getElementById('minio-sidebar'),
  postgresMain: document.getElementById('postgres-main'),
  minioMain: document.getElementById('minio-main'),
  settingsMain: document.getElementById('settings-main'),
  connectButtons: [...document.querySelectorAll('.connect-cta')],

  summary: document.getElementById('summary'),
  summaryDot: document.getElementById('summary-dot'),
  summaryTitle: document.getElementById('summary-title'),
  summaryDetail: document.getElementById('summary-detail'),

  pgForm: document.getElementById('pg-form'),
  pgConnect: document.getElementById('pg-connect'),
  pgDisconnect: document.getElementById('pg-disconnect'),
  pgRefreshTables: document.getElementById('pg-refresh-tables'),
  pgRun: document.getElementById('pg-run'),
  pgSql: document.getElementById('pg-sql'),
  pgStatusDot: document.getElementById('pg-status-dot'),
  pgStatusTitle: document.getElementById('pg-status-title'),
  pgStatusDetail: document.getElementById('pg-status-detail'),
  pgTables: document.getElementById('pg-tables'),
  pgResultMeta: document.getElementById('pg-result-meta'),
  pgResultError: document.getElementById('pg-result-error'),
  pgResultEmpty: document.getElementById('pg-result-empty'),
  pgResultHead: document.querySelector('#pg-result-table thead'),
  pgResultBody: document.querySelector('#pg-result-table tbody'),

  minioForm: document.getElementById('minio-form'),
  minioConnect: document.getElementById('minio-connect'),
  minioDisconnect: document.getElementById('minio-disconnect'),
  minioCreateBucket: document.getElementById('minio-create-bucket'),
  minioRefreshBuckets: document.getElementById('minio-refresh-buckets'),
  minioBuckets: document.getElementById('minio-buckets'),
  minioStatusDot: document.getElementById('minio-status-dot'),
  minioStatusTitle: document.getElementById('minio-status-title'),
  minioStatusDetail: document.getElementById('minio-status-detail'),
  minioBreadcrumb: document.getElementById('minio-breadcrumb'),
  minioSearch: document.getElementById('minio-search'),
  minioFolders: document.getElementById('minio-folders'),
  minioGrid: document.getElementById('minio-grid'),
  minioTable: document.getElementById('minio-objects-table'),
  viewButtons: [...document.querySelectorAll('[data-view]')],
  minioUp: document.getElementById('minio-up'),
  minioRefreshObjects: document.getElementById('minio-refresh-objects'),
  minioShare: document.getElementById('minio-share'),
  minioUpload: document.getElementById('minio-upload'),
  minioUploadLabel: document.getElementById('minio-upload-label'),
  minioUploadFolder: document.getElementById('minio-upload-folder'),
  uploadProgress: document.getElementById('upload-progress'),
  uploadProgressText: document.getElementById('upload-progress-text'),
  uploadProgressBar: document.getElementById('upload-progress-bar'),
  uploadProgressFile: document.getElementById('upload-progress-file'),
  uploadCancel: document.getElementById('upload-cancel'),
  minioError: document.getElementById('minio-error'),
  minioEmpty: document.getElementById('minio-empty'),
  minioObjectsBody: document.querySelector('#minio-objects-table tbody'),

  bucketDialog: document.getElementById('bucket-dialog'),
  bucketForm: document.getElementById('bucket-form'),
  bucketName: document.getElementById('bucket-name'),
  bucketError: document.getElementById('bucket-error'),
  bucketCancel: document.getElementById('bucket-cancel'),
  bucketSubmit: document.getElementById('bucket-submit'),
  firstBucket: document.getElementById('minio-first-bucket'),

  bucketDeleteDialog: document.getElementById('bucket-delete-dialog'),
  bucketDeleteForm: document.getElementById('bucket-delete-form'),
  bucketDeleteName: document.getElementById('bucket-delete-name'),
  bucketDeleteText: document.getElementById('bucket-delete-text'),
  bucketDeleteConfirm: document.getElementById('bucket-delete-confirm'),
  bucketDeleteInput: document.getElementById('bucket-delete-input'),
  bucketDeleteError: document.getElementById('bucket-delete-error'),
  bucketDeleteCancel: document.getElementById('bucket-delete-cancel'),
  bucketDeleteSubmit: document.getElementById('bucket-delete-submit'),
  bucketDeleteLabel: document.getElementById('bucket-delete-label'),

  confirmDialog: document.getElementById('confirm-dialog'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmText: document.getElementById('confirm-text'),

  conflictDialog: document.getElementById('conflict-dialog'),
  conflictKey: document.getElementById('conflict-key'),
  conflictExisting: document.getElementById('conflict-existing'),
  conflictNew: document.getElementById('conflict-new'),
  conflictAllRow: document.getElementById('conflict-all-row'),
  conflictAll: document.getElementById('conflict-all'),
  conflictAllLabel: document.getElementById('conflict-all-label'),
  conflictButtons: [...document.querySelectorAll('#conflict-dialog [data-action]')],
};

function switchService(service) {
  state.service = service;
  els.tabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.service === service);
  });

  dashboard.show(service === 'home');
  els.minioMain.classList.toggle('hidden', service !== 'minio');
  els.postgresMain.classList.toggle('hidden', service !== 'postgres');
  els.settingsMain.classList.toggle('hidden', service !== 'settings');
  torrents.show(service === 'torrents');
  projects.show(service === 'projects');
  converter.show(service === 'converter');
  people.show(service === 'people');
  ask.show(service === 'ask');
  activity.show(service === 'activity');
  // In the Settings, the last list stays in the sidebar.
  if (service !== 'settings') {
    dashboard.sidebar.classList.toggle('hidden', service !== 'home');
    els.minioSidebar.classList.toggle('hidden', service !== 'minio');
    els.postgresSidebar.classList.toggle('hidden', service !== 'postgres');
    torrents.sidebar.classList.toggle('hidden', service !== 'torrents');
    projects.sidebar.classList.toggle('hidden', service !== 'projects');
    converter.sidebar.classList.toggle('hidden', service !== 'converter');
    people.sidebar.classList.toggle('hidden', service !== 'people');
    ask.sidebar.classList.toggle('hidden', service !== 'ask');
    activity.sidebar.classList.toggle('hidden', service !== 'activity');
  }
}

function updateSummary() {
  const count = Number(state.pgConnected) + Number(state.minioConnected);
  els.summaryDot.classList.toggle('online', count > 0);
  els.summaryDot.classList.toggle('offline', count === 0);
  setMessage(els.summaryTitle, ['Nincs kapcsolat', 'Részben kapcsolódva', 'Kapcsolódva'][count]);
  setMessage(els.summaryDetail, count ? state.host : 'Kapcsolódás beállítása');
  for (const button of els.connectButtons) {
    const connected = button.dataset.connect === 'minio' ? state.minioConnected : state.pgConnected;
    button.classList.toggle('hidden', connected);
  }
}

function setPgConnected(isConnected, detail = '') {
  state.pgConnected = isConnected;
  els.pgConnect.disabled = isConnected;
  els.pgDisconnect.disabled = !isConnected;
  els.pgRefreshTables.disabled = !isConnected;
  els.pgRun.disabled = !isConnected;
  els.pgSql.disabled = !isConnected;

  els.pgStatusDot.classList.toggle('online', isConnected);
  els.pgStatusDot.classList.toggle('offline', !isConnected);
  dbBrowser.setConnected(isConnected);
  webAdmin.setConnection(isConnected);
  activity.setConnected(isConnected);
  people.setConnection(isConnected);
  setMessage(els.pgStatusTitle, isConnected ? 'Kapcsolódva' : 'Nincs kapcsolat');
  setMessage(els.pgStatusDetail, detail || (isConnected
    ? 'Az adatbázis elérhető.'
    : 'Add meg a PostgreSQL adatokat, majd kapcsolódj.'));

  if (!isConnected) {
    state.tables = [];
    state.currentTable = null;
  }
  updateSummary();
  backup.setConnection(state.pgConnected && state.minioConnected);
}

function setMinioConnected(isConnected, detail = '') {
  state.minioConnected = isConnected;
  els.minioConnect.disabled = isConnected;
  els.minioDisconnect.disabled = !isConnected;
  els.minioCreateBucket.disabled = !isConnected;
  els.minioRefreshBuckets.disabled = !isConnected;

  els.minioStatusDot.classList.toggle('online', isConnected);
  els.minioStatusDot.classList.toggle('offline', !isConnected);
  setMessage(els.minioStatusTitle, isConnected ? 'Kapcsolódva' : 'Nincs kapcsolat');
  setMessage(els.minioStatusDetail, detail || (isConnected
    ? 'A MinIO szerver elérhető.'
    : 'Add meg a MinIO adatokat, majd kapcsolódj.'));

  if (!isConnected) {
    state.currentBucket = null;
    state.currentPrefix = '';
    state.buckets = [];
    state.bucketsLoaded = false;
    clearObjects('Nincs kapcsolat a szerverrel.');
    hideMinioError();
  } else if (!state.currentBucket) {
    clearObjects('Betöltés...');
  }
  updateBrowserChrome();
  updateSummary();
  backup.setConnection(state.pgConnected && state.minioConnected);
}

function showEmpty(message) {
  setMessage(els.minioEmpty, message);
  els.minioEmpty.classList.toggle('hidden', !message);
}

function clearObjects(message) {
  state.objects = [];
  previews.reset();
  els.minioFolders.replaceChildren();
  els.minioGrid.replaceChildren();
  els.minioObjectsBody.replaceChildren();
  els.minioTable.classList.add('hidden');
  showEmpty(message);
}

async function openFolder(prefix) {
  state.currentPrefix = prefix;
  els.minioSearch.value = '';
  updateBrowserChrome();
  await refreshObjects();
}

function renderBreadcrumb() {
  const names = state.currentPrefix.split('/').filter(Boolean);
  const steps = [{ name: state.currentBucket || t('Fájlok'), prefix: '' }];
  names.forEach((name, index) => {
    steps.push({ name, prefix: `${names.slice(0, index + 1).join('/')}/` });
  });

  els.minioBreadcrumb.replaceChildren(...steps.flatMap((step, index) => {
    const isLast = index === steps.length - 1;
    const node = document.createElement(isLast ? 'h2' : 'button');
    node.textContent = step.name;
    node.title = step.name;
    if (!isLast) {
      node.type = 'button';
      node.addEventListener('click', () => openFolder(step.prefix));
    }
    return index ? [createIcon('chevron'), node] : [node];
  }));
}

function updateBrowserChrome() {
  const hasBucket = Boolean(state.currentBucket);
  els.minioUp.disabled = !hasBucket || !state.currentPrefix;
  els.minioRefreshObjects.disabled = !hasBucket;
  els.minioSearch.disabled = !hasBucket;
  els.minioShare.disabled = !hasBucket;
  // Can be clicked without a bucket too: then one is created first.
  const canUpload = hasBucket || state.bucketsLoaded;
  els.minioUpload.disabled = !canUpload || state.uploading;
  els.minioUploadFolder.disabled = !canUpload || state.uploading;
  els.firstBucket.classList.toggle('hidden', !state.bucketsLoaded || state.buckets.length > 0);
  setMessage(els.minioUploadLabel, state.uploading ? 'Feltöltés…' : 'Feltöltés');
  renderBreadcrumb();
}

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = -1;
  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);
  const digits = value >= 10 || unitIndex === 0 ? 0 : 1;
  const number = value.toLocaleString(i18n.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${number} ${units[unitIndex]}`;
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(i18n.locale);
}

function formatDay(value) {
  return value ? new Date(value).toLocaleDateString(i18n.locale) : '—';
}

function hideMinioError() {
  els.minioError.classList.add('hidden');
  setMessage(els.minioError, '');
}

function showMinioError(message) {
  setMessage(els.minioError, message);
  els.minioError.classList.remove('hidden');
}

function clearPgResults() {
  state.result = null;
  els.pgResultHead.innerHTML = '';
  els.pgResultBody.innerHTML = '';
  els.pgResultError.classList.add('hidden');
  setMessage(els.pgResultError, '');
  els.pgResultEmpty.classList.remove('hidden');
  setMessage(els.pgResultEmpty, 'Az eredmények itt jelennek meg.');
  setMessage(els.pgResultMeta, 'Még nem futott lekérdezés.');
}

function showPgError(message) {
  state.result = null;
  setMessage(els.pgResultError, message);
  els.pgResultError.classList.remove('hidden');
  els.pgResultEmpty.classList.add('hidden');
  els.pgResultHead.innerHTML = '';
  els.pgResultBody.innerHTML = '';
}

function cellText(value) {
  if (value === null || value === undefined) return 'NULL';
  if (value instanceof Date) {
    const isMidnight = !(value.getHours() || value.getMinutes() || value.getSeconds() || value.getMilliseconds());
    return isMidnight ? formatDay(value) : formatDate(value);
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function renderPgRows(result) {
  state.result = result;
  els.pgResultError.classList.add('hidden');
  els.pgResultHead.innerHTML = '';
  els.pgResultBody.innerHTML = '';

  const fields = result.fields || [];
  const rows = result.rows || [];

  if (!fields.length) {
    els.pgResultEmpty.classList.remove('hidden');
    setMessage(els.pgResultEmpty, `${result.command || 'OK'} — ${result.rowCount ?? 0} sor érintve`);
    setMessage(els.pgResultMeta, `${result.durationMs} ms`);
    return;
  }

  els.pgResultEmpty.classList.add('hidden');

  const headRow = document.createElement('tr');
  for (const field of fields) {
    const th = document.createElement('th');
    th.textContent = field.name;
    headRow.appendChild(th);
  }
  els.pgResultHead.appendChild(headRow);

  for (const row of rows) {
    const tr = document.createElement('tr');
    for (const field of fields) {
      const td = document.createElement('td');
      const value = row[field.name];
      td.textContent = cellText(value);
      td.title = value === null || value === undefined ? 'NULL' : String(value);
      if (typeof value === 'number') td.classList.add('number');
      if (value === null || value === undefined) td.classList.add('null');
      tr.appendChild(td);
    }
    els.pgResultBody.appendChild(tr);
  }

  setMessage(els.pgResultMeta, `${rows.length} sor · ${result.durationMs} ms · ${result.command}`);
}

function createListItem(name, index, isActive, onSelect) {
  const li = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.title = name;
  button.classList.toggle('active', isActive);
  const planet = document.createElement('span');
  planet.className = 'planet-dot';
  planet.style.background = PLANET_COLORS[index % PLANET_COLORS.length];
  const label = document.createElement('span');
  label.textContent = name;
  button.append(planet, label);
  button.addEventListener('click', () => {
    li.parentElement.querySelectorAll('button').forEach((other) => {
      other.classList.toggle('active', other === button);
    });
    onSelect();
  });
  li.appendChild(button);
  return li;
}

function showEmptyList(list, message) {
  const li = document.createElement('li');
  li.className = 'empty';
  setMessage(li, message);
  list.replaceChildren(li);
}

function renderTables(tables) {
  state.tables = tables.map((table) => `${table.table_schema}.${table.table_name}`);
  if (!state.tables.includes(state.currentTable)) state.currentTable = null;

  if (!tables.length) {
    showEmptyList(els.pgTables, 'Nincs felhasználói tábla.');
    return;
  }

  els.pgTables.replaceChildren(...tables.map(({ table_schema: schema, table_name: name }, index) => {
    const fullName = state.tables[index];
    const li = createListItem(fullName, index, state.currentTable === fullName, () => {
      switchService('postgres');
      dbBrowser.open({ schema, name });
    });
    li.querySelector('span:last-child').textContent = dbBrowser.displayName({ schema, name });
    return li;
  }));
}

// The open table should be highlighted in the sidebar, wherever it was opened from.
function selectTable(name) {
  state.currentTable = name;
  els.pgTables.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('active', button.title === name);
  });
}

function renderBuckets(buckets) {
  state.buckets = buckets.map((bucket) => bucket.name);

  if (!buckets.length) {
    showEmptyList(els.minioBuckets, 'Még nincs tároló.');
    return;
  }

  els.minioBuckets.replaceChildren(...state.buckets.map((name, index) => {
    const li = createListItem(name, index, state.currentBucket === name, async () => {
      state.currentBucket = name;
      switchService('minio');
      await openFolder('');
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bucket-delete';
    i18n.setText(remove, 'Tároló törlése', null, 'title');
    i18n.setText(remove, 'Tároló törlése: {name}', { name }, 'aria-label');
    remove.appendChild(createIcon('trash'));
    remove.addEventListener('click', () => openBucketDelete(name));
    li.classList.add('bucket-row');
    li.appendChild(remove);
    return li;
  }));
}

function searchable(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function fileIcon(name) {
  return createIcon(player.isVideo(name) ? 'video' : 'file');
}

function createThumb(obj) {
  return previews.createThumb(obj) || player.createThumb(state.currentBucket, obj) || fileIcon(obj.name);
}

function shareObject(obj) {
  people.share({ kind: 'file', bucket: state.currentBucket, path: obj.key }, obj.name);
}

function createObjectActions(obj) {
  const actions = document.createElement('div');
  actions.className = 'row-actions';
  const add = (icon, label, className, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn icon-only ${className}`;
    button.title = label;
    button.setAttribute('aria-label', `${label}: ${obj.name}`);
    button.appendChild(createIcon(icon));
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      onClick();
    });
    actions.appendChild(button);
  };
  add('download', t('Letöltés'), '', () => downloadObject(obj));
  add('share', t('Megosztás'), '', () => shareObject(obj));
  add('trash', t('Törlés'), 'danger', () => deleteObject(obj));
  return actions;
}

function createFolderButton(obj) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'folder';
  button.title = obj.name;
  const name = document.createElement('span');
  name.textContent = obj.name;
  button.append(createIcon('folder'), name);
  button.addEventListener('click', () => openFolder(obj.key));
  return button;
}

function createFolderShare(obj) {
  const { currentBucket: bucket } = state;
  return people.shareButton(() => ({ kind: 'file', bucket, path: obj.key }), obj.name);
}

function createFolderItem(obj) {
  const item = document.createElement('div');
  item.className = 'folder-item';
  item.append(createFolderButton(obj), createFolderShare(obj));
  return item;
}

function createFileCard(obj) {
  const card = document.createElement('article');
  card.className = 'file card';

  const picture = document.createElement('div');
  picture.className = 'file-picture';
  picture.append(createThumb(obj), createObjectActions(obj));

  const name = document.createElement('div');
  name.className = 'file-name';
  name.textContent = obj.name;
  name.title = obj.name;
  const meta = document.createElement('div');
  meta.className = 'file-meta';
  meta.textContent = `${formatBytes(obj.size)} · ${formatDay(obj.lastModified)}`;
  meta.title = formatDate(obj.lastModified);

  card.append(picture, name, meta);
  return card;
}

function createObjectRow(obj) {
  const isFolder = obj.type === 'folder';
  const tr = document.createElement('tr');
  const nameTd = document.createElement('td');
  const sizeTd = document.createElement('td');
  const dateTd = document.createElement('td');
  const actionsTd = document.createElement('td');

  if (isFolder) {
    nameTd.appendChild(createFolderButton(obj));
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    actions.append(createFolderShare(obj));
    actionsTd.appendChild(actions);
    tr.classList.add('clickable');
    tr.addEventListener('click', (event) => {
      if (!event.target.closest('button')) openFolder(obj.key);
    });
  } else {
    const wrap = document.createElement('div');
    wrap.className = 'object-name';
    const name = document.createElement('span');
    name.textContent = obj.name;
    name.title = obj.name;
    wrap.append(createThumb(obj), name);
    nameTd.appendChild(wrap);
    actionsTd.appendChild(createObjectActions(obj));
  }

  sizeTd.textContent = isFolder ? '—' : formatBytes(obj.size);
  dateTd.textContent = isFolder ? '—' : formatDate(obj.lastModified);
  tr.append(nameTd, sizeTd, dateTd, actionsTd);
  return tr;
}

function renderObjects() {
  const query = searchable(els.minioSearch.value.trim());
  const objects = state.objects.filter((obj) => searchable(obj.name).includes(query));
  const isList = state.view === 'list';

  previews.begin(state.currentBucket, objects);
  els.minioFolders.replaceChildren();
  els.minioGrid.replaceChildren();
  els.minioObjectsBody.replaceChildren();
  els.minioTable.classList.toggle('hidden', !isList || !objects.length);

  if (!objects.length) {
    showEmpty(query ? 'Nincs ilyen nevű fájl ebben a mappában.' : 'A mappa üres.');
    return;
  }
  showEmpty('');

  if (isList) {
    els.minioObjectsBody.append(...objects.map(createObjectRow));
    return;
  }
  els.minioFolders.append(...objects.filter((obj) => obj.type === 'folder').map(createFolderItem));
  els.minioGrid.append(...objects.filter((obj) => obj.type !== 'folder').map(createFileCard));
}

function setView(view) {
  state.view = view;
  localStorage.setItem('home-server-view', view);
  els.viewButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
  if (state.objects.length) renderObjects();
}

async function refreshTables() {
  const result = await window.api.db.listTables();
  if (!result.ok) {
    renderTables([]);
    dbBrowser.showError(result.message);
    return;
  }
  renderTables(result.tables);
  await dbBrowser.tablesChanged(state.tables);
}

async function runQuery() {
  const sql = els.pgSql.value.trim();
  if (!sql) return;

  els.pgRun.disabled = true;
  try {
    const result = await window.api.db.query(sql);
    if (!result.ok) {
      showPgError(result.message);
      setMessage(els.pgResultMeta, 'Hiba');
      return;
    }
    renderPgRows(result);
    if (/^(create|alter|drop|truncate|insert|update|delete)\b/i.test(sql)) {
      await refreshTables();
    }
  } finally {
    els.pgRun.disabled = !state.pgConnected;
  }
}

async function refreshBuckets() {
  const result = await window.api.minio.listBuckets();
  if (!state.minioConnected) return;
  state.bucketsLoaded = result.ok;
  if (!result.ok) {
    renderBuckets([]);
    showEmptyList(els.minioBuckets, 'Nem sikerült listázni a tárolókat.');
    if (!state.currentBucket) clearObjects('Nem sikerült listázni a tárolókat.');
    updateBrowserChrome();
    showMinioError(result.message);
    return;
  }

  const names = result.buckets.map((bucket) => bucket.name);
  const selected = names.includes(state.currentBucket) ? state.currentBucket : names[0] || null;
  const changed = selected !== state.currentBucket;
  state.currentBucket = selected;
  renderBuckets(result.buckets);
  if (!selected) {
    state.currentPrefix = '';
    clearObjects('Még nincs tároló, ezért nincs hova feltölteni. A tároló olyan, mint egy legfelső szintű mappa.');
    updateBrowserChrome();
  } else if (changed) {
    await openFolder('');
  } else {
    updateBrowserChrome();
  }
}

async function refreshObjects() {
  const { currentBucket: bucket, currentPrefix: prefix } = state;
  if (!bucket) return;

  const result = await window.api.minio.listObjects(bucket, prefix);
  // Another folder may have been opened in the meantime, do not overwrite its list.
  if (bucket !== state.currentBucket || prefix !== state.currentPrefix) return;
  if (!result.ok) {
    clearObjects('Nem sikerült listázni a fájlokat.');
    showMinioError(result.message);
    return;
  }

  hideMinioError();
  state.objects = result.objects || [];
  renderObjects();
}

async function downloadObject(obj) {
  const result = await window.api.minio.download(state.currentBucket, obj.key, obj.name);
  if (!result.ok) {
    showMinioError(result.message);
    return;
  }
  if (result.canceled) return;
  hideMinioError();
}

function askDelete(title, text) {
  setMessage(els.confirmTitle, title);
  els.confirmText.textContent = text;
  els.confirmDialog.returnValue = '';
  els.confirmDialog.showModal();
  return new Promise((resolve) => {
    els.confirmDialog.addEventListener('close', () => {
      resolve(els.confirmDialog.returnValue === 'yes');
    }, { once: true });
  });
}

async function deleteObject(obj) {
  const confirmed = await askDelete('Biztosan törlöd ezt a fájlt?', obj.key);
  if (!confirmed) return;

  const result = await window.api.minio.remove(state.currentBucket, obj.key);
  if (!result.ok) {
    showMinioError(result.message);
    return;
  }

  await refreshObjects();
}

function bucketNameProblem(name) {
  if (name.length < 3 || name.length > 63) return 'A név 3–63 karakter hosszú legyen.';
  if (!/^[a-z0-9.-]+$/.test(name)) {
    return 'Csak ékezet nélküli kisbetű, szám, pont és kötőjel használható.';
  }
  if (!/^[a-z0-9].*[a-z0-9]$/.test(name)) return 'A név betűvel vagy számmal kezdődjön és végződjön.';
  if (/\.\.|\.-|-\./.test(name)) return 'Pont mellett nem állhat másik pont vagy kötőjel.';
  if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) return 'A név nem lehet IP-cím formájú.';
  return '';
}

function setBucketError(message) {
  setMessage(els.bucketError, message);
  els.bucketError.classList.toggle('hidden', !message);
}

// Returns the name of the new bucket, or an empty text if none was created.
function openBucketDialog() {
  els.bucketName.value = state.buckets.length ? '' : t('fajlok');
  setBucketError('');
  els.bucketDialog.returnValue = '';
  els.bucketDialog.showModal();
  els.bucketName.select();
  return new Promise((resolve) => {
    els.bucketDialog.addEventListener('close', () => resolve(els.bucketDialog.returnValue), { once: true });
  });
}

async function submitBucket() {
  const name = els.bucketName.value.trim();
  const problem = bucketNameProblem(name);
  setBucketError(problem);
  if (problem) {
    els.bucketName.focus();
    return;
  }

  els.bucketSubmit.disabled = true;
  try {
    const result = await window.api.minio.createBucket(name);
    if (!result.ok) {
      setBucketError(result.message);
      return;
    }
    state.currentBucket = name;
    state.currentPrefix = '';
    els.minioSearch.value = '';
    await refreshBuckets();
    await refreshObjects();
    els.bucketDialog.close(name);
  } finally {
    els.bucketSubmit.disabled = false;
  }
}

let bucketToDelete = null;

function updateBucketDelete() {
  const { name, stats, busy } = bucketToDelete;
  const needsName = Boolean(stats?.count);
  els.bucketDeleteConfirm.classList.toggle('hidden', !needsName);
  els.bucketDeleteSubmit.disabled = busy || !stats
    || (needsName && els.bucketDeleteInput.value.trim() !== name);
}

function setBucketDeleteError(message) {
  setMessage(els.bucketDeleteError, message);
  els.bucketDeleteError.classList.toggle('hidden', !message);
}

async function openBucketDelete(name) {
  const target = { name, stats: null, busy: false };
  bucketToDelete = target;
  els.bucketDeleteName.textContent = name;
  els.bucketDeleteInput.value = '';
  setBucketDeleteError('');
  setMessage(els.bucketDeleteText, 'Betöltés...');
  setMessage(els.bucketDeleteLabel, 'Törlés');
  updateBucketDelete();
  els.bucketDeleteDialog.showModal();

  const stats = await window.api.minio.bucketStats(name);
  if (bucketToDelete !== target) return;
  if (!stats.ok) {
    setMessage(els.bucketDeleteText, '');
    setBucketDeleteError(stats.message);
    return;
  }

  target.stats = stats;
  if (stats.count) {
    i18n.setText(
      els.bucketDeleteText,
      'A benne lévő {count} fájl ({size}) is véglegesen törlődik. Ez nem vonható vissza.',
      { count: stats.count, size: formatBytes(stats.size) },
    );
    setMessage(els.bucketDeleteLabel, 'Törlés a fájlokkal együtt');
  } else {
    setMessage(els.bucketDeleteText, 'A tároló üres, fájl nem vész el.');
  }
  updateBucketDelete();
  if (stats.count) els.bucketDeleteInput.focus();
}

async function submitBucketDelete() {
  const target = bucketToDelete;
  if (!target || els.bucketDeleteSubmit.disabled) return;

  target.busy = true;
  setBucketDeleteError('');
  updateBucketDelete();
  const result = await window.api.minio.removeBucket(target.name, target.stats.count > 0);
  await refreshBuckets();
  if (!result.ok) await refreshObjects();
  if (bucketToDelete !== target) {
    // The dialog was closed in the meantime, but the error must be seen anyway.
    if (!result.ok) showMinioError(result.message);
    return;
  }
  if (result.ok) {
    els.bucketDeleteDialog.close();
    return;
  }
  // The content may have changed in the meantime, so the confirmation is needed again.
  await openBucketDeleteAgain(target.name, result.message);
}

async function openBucketDeleteAgain(name, message) {
  els.bucketDeleteDialog.close();
  await openBucketDelete(name);
  setBucketDeleteError(message);
}

// Returns the answer, or null if the user cancels the upload.
function askConflict({ key, existing, newSize, remaining }) {
  els.conflictKey.textContent = key;
  els.conflictExisting.textContent = `${formatBytes(existing.size)} · ${formatDate(existing.lastModified)}`;
  els.conflictNew.textContent = formatBytes(newSize);
  els.conflictAll.checked = false;
  els.conflictAllRow.classList.toggle('hidden', !remaining);
  setMessage(els.conflictAllLabel, `A további ${remaining} azonos nevű fájlra is ezt alkalmazom`);
  els.conflictDialog.returnValue = '';
  els.conflictDialog.showModal();

  return new Promise((resolve) => {
    els.conflictDialog.addEventListener('close', () => {
      const action = els.conflictDialog.returnValue;
      resolve(action ? { action, applyToAll: els.conflictAll.checked } : null);
    }, { once: true });
  });
}

function showUploadProgress(progress) {
  // A state that arrives after the cancellation must not bring the bar back.
  if (!state.uploading) return;
  els.uploadProgress.classList.remove('hidden');

  if (progress.phase === 'checking') {
    setMessage(els.uploadProgressText, `Nevek ellenőrzése: ${progress.done} / ${progress.total}`);
    els.uploadProgressBar.value = 0;
    els.uploadProgressFile.textContent = '';
    return;
  }

  const ratio = progress.totalBytes ? progress.doneBytes / progress.totalBytes : 0;
  setMessage(els.uploadProgressText, `${progress.done} / ${progress.total} fájl kész · ${Math.floor(ratio * 100)}% · ` +
    `${formatBytes(progress.doneBytes)} / ${formatBytes(progress.totalBytes)}`);
  els.uploadProgressBar.value = ratio;
  els.uploadProgressFile.textContent = progress.key;
}

function uploadProblems({ uploaded, failed, stopped, total }) {
  const parts = [];
  if (stopped) {
    parts.push(t('A feltöltés megszakadt: {total} fájlból {uploaded} került fel.', { total, uploaded: uploaded.length }));
  }
  if (failed.length) {
    const shown = failed.slice(0, 20).map((item) => `${item.key}: ${i18n.message(item.message)}`);
    if (failed.length > shown.length) shown.push(t('… és további {count}', { count: failed.length - shown.length }));
    parts.push(`${t('{count} fájl feltöltése nem sikerült:', { count: failed.length })}\n${shown.join('\n')}`);
  }
  return parts.join('\n\n');
}

async function uploadFiles(start) {
  if (!state.currentBucket && !(await openBucketDialog())) return;
  state.uploading = true;
  els.uploadCancel.disabled = false;
  hideMinioError();
  updateBrowserChrome();
  try {
    const result = await start(state.currentBucket, state.currentPrefix);
    if (!result.ok) {
      showMinioError(result.message);
      return;
    }
    if (result.canceled) return;

    await refreshObjects();
    const problems = uploadProblems(result);
    if (problems) {
      showMinioError(problems);
    } else if (!result.uploaded.length && !result.skipped.length) {
      showMinioError('A mappában nincs feltölthető fájl.');
    }
  } finally {
    state.uploading = false;
    els.uploadProgress.classList.add('hidden');
    updateBrowserChrome();
  }
}

function parentPrefix(prefix) {
  if (!prefix) return '';
  const parts = prefix.replace(/\/$/, '').split('/');
  parts.pop();
  return parts.length ? `${parts.join('/')}/` : '';
}

els.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    if (tab.dataset.service === 'settings') openSettings();
    else switchService(tab.dataset.service);
  });
});

const connectionForms = {
  postgres: {
    host: document.getElementById('pg-host'),
    port: document.getElementById('pg-port'),
    database: document.getElementById('pg-database'),
    user: document.getElementById('pg-user'),
    secret: document.getElementById('pg-password'),
    ssl: document.getElementById('pg-ssl'),
    select: document.getElementById('pg-saved'),
    save: document.getElementById('pg-save'),
    remove: document.getElementById('pg-remove'),
    status: els.pgStatusDetail,
    secretRequired: false,
    saved: [],
  },
  minio: {
    host: document.getElementById('minio-host'),
    port: document.getElementById('minio-port'),
    user: document.getElementById('minio-access-key'),
    secret: document.getElementById('minio-secret-key'),
    ssl: document.getElementById('minio-ssl'),
    select: document.getElementById('minio-saved'),
    save: document.getElementById('minio-save'),
    remove: document.getElementById('minio-remove'),
    status: els.minioStatusDetail,
    secretRequired: true,
    saved: [],
  },
};

function selectedConnection(form) {
  return form.saved.find((item) => item.id === form.select.value) || null;
}

function readConnection(form) {
  return {
    connectionId: form.select.value || null,
    host: form.host.value.trim(),
    port: form.port.value,
    database: form.database?.value.trim(),
    user: form.user.value.trim(),
    secret: form.secret.value,
    ssl: form.ssl.checked,
  };
}

function connectionLabel(item) {
  const database = item.database ? ` / ${item.database}` : '';
  return `${item.host}:${item.port}${database} (${item.user})`;
}

function updateSecretHint(form) {
  const saved = selectedConnection(form);
  const usesSaved = Boolean(saved?.hasSecret)
    && saved.host.toLowerCase() === form.host.value.trim().toLowerCase()
    && saved.port === Number(form.port.value)
    && saved.user === form.user.value.trim();
  setMessage(form.secret, usesSaved ? 'Mentve, nem kell beírni' : '', 'placeholder');
  form.secret.required = form.secretRequired && !usesSaved;
  form.remove.disabled = !saved;
}

async function loadConnections(service, selectedId = '') {
  const form = connectionForms[service];
  const result = await window.api.connections.list(service);
  if (!result.ok) {
    setMessage(form.status, result.message);
    return;
  }

  form.saved = result.connections;
  form.select.replaceChildren(
    new Option(t('Új kapcsolat'), ''),
    ...form.saved.map((item) => new Option(connectionLabel(item), item.id)),
  );
  form.select.value = selectedId;
  updateSecretHint(form);
}

for (const [service, form] of Object.entries(connectionForms)) {
  form.select.addEventListener('change', () => {
    const saved = selectedConnection(form);
    form.secret.value = '';
    if (saved) {
      form.host.value = saved.host;
      form.port.value = saved.port;
      form.user.value = saved.user;
      form.ssl.checked = saved.ssl;
      if (form.database) form.database.value = saved.database;
    }
    updateSecretHint(form);
  });

  for (const field of [form.host, form.port, form.user]) {
    field.addEventListener('input', () => updateSecretHint(form));
  }

  form.save.addEventListener('click', async () => {
    const result = await window.api.connections.save(service, readConnection(form));
    if (!result.ok) {
      setMessage(form.status, result.message);
      return;
    }
    if (!result.secretSkipped) form.secret.value = '';
    await loadConnections(service, result.connection.id);
    setMessage(form.status, result.secretSkipped
      ? 'A kapcsolat elmentve, de a jelszó nem, mert ezen a gépen nem titkosítható.'
      : 'A kapcsolat elmentve.');
  });

  form.remove.addEventListener('click', async () => {
    const saved = selectedConnection(form);
    if (!saved || !(await askDelete('Törlöd a mentett kapcsolatot?', connectionLabel(saved)))) return;

    const result = await window.api.connections.remove(saved.id);
    if (!result.ok) {
      setMessage(form.status, result.message);
      return;
    }
    await loadConnections(service);
    setMessage(form.status, 'A mentett kapcsolat törölve.');
  });
}

const cert = {
  dialog: document.getElementById('cert-dialog'),
  title: document.getElementById('cert-title'),
  text: document.getElementById('cert-text'),
  server: document.getElementById('cert-server'),
  subject: document.getElementById('cert-subject'),
  valid: document.getElementById('cert-valid'),
  previousLabel: document.getElementById('cert-previous-label'),
  previous: document.getElementById('cert-previous'),
  fingerprint: document.getElementById('cert-fingerprint'),
  cancel: document.getElementById('cert-cancel'),
  trust: document.getElementById('cert-trust'),
  forget: document.getElementById('cert-forget'),
  shown: null,
};

function showCertificate(certificate) {
  const { changed } = certificate;
  cert.shown = certificate;
  setMessage(cert.title, changed ? 'Megváltozott a szerver tanúsítványa' : 'Ismeretlen tanúsítvány');
  setMessage(cert.text, changed
    ? 'Ha nem te cserélted le, lehet, hogy nem a saját szervereddel beszélsz. A jelszavadat nem küldtük el. Ha te cserélted le, felejtsd el a régit, majd kapcsolódj újra, és ellenőrizd az újat.'
    : 'A szerver saját tanúsítványt használ, ezért az alkalmazás nem tudja magától ellenőrizni. A jelszavadat még nem küldtük el. Csak akkor fogadd el, ha az ujjlenyomat egyezik a szerveren láthatóval.');
  cert.server.textContent = `${certificate.host}:${certificate.port}`;
  cert.subject.textContent = certificate.subject || '—';
  cert.valid.textContent = formatDate(certificate.validTo);
  cert.previous.textContent = certificate.previousFingerprint || '';
  cert.fingerprint.textContent = certificate.fingerprint;
  cert.previousLabel.classList.toggle('hidden', !changed);
  cert.previous.classList.toggle('hidden', !changed);
  cert.trust.classList.toggle('hidden', changed);
  cert.forget.classList.toggle('hidden', !changed);
  cert.dialog.showModal();
}

cert.cancel.addEventListener('click', () => cert.dialog.close());

cert.trust.addEventListener('click', async () => {
  cert.dialog.close();
  const result = await window.api.db.trustCertificate(cert.shown.fingerprint);
  if (!result.ok) {
    setMessage(els.pgStatusDetail, result.message);
    return;
  }
  els.pgForm.requestSubmit();
});

cert.forget.addEventListener('click', async () => {
  cert.dialog.close();
  const result = await window.api.db.forgetCertificate(cert.shown.host, cert.shown.port);
  setMessage(els.pgStatusDetail, result.ok
    ? 'A régi tanúsítvány törölve. Kapcsolódj újra, és ellenőrizd az új ujjlenyomatát.'
    : result.message);
});

els.pgForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.pgConnect.disabled = true;
  setMessage(els.pgStatusDetail, 'Kapcsolódás...');

  const result = await window.api.db.connect(readConnection(connectionForms.postgres));

  if (!result.ok) {
    setPgConnected(false, result.message);
    showPgError(result.message);
    els.pgConnect.disabled = false;
    if (result.certificate) showCertificate(result.certificate);
    return;
  }

  state.host = connectionForms.postgres.host.value.trim();
  await showPgConnection(result);
});

async function showPgConnection(result) {
  setPgConnected(true, `${result.database} · ${result.user}`);
  clearPgResults();
  await refreshTables();
}

function showPgDisconnected(detail) {
  setPgConnected(false, detail);
  showEmptyList(els.pgTables, 'Kapcsolódás után jelennek meg.');
  clearPgResults();
}

els.pgDisconnect.addEventListener('click', async () => {
  await window.api.db.disconnect();
  showPgDisconnected();
});

els.pgRefreshTables.addEventListener('click', () => refreshTables());
els.pgRun.addEventListener('click', () => runQuery());
els.pgSql.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    if (state.pgConnected) runQuery();
  }
});

els.minioForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.minioConnect.disabled = true;
  setMessage(els.minioStatusDetail, 'Kapcsolódás...');

  const result = await window.api.minio.connect(readConnection(connectionForms.minio));

  if (!result.ok) {
    setMinioConnected(false, result.message);
    showMinioError(result.message);
    els.minioConnect.disabled = false;
    return;
  }

  state.host = result.endPoint;
  setMinioConnected(true, `${result.endPoint}:${result.port}`);
  await refreshBuckets();
});

function showMinioDisconnected(detail) {
  setMinioConnected(false, detail);
  showEmptyList(els.minioBuckets, 'Kapcsolódás után jelennek meg.');
}

els.minioDisconnect.addEventListener('click', async () => {
  await window.api.minio.disconnect();
  showMinioDisconnected();
});

els.minioRefreshBuckets.addEventListener('click', () => refreshBuckets());

els.minioCreateBucket.addEventListener('click', () => openBucketDialog());
els.bucketCancel.addEventListener('click', () => els.bucketDialog.close());
els.bucketForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitBucket();
});
els.firstBucket.addEventListener('click', () => openBucketDialog());

els.bucketDeleteInput.addEventListener('input', updateBucketDelete);
els.bucketDeleteCancel.addEventListener('click', () => els.bucketDeleteDialog.close());
els.bucketDeleteDialog.addEventListener('close', () => {
  // An event that arrives after the window was reopened must not delete the new state.
  if (!els.bucketDeleteDialog.open) bucketToDelete = null;
});
els.bucketDeleteForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitBucketDelete();
});

const settings = {
  form: document.getElementById('settings-form'),
  modes: [...document.querySelectorAll('input[name="settings-mode"]')],
  tokenFields: document.getElementById('settings-token-fields'),
  host: document.getElementById('settings-host'),
  port: document.getElementById('settings-port'),
  token: document.getElementById('settings-token'),
  error: document.getElementById('settings-error'),
  submit: document.getElementById('settings-submit'),
  panel: document.getElementById('gateway-panel'),
  dot: document.getElementById('gateway-dot'),
  title: document.getElementById('gateway-title'),
  detail: document.getElementById('gateway-detail'),
  toggle: document.getElementById('gateway-toggle'),
  connected: false,
  chosen: false,
  ports: {},
  code: document.getElementById('settings-code'),
  codeOpen: document.getElementById('settings-code-open'),
};

function settingsMode() {
  return settings.modes.find((input) => input.checked).value;
}

function setSettingsError(message = '') {
  setMessage(settings.error, message);
  settings.error.classList.toggle('hidden', !message);
}

function updateSettingsMode() {
  const usesToken = settingsMode() === 'token';
  settings.tokenFields.classList.toggle('hidden', !usesToken);
  setMessage(settings.submit, usesToken ? 'Mentés és kapcsolódás' : 'Mentés');
  applyMode(settingsMode());
}

function applyMode(mode) {
  const usesToken = mode === 'token';
  settings.panel.classList.toggle('hidden', !usesToken);
  els.pgForm.classList.toggle('hidden', usesToken);
  els.minioForm.classList.toggle('hidden', usesToken);
}

function showGatewayStatus(connected, title, detail) {
  settings.connected = connected;
  if (connected) piStatus.start();
  else piStatus.stop();
  if (!connected) {
    player.close();
    torrents.setConnection();
    projects.setConnection();
    ask.setConnection();
    twoFactor.setConnection(false);
  }
  settings.dot.classList.toggle('online', connected);
  settings.dot.classList.toggle('offline', !connected);
  setMessage(settings.title, title);
  setMessage(settings.detail, detail);
  setMessage(settings.toggle, connected ? 'Leválasztás' : 'Kapcsolódás');
}

const GATEWAY_HINT = 'A szerverhez a Kapcsolódás gombbal csatlakozhatsz.';

function showAllDisconnected(detail) {
  showPgDisconnected(detail);
  showMinioDisconnected(detail);
}

async function connectGateway() {
  settings.toggle.disabled = true;
  showAllDisconnected(GATEWAY_HINT);
  showGatewayStatus(false, 'Kapcsolódás...', '');
  try {
    const result = await window.api.gateway.connect();
    if (!result.ok) {
      showGatewayStatus(false, 'Nincs kapcsolat', result.message);
      if (result.needsCode && await twoFactor.login()) return await connectGateway();
      return result;
    }

    state.host = result.host;
    const services = [['PostgreSQL', result.postgres], ['MinIO', result.minio]];
    const failed = services.filter(([, service]) => !service.ok).map(([name]) => name);
    showGatewayStatus(
      true,
      failed.length ? 'Részben kapcsolódva' : 'Kapcsolódva',
      failed.length ? `${result.host} · nem érhető el: ${failed.join(', ')}` : result.host,
    );

    torrents.setConnection(result.torrent);
    projects.setConnection(result.project);
    ask.setConnection(result.mcp);
    twoFactor.setConnection(true, result.twoFactor);

    if (result.postgres.ok) await showPgConnection(result.postgres);
    else showPgDisconnected(result.postgres.message);

    if (result.minio.ok) {
      setMinioConnected(true, result.host);
      await refreshBuckets();
    } else {
      showMinioDisconnected(result.minio.message);
    }
    return result;
  } finally {
    settings.toggle.disabled = false;
  }
}

// Through a domain, behind Cloudflare, the port is different. A port typed by hand is not changed.
function suggestPort() {
  const { defaultPort, domainPort } = settings.ports;
  if (![defaultPort, domainPort].includes(Number(settings.port.value))) return;
  const host = settings.host.value.trim();
  const isDomain = /\.[a-z]{2,}(\/|$)/i.test(host) && !/\.(local|lan|home|internal)(\/|$)/i.test(host);
  settings.port.value = isDomain ? domainPort : defaultPort;
}

function showCodeSettings() {
  settings.code.classList.toggle('hidden', Number(settings.port.value) !== settings.ports.domainPort);
}

settings.host.addEventListener('input', () => {
  suggestPort();
  showCodeSettings();
});
settings.port.addEventListener('input', showCodeSettings);
settings.codeOpen.addEventListener('click', () => window.api.settings.openLoginCode());

async function openSettings() {
  const current = await window.api.settings.get();
  if (!current.ok) {
    setMessage(els.pgStatusDetail, current.message);
    return;
  }
  // Suggest the token mode when the app is opened for the first time.
  const hasSaved = Object.values(connectionForms).some((form) => form.saved.length);
  const isSetUp = current.hasToken || settings.chosen || hasSaved || state.pgConnected || state.minioConnected;
  const mode = isSetUp ? current.mode : 'token';
  settings.modes.forEach((input) => { input.checked = input.value === mode; });
  settings.ports = current;
  settings.host.value = current.host;
  settings.port.value = current.port || current.defaultPort;
  showCodeSettings();
  settings.token.value = '';
  setMessage(settings.token, current.hasToken ? 'Mentve, nem kell beírni' : 'hs1_...', 'placeholder');
  setSettingsError();
  updateSettingsMode();
  switchService('settings');
  updateAppearance();
}

async function submitSettings() {
  const mode = settingsMode();
  settings.submit.disabled = true;
  setSettingsError();
  try {
    const saved = await window.api.settings.save({
      mode,
      host: settings.host.value,
      port: settings.port.value,
      token: settings.token.value,
    });
    if (!saved.ok) {
      setSettingsError(saved.message);
      return;
    }

    settings.chosen = true;
    applyMode(mode);
    if (mode === 'manual') {
      piStatus.stop();
      torrents.setConnection();
      projects.setConnection();
      ask.setConnection();
      twoFactor.setConnection(false);
      showAllDisconnected();
      return;
    }

    const result = await connectGateway();
    if (!result.ok) {
      setSettingsError(result.message);
      return;
    }
    settings.token.value = '';
    setMessage(settings.token, saved.tokenSkipped ? 'hs1_...' : 'Mentve, nem kell beírni', 'placeholder');
    if (saved.tokenSkipped) {
      setMessage(settings.detail, `${state.host} · a tokent ezen a gépen nem lehet titkosítva menteni, ezért a következő indításkor újra kell`);
    }
  } finally {
    settings.submit.disabled = false;
  }
}

async function startFromSettings() {
  const current = await window.api.settings.get();
  if (!current.ok) return;
  applyMode(current.mode);
  if (current.mode !== 'token') return;
  if (current.hasToken) await connectGateway();
  else showGatewayStatus(false, 'Nincs kapcsolat', 'Add meg a tokent a Beállításokban.');
}

function updateAppearance() {
  document.querySelectorAll('input[name="theme-mode"]').forEach((input) => {
    input.checked = input.value === theme.current.mode;
  });
  document.querySelectorAll('input[name="theme-accent"]').forEach((input) => {
    input.checked = input.value === theme.current.accent;
  });
  document.querySelectorAll('input[name="theme-planet"]').forEach((input) => {
    input.checked = input.value === theme.current.planet;
  });
  document.querySelectorAll('canvas[data-sky]').forEach((canvas) => sky.draw(canvas, canvas.dataset.sky));
}

document.querySelectorAll('input[name="theme-mode"]').forEach((input) => {
  input.addEventListener('change', () => theme.set({ mode: input.value }));
});
document.querySelectorAll('input[name="theme-accent"]').forEach((input) => {
  input.addEventListener('change', () => theme.set({ accent: input.value }));
});
document.querySelectorAll('input[name="theme-planet"]').forEach((input) => {
  input.addEventListener('change', () => {
    theme.set({ planet: input.value });
    updateAppearance();
  });
});

document.querySelectorAll('input[name="language"]').forEach((input) => {
  input.checked = input.value === i18n.language;
  input.addEventListener('change', () => i18n.setLanguage(input.value));
});

// What holds a whole list and not single texts has to be drawn again.
window.addEventListener('languagechange-app', () => {
  renderBreadcrumb();
  if (state.objects.length) renderObjects();
  if (state.result) renderPgRows(state.result);
  for (const form of Object.values(connectionForms)) form.select.options[0].text = t('Új kapcsolat');
});

els.summary.addEventListener('click', () => openSettings());
piStatus.button.addEventListener('click', async () => {
  await openSettings();
  piStatus.details.scrollIntoView({ block: 'start' });
});
els.connectButtons.forEach((button) => button.addEventListener('click', () => openSettings()));
settings.modes.forEach((input) => input.addEventListener('change', updateSettingsMode));
settings.form.addEventListener('submit', (event) => {
  event.preventDefault();
  submitSettings();
});
settings.toggle.addEventListener('click', async () => {
  if (!settings.connected) {
    await connectGateway();
    return;
  }
  await window.api.gateway.disconnect();
  showGatewayStatus(false, 'Nincs kapcsolat', '');
  showAllDisconnected(GATEWAY_HINT);
});

window.api.minio.onConflict(askConflict);
els.conflictButtons.forEach((button) => {
  button.addEventListener('click', () => els.conflictDialog.close(button.dataset.action));
});

els.minioRefreshObjects.addEventListener('click', () => refreshObjects());

els.minioShare.addEventListener('click', () => {
  const { currentBucket: bucket, currentPrefix: path } = state;
  people.share({ kind: 'file', bucket, path }, `${bucket}/${path}`);
});
els.minioUp.addEventListener('click', () => openFolder(parentPrefix(state.currentPrefix)));
els.minioSearch.addEventListener('input', () => {
  if (state.objects.length) renderObjects();
});
els.viewButtons.forEach((button) => {
  button.addEventListener('click', () => setView(button.dataset.view));
});
els.confirmDialog.querySelectorAll('[data-confirm]').forEach((button) => {
  button.addEventListener('click', () => els.confirmDialog.close(button.dataset.confirm));
});

els.minioUpload.addEventListener('click', () => uploadFiles(window.api.minio.upload));
els.minioUploadFolder.addEventListener('click', () => uploadFiles(window.api.minio.uploadFolder));
els.uploadCancel.addEventListener('click', () => {
  els.uploadCancel.disabled = true;
  window.api.minio.cancelUpload();
});
window.api.minio.onUploadProgress(showUploadProgress);

setPgConnected(false);
setMinioConnected(false);
clearPgResults();
updateBrowserChrome();
setView(state.view);
switchService('home');
loadConnections('postgres');
loadConnections('minio');
startFromSettings();
