// The home page: every planet around the black hole is a service, and shows its numbers from close up.
i18n.add({
  'Főoldal': 'Home',
  'Figyelmet kér': 'Needs attention',
  'Minden rendben.': 'All is well.',
  'Kapcsolódás után itt jelenik meg, ha valami figyelmet kér.': 'Once connected, anything that needs attention shows here.',
  'Vissza az űrbe': 'Back to space',
  'Megnyitás': 'Open',
  'Szerver': 'Server',
  'Nincs telepítve': 'Not installed',
  'Most nem elérhető': 'Not available now',
  'Mérés…': 'Measuring…',
  '{count} fájl': '{count} files',
  '{count} tábla': '{count} tables',
  '{count} tároló': '{count} buckets',
  '{count} / {total} seedel': '{count} of {total} seeding',
  '{count} / {total} fut': '{count} of {total} running',
  'Összes fájl mérete': 'Size of all files',
  'Fájlok száma': 'Number of files',
  'Tárolók száma': 'Number of buckets',
  'Legnagyobb tárolók': 'Largest buckets',
  'Táblák összes mérete': 'Size of all tables',
  'Táblák száma': 'Number of tables',
  'Sorok száma': 'Number of rows',
  'Kb. {count}': 'About {count}',
  'Legnagyobb táblák': 'Largest tables',
  'Feltöltés most': 'Uploading now',
  'Letöltés most': 'Downloading now',
  'Legtöbbet feltöltve': 'Most uploaded',
  'Futó projektek': 'Running projects',
  'Memória összesen': 'Memory in total',
  'Legrégebben fut': 'Running longest',
  'Memória projektenként': 'Memory by project',
  'Leállt hibával: {name}': 'Stopped with an error: {name}',
  'Hibás torrent: {name}': 'Failed torrent: {name}',
  '{name}: {value}': '{name}: {value}',
});

const dashboard = (() => {
  const { t } = i18n;
  // The files and the tables are counted one by one on the server, so ask for them less often.
  const QUICK_MS = 5000;
  const SLOW_MS = 5 * 60000;
  const LONGEST_LIST = 5;
  const SEEDING = ['uploading', 'stalledUP', 'forcedUP'];

  const byId = (id) => document.getElementById(id);
  const main = byId('home-main');
  const sidebar = byId('home-sidebar');
  const alerts = byId('home-alerts');
  const panel = byId('home-panel');
  const panelTitle = byId('home-panel-title');
  const panelBody = byId('home-panel-body');
  const connectButton = byId('home-connect');
  const canvas = byId('space');

  let visible = false;
  let selected = null;
  let timer = null;

  const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
  const largest = (list, pick) => [...list].sort((a, b) => pick(b) - pick(a)).slice(0, LONGEST_LIST);
  const number = (value) => value.toLocaleString(i18n.locale);

  async function readBuckets() {
    const names = [...state.buckets];
    const buckets = [];
    for (const name of names) {
      const stats = await window.api.minio.bucketStats(name);
      if (!stats.ok) return stats;
      buckets.push({ name, count: stats.count, size: stats.size });
    }
    return { ok: true, buckets };
  }

  // isOn: connected or not, or the reply of the gateway about a service that may not be installed.
  const SERVICES = {
    minio: {
      name: 'Fájlok', icon: 'folder', every: SLOW_MS,
      isOn: () => state.minioConnected && state.bucketsLoaded,
      isConnecting: () => state.minioConnected,
      // A new or deleted bucket makes the numbers old at once.
      version: () => state.buckets.join('/'),
      read: readBuckets,
      describe({ buckets }) {
        const size = sum(buckets, (bucket) => bucket.size);
        const count = number(sum(buckets, (bucket) => bucket.count));
        return {
          short: [formatBytes(size), t('{count} fájl', { count })],
          title: 'Összes fájl mérete',
          value: formatBytes(size),
          rows: [['Fájlok száma', count], ['Tárolók száma', number(buckets.length)]],
          list: {
            title: 'Legnagyobb tárolók',
            items: largest(buckets, (bucket) => bucket.size).map((bucket) => ({
              name: bucket.name, amount: bucket.size, value: formatBytes(bucket.size),
            })),
          },
        };
      },
    },
    postgres: {
      name: 'Adatbázis', icon: 'database', every: SLOW_MS,
      isOn: () => state.pgConnected,
      read: () => window.api.dbBrowser.overview(),
      describe({ tables }) {
        const size = formatBytes(sum(tables, (table) => table.bytes));
        const rows = number(sum(tables, (table) => table.rows ?? 0));
        const isExact = tables.every((table) => table.rows !== null && !table.approximate);
        return {
          short: [size, t('{count} tábla', { count: number(tables.length) })],
          title: 'Táblák összes mérete',
          value: size,
          rows: [
            ['Táblák száma', number(tables.length)],
            ['Sorok száma', isExact ? rows : t('Kb. {count}', { count: rows })],
          ],
          list: {
            title: 'Legnagyobb táblák',
            items: largest(tables, (table) => table.bytes).map((table) => ({
              name: table.schema === 'public' ? table.name : `${table.schema}.${table.name}`,
              amount: table.bytes,
              value: formatBytes(table.bytes),
            })),
          },
        };
      },
    },
    torrents: {
      name: 'Torrentek', icon: 'torrent', every: QUICK_MS,
      isOn: () => torrents.connection,
      read: () => window.api.torrents.list(),
      describe(status) {
        const seeding = status.torrents.filter((torrent) => SEEDING.includes(torrent.state)).length;
        const total = status.torrents.length;
        return {
          short: [`↑ ${torrents.formatSpeed(status.uploadSpeed)}`, t('{count} / {total} seedel', { count: seeding, total })],
          title: 'Feltöltés most',
          value: torrents.formatSpeed(status.uploadSpeed),
          rows: [
            ['Letöltés most', torrents.formatSpeed(status.downloadSpeed)],
            ['Seedel', t('{count} / {total}', { count: seeding, total })],
            ['Feltöltve összesen', formatBytes(status.uploadedTotal)],
            ['Letöltve összesen', formatBytes(status.downloadedTotal)],
            ['Összesített arány', torrents.formatRatio(status.ratio)],
          ],
          alerts: status.torrents
            .filter((torrent) => ['error', 'missingFiles'].includes(torrent.state))
            .map((torrent) => t('Hibás torrent: {name}', { name: torrent.name })),
        };
      },
    },
    projects: {
      name: 'Projektek', icon: 'projects', every: QUICK_MS,
      isOn: () => projects.connection,
      read: () => window.api.projects.list(),
      describe({ projects: list }) {
        const running = list.filter((project) => project.phase === 'running');
        const longest = Math.max(0, ...running.map((project) => project.seconds ?? 0));
        const memory = formatBytes(sum(list, (project) => project.memory));
        return {
          short: [t('{count} / {total} fut', { count: running.length, total: list.length }), memory],
          title: 'Futó projektek',
          value: t('{count} / {total}', { count: running.length, total: list.length }),
          rows: [
            ['Memória összesen', memory],
            ['Legrégebben fut', running.length ? projects.formatDuration(longest) : '–'],
          ],
          list: {
            title: 'Memória projektenként',
            items: largest(list, (project) => project.memory).map((project) => ({
              name: project.name,
              amount: project.memory,
              value: project.phase === 'running' ? formatBytes(project.memory) : t(projects.describePhase(project.phase)),
            })),
          },
          alerts: list
            .filter((project) => project.phase === 'failed')
            .map((project) => t('Leállt hibával: {name}', { name: project.name })),
        };
      },
    },
    // pi-status.js already asks for this one.
    server: {
      name: 'Szerver', icon: 'cpu', every: 0,
      isOn: () => settings.connected,
      read: () => (piStatus.rows ? { ok: true, rows: piStatus.rows } : { ok: false, message: piStatus.message }),
      describe({ rows }) {
        const [temperature, ...others] = rows;
        const cpu = others.find((row) => row.icon === 'cpu');
        return {
          short: [temperature.short, cpu ? `${cpu.label}: ${cpu.short}` : ''],
          title: 'Hőmérséklet',
          value: temperature.value,
          note: temperature.note,
          meters: others,
          alerts: rows.filter((row) => row.warning).map((row) => t('{name}: {value}', { name: row.label, value: row.value })),
        };
      },
    },
  };

  const worlds = Object.fromEntries(space.ids.map((id) => [id, { data: null, error: '', readAt: 0, version: '', reading: false }]));

  function element(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  // --- Numbers ---

  // Returns what the label says when there are no numbers, or nothing when the service works.
  function problemOf(id) {
    const on = SERVICES[id].isOn();
    if (on && on.ok === false) return on.installed ? 'Most nem elérhető' : 'Nincs telepítve';
    if (!on) return SERVICES[id].isConnecting?.() ? 'Betöltés...' : 'Nincs kapcsolat';
    if (worlds[id].data) return '';
    return worlds[id].error ? 'Most nem elérhető' : 'Betöltés...';
  }

  async function read(id) {
    const service = SERVICES[id];
    const world = worlds[id];
    const isOn = () => {
      const on = service.isOn();
      return Boolean(on) && on.ok !== false;
    };
    if (!isOn()) {
      Object.assign(world, { data: null, error: '', readAt: 0 });
      return;
    }
    const version = service.version?.() ?? '';
    if (world.reading || (world.version === version && Date.now() - world.readAt < service.every - 500)) return;
    world.reading = true;
    let result;
    try {
      result = await service.read();
    } catch (error) {
      result = { ok: false, message: error.message };
    }
    world.reading = false;
    // The connection may have been lost in the meantime.
    if (!isOn()) return;
    Object.assign(world, { readAt: result.ok ? Date.now() : 0, version });
    world.data = result.ok ? result : null;
    world.error = result.ok ? '' : result.message;
  }

  async function refresh() {
    clearTimeout(timer);
    update();
    await Promise.all(space.ids.map((id) => read(id).then(update)));
    clearTimeout(timer);
    // While something is still loading, look again soon.
    const waiting = space.ids.some((id) => problemOf(id) === 'Betöltés...');
    if (visible) timer = setTimeout(refresh, waiting ? 1000 : QUICK_MS);
  }

  // --- Texts ---

  const labels = Object.fromEntries(space.ids.map((id) => {
    const button = element('button', `world world-${id}`);
    button.type = 'button';
    const copy = element('span', 'world-label');
    const name = element('strong');
    const first = element('span', 'world-value');
    const second = element('span', 'world-detail');
    copy.append(name, first, second);
    button.append(element('span', 'world-globe'), copy);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      select(id);
    });
    for (const [type, value] of [['pointerenter', id], ['pointerleave', null], ['focus', id], ['blur', null]]) {
      button.addEventListener(type, () => space.hover(value));
    }
    byId('home-worlds').append(button);
    return [id, { button, copy, name, first, second }];
  }));

  function createMeter({ name, value, share, note, icon, warning }) {
    const item = element('li', warning ? 'warning' : '');
    const head = element('div', 'home-meter-head');
    const title = element('span', 'home-meter-name', name);
    title.title = name;
    if (icon) title.prepend(createIcon(icon));
    head.append(title, element('strong', '', value));
    item.append(head);
    if (share !== undefined && share !== null) {
      const bar = element('div', 'home-bar');
      const fill = element('span');
      fill.style.width = `${Math.max(share > 0 ? 1.5 : 0, Math.min(100, share * 100))}%`;
      bar.append(fill);
      item.append(bar);
    }
    if (note) item.append(element('p', 'hint', note));
    return item;
  }

  function fillPanel(id) {
    const problem = problemOf(id);
    if (problem) {
      const nodes = [element('p', 'home-panel-value', t(problem))];
      if (worlds[id].error) nodes.push(element('p', 'hint', i18n.message(worlds[id].error)));
      panelBody.replaceChildren(...nodes);
      return;
    }
    const { title, value, note, rows = [], meters = [], list } = SERVICES[id].describe(worlds[id].data);
    const nodes = [element('p', 'home-panel-value', value), element('p', 'home-panel-caption', t(title))];
    if (note) nodes.push(element('p', 'hint', note));
    if (rows.length) {
      const table = element('dl', 'home-rows');
      for (const [label, text] of rows) table.append(element('dt', '', t(label)), element('dd', '', text));
      nodes.push(table);
    }
    if (meters.length) {
      const items = element('ul', 'home-meters');
      items.append(...meters.map((row) => createMeter({
        ...row, name: row.label, share: row.percent === undefined ? null : row.percent / 100,
      })));
      nodes.push(items);
    }
    if (list?.items.length) {
      const most = Math.max(...list.items.map((item) => item.amount), 1);
      const items = element('ul', 'home-meters');
      items.append(...list.items.map((item) => createMeter({ ...item, share: item.amount / most })));
      nodes.push(element('h3', '', t(list.title)), items);
    }
    const { scrollTop } = panelBody;
    panelBody.replaceChildren(...nodes);
    panelBody.scrollTop = scrollTop;
  }

  function update() {
    const notices = [];
    for (const id of space.ids) {
      const { button, name, first, second } = labels[id];
      const problem = problemOf(id);
      const about = problem ? null : SERVICES[id].describe(worlds[id].data);
      const [value, detail] = about ? about.short : [t(problem), ''];
      name.textContent = t(SERVICES[id].name);
      first.textContent = value;
      second.textContent = detail;
      const warnings = about?.alerts ?? [];
      if (problem === 'Most nem elérhető') warnings.push(t('{name}: {value}', { name: t(SERVICES[id].name), value: t(problem) }));
      button.classList.toggle('off', Boolean(problem));
      button.classList.toggle('warning', warnings.length > 0);
      notices.push(...warnings.map((text) => ({ id, text })));
    }

    const anyOn = settings.connected || state.minioConnected || state.pgConnected;
    connectButton.classList.toggle('hidden', anyOn || settings.toggle.disabled);
    if (notices.length) {
      alerts.replaceChildren(...notices.map(({ id, text }) => {
        const item = element('li');
        const button = element('button');
        button.type = 'button';
        button.title = text;
        button.append(createIcon(SERVICES[id].icon), element('span', '', text));
        button.addEventListener('click', () => select(id));
        item.append(button);
        return item;
      }));
    } else {
      alerts.replaceChildren(element('li', 'empty', t(anyOn
        ? 'Minden rendben.'
        : 'Kapcsolódás után itt jelenik meg, ha valami figyelmet kér.')));
    }
    if (selected) fillPanel(selected);
  }

  // --- Movement ---

  function place(places, { focused, zoom, hole }) {
    // The graphics card can lose the picture, for example after sleep.
    if (space.isDrawn !== document.body.classList.contains('in-space')) showCanvas();
    const away = Math.max(0, 1 - zoom * 4);
    const rect = main.getBoundingClientRect();
    main.classList.toggle('close', Boolean(focused));
    for (const { id, x, y, radius } of places) {
      const { button, copy } = labels[id];
      const reach = Math.max(radius, 22);
      button.style.transform = `translate(${(x - rect.left - reach).toFixed(1)}px, ${(y - rect.top - reach).toFixed(1)}px)`;
      button.style.width = `${(reach * 2).toFixed(1)}px`;
      button.style.height = button.style.width;
      // Behind the black hole the name is above the planet, so that it is not on the glowing disc. It fades while it moves over.
      const lift = Math.min(1, Math.max(0, (hole.y - y) / (hole.radius * 0.7)));
      copy.classList.toggle('above', lift > 0.5);
      copy.style.opacity = away * Math.min(1, Math.abs(lift - 0.5) * 4);
      button.style.visibility = focused && (space.isDrawn || id !== focused) ? 'hidden' : '';
    }
  }

  function select(id) {
    if (selected === id) return;
    const before = selected;
    selected = id;
    space.hover(null);
    space.focus(id);
    panel.classList.toggle('open', Boolean(id));
    panel.inert = !id;
    if (id) {
      i18n.setText(panelTitle, SERVICES[id].name);
      fillPanel(id);
      panelBody.scrollTop = 0;
      byId('home-panel-close').focus({ preventScroll: true });
    } else if (before) {
      const { button } = labels[before];
      button.style.visibility = '';
      button.focus({ preventScroll: true });
      space.hover(null);
    }
  }

  function measure() {
    const { left, top, width, height } = main.getBoundingClientRect();
    if (width && height) space.setArea({ left, top, width, height });
  }

  function showCanvas() {
    const isDrawn = visible && space.isDrawn;
    canvas.classList.toggle('hidden', !isDrawn);
    document.body.classList.toggle('in-space', isDrawn);
  }

  function show(value) {
    if (visible === value) return;
    visible = value;
    main.classList.toggle('hidden', !value);
    if (value) {
      measure();
      space.show(true, place);
      refresh();
    } else {
      select(null);
      space.show(false);
      clearTimeout(timer);
    }
    showCanvas();
  }

  main.addEventListener('click', () => select(null));
  panel.addEventListener('click', (event) => event.stopPropagation());
  byId('home-panel-close').addEventListener('click', () => select(null));
  byId('home-panel-open').addEventListener('click', async () => {
    const id = selected;
    if (id !== 'server') {
      switchService(id);
      return;
    }
    await openSettings();
    piStatus.details.scrollIntoView({ block: 'start' });
  });
  connectButton.addEventListener('click', (event) => {
    event.stopPropagation();
    openSettings();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && visible && selected && !document.querySelector('dialog[open]')) select(null);
  });
  window.addEventListener('languagechange-app', () => { if (visible) update(); });
  new ResizeObserver(measure).observe(main);

  return { sidebar, show };
})();
